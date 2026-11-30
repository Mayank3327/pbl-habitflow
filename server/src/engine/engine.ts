/**
 * HabitFlow Calculation Engine
 * ────────────────────────────
 * Pure functions — no DB calls, no side effects.
 * buildDaySummaries() is the SINGLE source of truth for every number in the app.
 * Dashboard, heatmap, streaks and analytics all call it; they can never disagree.
 */

// ─────────────────────────── types ───────────────────────────────────────────

export type LogStatus  = 'completed' | 'skipped' | 'missed'
export type TargetType = 'check' | 'count' | 'duration'
export type DayState   = 'rest' | 'zero' | 'active' | 'today' | 'future'

/** One activity-version row joined with routine / subject names */
export interface RawVersion {
  id:                    number   // activity_versions.id
  activity_id:           number
  routine_id:            number
  routine_name:          string
  subject_id:            number | null
  subject_name:          string | null
  subject_color:         string | null
  name:                  string
  description:           string | null
  target_type:           string   // narrowed to TargetType in engine
  target_value:          number | null
  target_unit:           string | null
  weekdays:              number   // bitmask: bit0=Mon … bit6=Sun
  start_time?:           string | null
  end_time?:             string | null
  valid_from:            string   // YYYY-MM-DD
  valid_to:              string | null
  activity_archived_at:  string | null
  routine_archived_at?:  string | null
}

/** One log row */
export interface RawLog {
  activity_id:    number
  version_id:     number
  date:           string
  status:         string   // narrowed to LogStatus in engine
  minutes_actual: number | null
  note:           string | null
  activity_name:  string
  routine_name:   string
  subject_name:   string | null
}

/** Per-item result inside a DaySummary */
export interface DayItem {
  activity_id:   number
  version_id:    number
  name:          string
  routine_id:    number
  routine_name:  string
  subject_id:    number | null
  subject_name:  string | null
  subject_color: string | null
  target_type:   TargetType
  target_value:  number | null
  target_unit:   string | null
  start_time:    string | null
  end_time:      string | null
  status:        LogStatus | 'pending'
  minutes_actual: number | null
  note:           string | null
}

/** Per-day result — the atomic unit used by everything */
export interface DaySummary {
  date:           string
  state:          DayState
  scheduled:      number
  completed:      number
  skipped:        number
  missed:         number
  pending:        number
  /** null for rest/future */
  pct:            number | null
  /** −1=future, 0=rest(grey), 1=zero(rose), 2–5=violet shades */
  heatmap_level:  number
  is_good:        boolean
  is_rest:        boolean
  items:          DayItem[]
}

export interface StreakInfo {
  current_streak:  number
  longest_streak:  number
  longest_start:   string | null
  longest_end:     string | null
  past_streaks:    Array<{ start: string; end: string; length: number }>
}

export interface EngineInput {
  versions:  RawVersion[]
  logs:      RawLog[]
  restDays:  Set<string>
  today:     string         // YYYY-MM-DD local
  threshold: number         // 0-100 (the streak/good-day threshold %)
}

// ─────────────────────────── helpers ─────────────────────────────────────────

/** Pad a number to 2 digits */
function pad(n: number) { return String(n).padStart(2, '0') }

/** Local YYYY-MM-DD from a Date */
export function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Today as local YYYY-MM-DD */
export function todayLocal(): string {
  return localDateStr(new Date())
}

/**
 * Weekday bit index from a YYYY-MM-DD string.
 * bit 0 = Mon, bit 1 = Tue, … bit 6 = Sun
 * (Matching the weekdays bitmask convention)
 */
export function dateStrToBit(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number)
  const jsDay = new Date(y, m - 1, d).getDay()  // 0=Sun, 1=Mon, …6=Sat
  return (jsDay + 6) % 7                          // Mon=0, …Sun=6
}

/** Iterate YYYY-MM-DD strings from `from` to `to` inclusive */
export function* dateRange(from: string, to: string): Generator<string> {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  const cur = new Date(fy, fm - 1, fd)
  const end = new Date(ty, tm - 1, td)
  while (cur <= end) {
    yield localDateStr(cur)
    cur.setDate(cur.getDate() + 1)
  }
}

/** Offset a YYYY-MM-DD date by daysOffset (+/-) in local calendar days */
export function offsetDate(baseDate: string, daysOffset: number): string {
  const [y, m, d] = baseDate.split('-').map(Number)
  const dt = new Date(y, m - 1, d + daysOffset)
  return localDateStr(dt)
}

// ─────────────────────── buildDaySummaries ───────────────────────────────────

/**
 * Core engine function.
 * Returns one DaySummary per day in [from, to].
 * This is the ONLY place where statuses, pct, heatmap levels and isGood are computed.
 * Every other module must call this — never duplicate the logic.
 */
export function buildDaySummaries(
  from: string,
  to: string,
  input: EngineInput,
): DaySummary[] {
  const { versions, logs, restDays, today, threshold } = input

  // ── Index logs by "activityId|date" for O(1) lookup ──
  const logIndex = new Map<string, RawLog>()
  for (const log of logs) {
    logIndex.set(`${log.activity_id}|${log.date}`, log)
  }

  const results: DaySummary[] = []

  for (const date of dateRange(from, to)) {
    const isFuture = date > today
    const isToday  = date === today
    const dayBit   = dateStrToBit(date)

    // ── Filter versions active on this date ──────────────────────────────
    // A version is "scheduled" on date D when:
    //   valid_from <= D  AND  (valid_to IS NULL OR valid_to > D)
    //   AND the weekday bit for D is set in weekdays
    //   AND the parent activity was not yet archived before D
    const activeVersions = versions.filter(v => {
      if (v.valid_from > date) return false
      if (v.valid_to !== null && v.valid_to <= date) return false
      if (v.activity_archived_at !== null && v.activity_archived_at <= date) return false
      if (v.routine_archived_at && v.routine_archived_at <= date) return false
      return (v.weekdays & (1 << dayBit)) !== 0
    })

    // ── Future days: read-only, all pending ──────────────────────────────
    if (isFuture) {
      results.push({
        date,
        state:         'future',
        scheduled:     activeVersions.length,
        completed:     0,
        skipped:       0,
        missed:        0,
        pending:       activeVersions.length,
        pct:           null,
        heatmap_level: -1,
        is_good:       false,
        is_rest:       false,
        items: activeVersions.map(v => makeItem(v, 'pending', null, null)),
      })
      continue
    }

    // ── Past / today: accumulate counts ──────────────────────────────────
    let completed = 0, skipped = 0, missed = 0, pending = 0
    const items: DayItem[] = []

    for (const v of activeVersions) {
      const log = logIndex.get(`${v.activity_id}|${date}`)
      let status: LogStatus | 'pending'
      let minutesActual: number | null = null
      let note: string | null = null

      if (log) {
        status = log.status as LogStatus
        minutesActual = log.minutes_actual
        note = log.note
        if (status === 'completed')    completed++
        else if (status === 'skipped') skipped++
        else if (status === 'missed')  missed++
      } else if (isToday) {
        status = 'pending'
        pending++
      } else {
        // Auto-missed: past date, no record
        status = 'missed'
        missed++
      }

      items.push(makeItem(v, status, minutesActual, note))
    }

    const scheduled = activeVersions.length

    // ── Determine day state ───────────────────────────────────────────────
    // Rest day = declared rest OR nothing scheduled OR every scheduled item skipped
    let isRest = false
    let state: DayState

    if (restDays.has(date)) {
      isRest = true
      state  = 'rest'
    } else if (scheduled === 0) {
      // Nothing was scheduled on this day → treat as rest
      isRest = true
      state  = 'rest'
    } else if (scheduled > 0 && completed === 0 && missed === 0 && pending === 0) {
      // Every item is skipped → rest
      isRest = true
      state  = 'rest'
    } else if (isToday) {
      state = 'today'
    } else if (completed === 0) {
      state = 'zero'
    } else {
      state = 'active'
    }

    // ── Completion percentage ─────────────────────────────────────────────
    // pct = completed / (completed + missed)
    // Skipped items are excluded.
    // For today: pending items are also included in the denominator (progress so far).
    let pct: number | null = null
    if (!isRest) {
      const denom = isToday
        ? completed + missed + pending   // today: pending counts as "not done yet"
        : completed + missed
      pct = denom > 0 ? completed / denom : null
    }

    // ── isGood ───────────────────────────────────────────────────────────
    const isGood = pct !== null && pct * 100 >= threshold

    // ── Heatmap level ────────────────────────────────────────────────────
    // 0=rest(grey), 1=zero(rose), 2=<40%(lightest violet), 3=40-69%, 4=70-89%, 5=90%+(darkest)
    let heatmapLevel: number
    if (isRest) {
      heatmapLevel = 0
    } else if (completed === 0) {
      // some missed or pending → zero day (soft rose)
      heatmapLevel = 1
    } else if (pct === null || pct < 0.4) {
      heatmapLevel = 2
    } else if (pct < 0.7) {
      heatmapLevel = 3
    } else if (pct < 0.9) {
      heatmapLevel = 4
    } else {
      heatmapLevel = 5
    }

    results.push({
      date,
      state,
      scheduled,
      completed,
      skipped,
      missed,
      pending,
      pct,
      heatmap_level: heatmapLevel,
      is_good:       isGood,
      is_rest:       isRest,
      items,
    })
  }

  return results
}

function makeItem(
  v: RawVersion,
  status: LogStatus | 'pending',
  minutesActual: number | null,
  note: string | null,
): DayItem {
  return {
    activity_id:   v.activity_id,
    version_id:    v.id,
    name:          v.name,
    routine_id:    v.routine_id,
    routine_name:  v.routine_name,
    subject_id:    v.subject_id,
    subject_name:  v.subject_name,
    subject_color: v.subject_color,
    target_type:   v.target_type as TargetType,
    target_value:  v.target_value,
    target_unit:   v.target_unit,
    start_time:    v.start_time ?? null,
    end_time:      v.end_time ?? null,
    status,
    minutes_actual: minutesActual,
    note,
  }
}

// ─────────────────────────── buildStreaks ────────────────────────────────────

/**
 * Compute streak data from a set of DaySummaries covering (at minimum) all historical days.
 * Rules:
 *   - good day  → extends streak
 *   - rest day  → skipped (neither extends nor breaks)
 *   - active day below threshold → breaks streak
 *   - today in-progress and below threshold → does NOT break streak yet
 *   - future days are ignored
 */
export function buildStreaks(summaries: DaySummary[], today: string): StreakInfo {
  // Sort ascending, skip futures
  const days = summaries
    .filter(s => s.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date))

  // ── Forward pass: collect all streak segments ─────────────────────────
  const allStreaks: Array<{ start: string; end: string; length: number }> = []
  let runStart: string | null = null
  let runEnd:   string | null = null
  let runLen  = 0
  let lastBreak = false   // was the last non-rest non-skip day a bad day?

  for (const day of days) {
    if (day.is_rest) continue   // rest days skip silently

    // Today in progress and below threshold → treat like rest (skip)
    if (day.date === today && !day.is_good) continue

    if (day.is_good) {
      if (!runStart) runStart = day.date
      runEnd = day.date
      runLen++
      lastBreak = false
    } else {
      // Active day below threshold → flush run
      if (runLen > 0) {
        allStreaks.push({ start: runStart!, end: runEnd!, length: runLen })
      }
      runStart = null; runEnd = null; runLen = 0
      lastBreak = true
    }
  }
  // Flush any ongoing run
  if (runLen > 0) {
    allStreaks.push({ start: runStart!, end: runEnd!, length: runLen })
    lastBreak = false
  }

  // ── Current streak ────────────────────────────────────────────────────
  // The last segment in allStreaks is current IF the run was not broken after it.
  // If lastBreak = true, there was a bad day after the last good segment → current = 0.
  const currentStreak = lastBreak ? 0 : (allStreaks[allStreaks.length - 1]?.length ?? 0)

  // ── Longest streak ────────────────────────────────────────────────────
  let longest = { start: null as string | null, end: null as string | null, length: 0 }
  for (const s of allStreaks) {
    if (s.length > longest.length) longest = s
  }

  // ── Past streaks (all completed; last = current if not broken) ────────
  const pastStreaks = !lastBreak && allStreaks.length > 0
    ? allStreaks.slice(0, -1)   // exclude the ongoing (current) segment
    : allStreaks                 // all ended → all are "past"

  return {
    current_streak:  currentStreak,
    longest_streak:  longest.length,
    longest_start:   longest.start,
    longest_end:     longest.end,
    past_streaks:    pastStreaks,
  }
}

// ─────────────────────────── analytics helpers ───────────────────────────────

/** Consistency = completed / (completed + missed) over a set of summaries */
export function calcConsistency(summaries: DaySummary[]): number | null {
  let totalCompleted = 0
  let totalMissed    = 0
  for (const s of summaries) {
    if (s.is_rest || s.state === 'future') continue
    totalCompleted += s.completed
    totalMissed    += s.missed
  }
  const denom = totalCompleted + totalMissed
  return denom > 0 ? totalCompleted / denom : null
}

/** Per-activity consistency over a set of summaries; requires >= minDays scheduled */
export interface ActivityConsistency {
  activity_id:   number
  name:          string
  routine_name:  string
  subject_name:  string | null
  subject_color: string | null
  scheduled:     number
  completed:     number
  missed:        number
  skipped:       number
  consistency:   number | null
}

export function calcActivityConsistencies(
  summaries: DaySummary[],
  minDays = 5,
): ActivityConsistency[] {
  const map = new Map<number, ActivityConsistency>()

  for (const s of summaries) {
    if (s.is_rest || s.state === 'future') continue
    for (const item of s.items) {
      let entry = map.get(item.activity_id)
      if (!entry) {
        entry = {
          activity_id:   item.activity_id,
          name:          item.name,
          routine_name:  item.routine_name,
          subject_name:  item.subject_name,
          subject_color: item.subject_color,
          scheduled:     0,
          completed:     0,
          missed:        0,
          skipped:       0,
          consistency:   null,
        }
        map.set(item.activity_id, entry)
      }
      entry.scheduled++
      if (item.status === 'completed') entry.completed++
      else if (item.status === 'missed')  entry.missed++
      else if (item.status === 'skipped') entry.skipped++
    }
  }

  for (const entry of map.values()) {
    const denom = entry.completed + entry.missed
    entry.consistency = (denom >= minDays) ? entry.completed / denom : null
  }

  return [...map.values()].sort((a, b) => b.scheduled - a.scheduled)
}

/** Study hours (sum of minutes_actual for completed duration activities) in hours */
export function calcStudyHours(summaries: DaySummary[]): number {
  let totalMinutes = 0
  for (const s of summaries) {
    for (const item of s.items) {
      if (item.status === 'completed' && item.target_type === 'duration' && item.minutes_actual) {
        totalMinutes += item.minutes_actual
      }
    }
  }
  return totalMinutes / 60
}

/** Study hours by subject */
export interface SubjectHours {
  subject_id:   number | null
  subject_name: string | null
  subject_color: string | null
  hours:        number
}

export function calcStudyHoursBySubject(summaries: DaySummary[]): SubjectHours[] {
  const map = new Map<string, SubjectHours>()
  for (const s of summaries) {
    for (const item of s.items) {
      if (item.status !== 'completed' || item.target_type !== 'duration' || !item.minutes_actual) continue
      const key = String(item.subject_id ?? 'none')
      let entry = map.get(key)
      if (!entry) {
        entry = {
          subject_id:    item.subject_id,
          subject_name:  item.subject_name,
          subject_color: item.subject_color,
          hours: 0,
        }
        map.set(key, entry)
      }
      entry.hours += item.minutes_actual / 60
    }
  }
  return [...map.values()].sort((a, b) => b.hours - a.hours)
}

/** Day-of-week performance (average pct per weekday: 0=Mon…6=Sun) */
export function calcDowPerformance(summaries: DaySummary[]): Array<{ dow: number; label: string; pct: number | null }> {
  const DOW_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const totals = Array.from({ length: 7 }, () => ({ sum: 0, count: 0 }))

  for (const s of summaries) {
    if (s.is_rest || s.state === 'future' || s.pct === null) continue
    const bit = dateStrToBit(s.date)
    totals[bit].sum += s.pct
    totals[bit].count++
  }

  return totals.map((t, i) => ({
    dow: i,
    label: DOW_LABELS[i],
    pct: t.count > 0 ? t.sum / t.count : null,
  }))
}

/** Weekly study hours by ISO week start (Monday) */
export interface WeeklyHours {
  week_start: string   // YYYY-MM-DD of Monday
  hours: number
  goal: number
}

export function calcWeeklyStudyHours(summaries: DaySummary[], goalHours: number): WeeklyHours[] {
  const map = new Map<string, number>()

  for (const s of summaries) {
    const mins = s.items
      .filter(i => i.status === 'completed' && i.target_type === 'duration' && i.minutes_actual)
      .reduce((acc, i) => acc + (i.minutes_actual ?? 0), 0)
    if (mins === 0) continue

    // Find Monday of this week
    const bit = dateStrToBit(s.date)   // 0=Mon…6=Sun
    const [y, m, d] = s.date.split('-').map(Number)
    const dt = new Date(y, m - 1, d)
    dt.setDate(dt.getDate() - bit)     // subtract to get Monday
    const weekStart = localDateStr(dt)

    map.set(weekStart, (map.get(weekStart) ?? 0) + mins)
  }

  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week_start, totalMins]) => ({
      week_start,
      hours: totalMins / 60,
      goal:  goalHours,
    }))
}
