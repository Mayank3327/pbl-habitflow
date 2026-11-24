import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/database.js'
import { getDaySummaries, getThreshold } from '../db/queries.js'
import { todayLocal } from '../engine/engine.js'

const router = Router()

const DateParamSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (expected YYYY-MM-DD)')

const LogPostSchema = z.object({
  activity_id: z.number().int().positive('Valid activity ID required'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format'),
  status: z.enum(['completed', 'skipped', 'missed']),
  minutes_actual: z.number().positive().nullable().optional(),
  note: z.string().max(300).nullable().optional(),
})

/**
 * GET /api/logs/day/:date
 * Returns the day's calculated summary, grouped items, and rest status.
 */
router.get('/day/:date', (req, res) => {
  const parsed = DateParamSchema.safeParse(req.params.date)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Date must be formatted as YYYY-MM-DD' })
  }

  const date = parsed.data
  const db = getDb()
  const today = todayLocal()
  const threshold = getThreshold(db)

  const summaries = getDaySummaries(date, date, db, today)
  const summary = summaries[0] ?? {
    date,
    state: date > today ? 'future' : date === today ? 'today' : 'rest',
    scheduled: 0,
    completed: 0,
    skipped: 0,
    missed: 0,
    pending: 0,
    pct: null,
    heatmap_level: date > today ? -1 : 0,
    is_good: false,
    is_rest: false,
    items: [],
  }

  // Check declared rest days table
  const restRow = db.prepare('SELECT note FROM rest_days WHERE date = ?').get(date) as { note: string | null } | undefined

  res.json({
    date,
    today,
    summary,
    is_rest: summary.is_rest,
    is_zero: summary.state === 'zero',
    is_future: date > today,
    is_today: date === today,
    rest_note: restRow?.note ?? null,
    threshold,
  })
})

/**
 * POST /api/logs
 * Logs or updates an activity record for a specific date.
 * Future dates are read-only.
 */
router.post('/', (req, res) => {
  const parsed = LogPostSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid log data' })
  }

  const { activity_id, date, status, minutes_actual, note } = parsed.data
  const db = getDb()
  const today = todayLocal()

  if (date > today) {
    return res.status(400).json({ error: 'Future dates are read-only' })
  }

  // Find the activity version valid for this specific date
  const versionRow = db.prepare(`
    SELECT
      av.id AS version_id,
      av.name AS activity_name,
      r.name AS routine_name,
      s.name AS subject_name
    FROM activity_versions av
    JOIN routines r ON r.id = av.routine_id
    LEFT JOIN subjects s ON s.id = av.subject_id
    WHERE av.activity_id = ?
      AND av.valid_from <= ?
      AND (av.valid_to IS NULL OR av.valid_to > ?)
    ORDER BY av.valid_from DESC
    LIMIT 1
  `).get(activity_id, date, date) as {
    version_id: number
    activity_name: string
    routine_name: string
    subject_name: string | null
  } | undefined

  if (!versionRow) {
    return res.status(404).json({ error: 'No active version found for this activity on this date' })
  }

  // Upsert log snapshot
  db.prepare(`
    INSERT INTO logs (
      activity_id, version_id, date, status, minutes_actual, note,
      activity_name, routine_name, subject_name, logged_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(activity_id, date) DO UPDATE SET
      version_id = excluded.version_id,
      status = excluded.status,
      minutes_actual = excluded.minutes_actual,
      note = excluded.note,
      activity_name = excluded.activity_name,
      routine_name = excluded.routine_name,
      subject_name = excluded.subject_name,
      logged_at = datetime('now')
  `).run(
    activity_id,
    versionRow.version_id,
    date,
    status,
    minutes_actual ?? null,
    note ?? null,
    versionRow.activity_name,
    versionRow.routine_name,
    versionRow.subject_name
  )

  res.json({
    ok: true,
    activity_id,
    date,
    status,
    minutes_actual: minutes_actual ?? null,
    note: note ?? null,
  })
})

/**
 * DELETE /api/logs/:activity_id/:date
 * Resets an activity record (removes stored log).
 * On today: reverts to 'pending'.
 * On past dates: reverts to auto-missed.
 */
router.delete('/:activity_id/:date', (req, res) => {
  const activity_id = Number(req.params.activity_id)
  const date = req.params.date

  if (isNaN(activity_id) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Invalid parameters' })
  }

  const db = getDb()
  const today = todayLocal()

  if (date > today) {
    return res.status(400).json({ error: 'Future dates are read-only' })
  }

  db.prepare('DELETE FROM logs WHERE activity_id = ? AND date = ?').run(activity_id, date)

  res.json({ ok: true, activity_id, date, reset: true })
})

export default router
