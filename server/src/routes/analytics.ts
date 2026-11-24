import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/database.js'
import { getDaySummaries, getGoalHours, getSettings } from '../db/queries.js'
import {
  calcConsistency,
  calcActivityConsistencies,
  calcStudyHours,
  calcStudyHoursBySubject,
  calcDowPerformance,
  calcWeeklyStudyHours,
  todayLocal,
} from '../engine/engine.js'

const router = Router()

const QuerySchema = z.object({
  range: z.enum(['7d', '30d', '90d', 'semester', 'custom']).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
})

/**
 * GET /api/analytics
 * Returns full analytics computed directly from the engine and SQLite records.
 */
router.get('/', (req, res) => {
  const parsed = QuerySchema.safeParse(req.query)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid query parameters' })
  }

  const db = getDb()
  const today = todayLocal()
  const settings = getSettings(db)
  const goalHours = getGoalHours(db)

  // Determine date bounds
  let from: string
  let to: string = parsed.data.to ?? today
  if (to > today) to = today

  const [ty, tm, td] = today.split('-').map(Number)
  const pad = (n: number) => String(n).padStart(2, '0')
  const offset = (days: number) => {
    const d = new Date(ty, tm - 1, td - days)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }

  const range = parsed.data.range ?? '30d'

  if (range === '7d') {
    from = offset(6)
  } else if (range === '30d') {
    from = offset(29)
  } else if (range === '90d') {
    from = offset(89)
  } else if (range === 'semester') {
    from = settings.semester_start || offset(89)
    if (settings.semester_end && settings.semester_end < to) {
      to = settings.semester_end
    }
  } else if (range === 'custom') {
    from = parsed.data.from ?? offset(29)
    to = parsed.data.to ?? today
  } else {
    from = offset(29)
  }

  if (from > to) {
    from = to
  }

  // 1. Compute DaySummaries for range
  const summaries = getDaySummaries(from, to, db, today)

  // 2. Aggregate overall metrics
  let totalCompleted = 0
  let totalSkipped = 0
  let totalMissed = 0
  let totalScheduled = 0

  summaries.forEach((s) => {
    if (s.state === 'future') return
    totalCompleted += s.completed
    totalSkipped += s.skipped
    totalMissed += s.missed
    totalScheduled += s.scheduled
  })

  const overallConsistency = calcConsistency(summaries)
  const totalStudyHours = calcStudyHours(summaries)

  // 3. Status Donut Breakdown
  const statusBreakdown = [
    { name: 'Completed', value: totalCompleted, color: '#7C3AED' },
    { name: 'Skipped', value: totalSkipped, color: '#F59E0B' },
    { name: 'Missed', value: totalMissed, color: '#E11D48' },
  ]

  // 4. Daily Trend with 7-Day Rolling Average
  const dailyTrend: Array<{ date: string; pct: number | null; rolling_avg: number | null }> = []
  const windowDays: number[] = []

  summaries.forEach((s) => {
    if (s.state === 'future' || s.is_rest || s.pct === null) {
      dailyTrend.push({ date: s.date, pct: null, rolling_avg: null })
      return
    }

    const pctVal = Math.round(s.pct * 100)
    windowDays.push(pctVal)
    if (windowDays.length > 7) windowDays.shift()

    const avg = Math.round(windowDays.reduce((a, b) => a + b, 0) / windowDays.length)
    dailyTrend.push({ date: s.date, pct: pctVal, rolling_avg: avg })
  })

  // 5. Day-of-week performance
  const dowPerformance = calcDowPerformance(summaries)

  // 6. Routine comparison
  const routineMap = new Map<number, { id: number; name: string; color: string; completed: number; scheduled: number }>()
  summaries.forEach((s) => {
    if (s.state === 'future' || s.is_rest) return
    s.items.forEach((item) => {
      let r = routineMap.get(item.routine_id)
      if (!r) {
        r = { id: item.routine_id, name: item.routine_name, color: '#7C3AED', completed: 0, scheduled: 0 }
        routineMap.set(item.routine_id, r)
      }
      r.scheduled++
      if (item.status === 'completed') r.completed++
    })
  })

  // Fetch actual routine colors
  const routineRows = db.prepare('SELECT id, color FROM routines').all() as Array<{ id: number; color: string }>
  routineRows.forEach((row) => {
    const r = routineMap.get(row.id)
    if (r) r.color = row.color
  })

  const routineComparison = [...routineMap.values()].map((r) => ({
    routine_id: r.id,
    name: r.name,
    color: r.color,
    completed: r.completed,
    scheduled: r.scheduled,
    pct: r.scheduled > 0 ? Math.round((r.completed / r.scheduled) * 100) : 0,
  }))

  // 7. Study Hours
  const weeklyStudyHours = calcWeeklyStudyHours(summaries, goalHours)
  const studyHoursBySubject = calcStudyHoursBySubject(summaries)

  // 8. Per-Activity Consistency (minimum 5 days scheduled to be ranked)
  const activityConsistencies = calcActivityConsistencies(summaries, 5)

  // Most consistent & least consistent
  const validRanked = activityConsistencies.filter((a) => a.consistency !== null)
  const mostConsistent = [...validRanked].sort((a, b) => (b.consistency ?? 0) - (a.consistency ?? 0)).slice(0, 5)
  const leastConsistent = [...validRanked].sort((a, b) => (a.consistency ?? 0) - (b.consistency ?? 0)).slice(0, 5)

  // 9. Exam period vs normal weeks comparison
  const examPeriods = db.prepare(`
    SELECT start_date, end_date
    FROM exam_periods
    WHERE archived_at IS NULL
  `).all() as Array<{ start_date: string; end_date: string }>

  const isExamDay = (dStr: string) => {
    return examPeriods.some((ep) => dStr >= ep.start_date && dStr <= ep.end_date)
  }

  let examDaysCount = 0
  let examCompleted = 0
  let examMissed = 0
  let examStudyMins = 0

  let normalDaysCount = 0
  let normalCompleted = 0
  let normalMissed = 0
  let normalStudyMins = 0

  summaries.forEach((s) => {
    if (s.state === 'future' || s.is_rest) return
    const inExam = isExamDay(s.date)

    // Duration study minutes on this day
    const studyMins = s.items
      .filter((i) => i.status === 'completed' && i.target_type === 'duration' && i.minutes_actual)
      .reduce((sum, i) => sum + (i.minutes_actual ?? 0), 0)

    if (inExam) {
      examDaysCount++
      examCompleted += s.completed
      examMissed += s.missed
      examStudyMins += studyMins
    } else {
      normalDaysCount++
      normalCompleted += s.completed
      normalMissed += s.missed
      normalStudyMins += studyMins
    }
  })

  const examConsistency = examCompleted + examMissed > 0 ? examCompleted / (examCompleted + examMissed) : null
  const normalConsistency = normalCompleted + normalMissed > 0 ? normalCompleted / (normalCompleted + normalMissed) : null

  // Weekly scaled hours (daily average * 7)
  const examWeeklyStudyHours = examDaysCount > 0 ? ((examStudyMins / 60) / examDaysCount) * 7 : 0
  const normalWeeklyStudyHours = normalDaysCount > 0 ? ((normalStudyMins / 60) / normalDaysCount) * 7 : 0

  res.json({
    from,
    to,
    range,
    overall_consistency: overallConsistency,
    total_completed: totalCompleted,
    total_skipped: totalSkipped,
    total_missed: totalMissed,
    total_scheduled: totalScheduled,
    total_study_hours: totalStudyHours,
    weekly_goal_hours: goalHours,
    status_breakdown: statusBreakdown,
    daily_trend: dailyTrend,
    dow_performance: dowPerformance,
    routine_comparison: routineComparison,
    weekly_study_hours: weeklyStudyHours,
    study_hours_by_subject: studyHoursBySubject,
    activity_consistencies: activityConsistencies,
    most_consistent: mostConsistent,
    least_consistent: leastConsistent,
    exam_comparison: {
      exam_days_count: examDaysCount,
      normal_days_count: normalDaysCount,
      exam_consistency: examConsistency,
      normal_consistency: normalConsistency,
      exam_weekly_study_hours: Number(examWeeklyStudyHours.toFixed(1)),
      normal_weekly_study_hours: Number(normalWeeklyStudyHours.toFixed(1)),
    },
  })
})

export default router
