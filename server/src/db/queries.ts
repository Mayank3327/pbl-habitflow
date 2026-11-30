/**
 * Database query functions
 * ────────────────────────
 * Loads raw data from SQLite and passes it to the pure engine.
 * Routes should call these functions — never query DB directly for calculations.
 */

import Database from 'better-sqlite3'
import {
  buildDaySummaries,
  buildStreaks,
  todayLocal,
  type RawVersion,
  type RawLog,
  type EngineInput,
  type DaySummary,
  type StreakInfo,
} from '../engine/engine.js'

// ─────────────────────────── raw DB row shapes ───────────────────────────────

interface SettingsRow  { key: string; value: string }
interface RestDayRow   { date: string; note: string | null }

// ─────────────────────────── settings helpers ────────────────────────────────

export function getSettings(db: Database.Database): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM settings').all() as SettingsRow[]
  const map: Record<string, string> = {}
  rows.forEach(r => { map[r.key] = r.value })
  return map
}

export function getThreshold(db: Database.Database): number {
  const s = getSettings(db)
  return Number(s.streak_threshold ?? 60)
}

export function getGoalHours(db: Database.Database): number {
  const s = getSettings(db)
  return Number(s.weekly_goal_hours ?? 15)
}

// ─────────────────────────── load engine input ───────────────────────────────

/**
 * Load all data needed to run the engine for [from, to].
 * Uses broad date window for versions so the engine can filter by exact date.
 */
export function loadEngineInput(
  from: string,
  to: string,
  db: Database.Database,
  today?: string,
): EngineInput {
  const _today = today ?? todayLocal()
  const threshold = getThreshold(db)

  // ── Versions ──────────────────────────────────────────────────────────
  // Load all versions that overlap [from, to]:
  //   valid_from <= to  AND  (valid_to IS NULL OR valid_to > from)
  const versions = db.prepare(`
    SELECT
      av.id,
      av.activity_id,
      av.routine_id,
      av.subject_id,
      av.name,
      av.description,
      av.target_type,
      av.target_value,
      av.target_unit,
      av.weekdays,
      av.start_time,
      av.end_time,
      av.valid_from,
      av.valid_to,
      a.archived_at   AS activity_archived_at,
      r.archived_at   AS routine_archived_at,
      r.name          AS routine_name,
      s.name          AS subject_name,
      s.color         AS subject_color
    FROM activity_versions av
    JOIN activities a ON a.id = av.activity_id
    JOIN routines   r ON r.id = av.routine_id  AND (r.archived_at IS NULL OR r.archived_at > ?)
    LEFT JOIN subjects s ON s.id = av.subject_id
    WHERE av.valid_from <= ?
      AND (av.valid_to IS NULL OR av.valid_to > ?)
      AND av.is_active = 1
    ORDER BY av.activity_id, av.valid_from
  `).all(from, to, from) as RawVersion[]

  // ── Logs ──────────────────────────────────────────────────────────────
  const logs = db.prepare(`
    SELECT
      l.activity_id,
      l.version_id,
      l.date,
      l.status,
      l.minutes_actual,
      l.note,
      l.activity_name,
      l.routine_name,
      l.subject_name
    FROM logs l
    WHERE l.date >= ? AND l.date <= ?
    ORDER BY l.date
  `).all(from, to) as RawLog[]

  // ── Rest days ─────────────────────────────────────────────────────────
  const restDayRows = db.prepare(`
    SELECT date FROM rest_days WHERE date >= ? AND date <= ?
  `).all(from, to) as RestDayRow[]

  const restDays = new Set(restDayRows.map(r => r.date))

  return { versions, logs, restDays, today: _today, threshold }
}

// ─────────────────────────── convenience wrappers ────────────────────────────

/** Build DaySummaries for a date range using the DB */
export function getDaySummaries(
  from: string,
  to: string,
  db: Database.Database,
  today?: string,
): DaySummary[] {
  const engineInput = loadEngineInput(from, to, db, today)
  return buildDaySummaries(from, to, engineInput)
}

/** Compute streak info over all history */
export function getStreakInfo(db: Database.Database, today?: string): StreakInfo {
  const _today = today ?? todayLocal()

  // Load history from the beginning (find earliest valid_from)
  const earliest = db.prepare(
    'SELECT MIN(valid_from) AS d FROM activity_versions',
  ).get() as { d: string | null }

  const from = earliest.d ?? _today
  if (from > _today) {
    return { current_streak: 0, longest_streak: 0, longest_start: null, longest_end: null, past_streaks: [] }
  }

  const summaries = getDaySummaries(from, _today, db, _today)
  return buildStreaks(summaries, _today)
}

/** Compute 30-day consistency */
export function getConsistency30(db: Database.Database, today?: string): number | null {
  const _today = today ?? todayLocal()
  const [y, m, d] = _today.split('-').map(Number)
  const from30 = new Date(y, m - 1, d - 29)
  const from = `${from30.getFullYear()}-${String(from30.getMonth() + 1).padStart(2, '0')}-${String(from30.getDate()).padStart(2, '0')}`
  const summaries = getDaySummaries(from, _today, db, _today)
  let comp = 0, miss = 0
  for (const s of summaries) {
    if (!s.is_rest && s.state !== 'future') {
      comp += s.completed
      miss += s.missed
    }
  }
  const denom = comp + miss
  return denom > 0 ? comp / denom : null
}

/** Get today's DaySummary */
export function getTodaySummary(db: Database.Database, today?: string): DaySummary {
  const _today = today ?? todayLocal()
  const result = getDaySummaries(_today, _today, db, _today)
  return result[0] ?? {
    date: _today, state: 'today', scheduled: 0, completed: 0,
    skipped: 0, missed: 0, pending: 0, pct: null,
    heatmap_level: 0, is_good: false, is_rest: false, items: [],
  }
}

/** Most recent N logs across all activities */
export function getRecentLogs(db: Database.Database, limit = 10) {
  return db.prepare(`
    SELECT id, activity_id, version_id, date, status, minutes_actual, note,
           activity_name, routine_name, subject_name, logged_at
    FROM logs
    ORDER BY logged_at DESC, id DESC
    LIMIT ?
  `).all(limit)
}

/** Study hours in the current ISO week (Mon–Sun) */
export function getStudyHoursThisWeek(db: Database.Database, today?: string): number {
  const _today = today ?? todayLocal()
  const [y, m, d] = _today.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const jsDay = dt.getDay()
  const daysFromMon = (jsDay + 6) % 7
  const mon = new Date(y, m - 1, d - daysFromMon)
  const sun = new Date(mon); sun.setDate(mon.getDate() + 6)
  const pad = (n: number) => String(n).padStart(2, '0')
  const monStr = `${mon.getFullYear()}-${pad(mon.getMonth() + 1)}-${pad(mon.getDate())}`
  const sunStr = `${sun.getFullYear()}-${pad(sun.getMonth() + 1)}-${pad(sun.getDate())}`

  const rows = db.prepare(`
    SELECT SUM(l.minutes_actual) AS total
    FROM logs l
    JOIN activity_versions av ON av.id = l.version_id
    WHERE l.status = 'completed'
      AND av.target_type = 'duration'
      AND l.date >= ? AND l.date <= ?
      AND l.minutes_actual IS NOT NULL
  `).get(monStr, sunStr) as { total: number | null }

  return (rows.total ?? 0) / 60
}

/** Next upcoming exam period */
export function getNextExam(db: Database.Database, today?: string) {
  const _today = today ?? todayLocal()
  return db.prepare(`
    SELECT id, name, start_date, end_date
    FROM exam_periods
    WHERE end_date >= ? AND archived_at IS NULL
    ORDER BY start_date ASC
    LIMIT 1
  `).get(_today)
}
