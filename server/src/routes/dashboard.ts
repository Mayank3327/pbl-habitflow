import { Router } from 'express'
import { getDb } from '../db/database.js'
import {
  getTodaySummary,
  getStreakInfo,
  getConsistency30,
  getDaySummaries,
  getStudyHoursThisWeek,
  getNextExam,
  getRecentLogs,
  getSettings,
} from '../db/queries.js'
import { todayLocal } from '../engine/engine.js'

const router = Router()

/** GET /api/dashboard */
router.get('/', (_req, res) => {
  const db = getDb()
  const today = todayLocal()
  const settings = getSettings(db)

  const daySummary    = getTodaySummary(db, today)
  const streak        = getStreakInfo(db, today)
  const consistency30 = getConsistency30(db, today)
  const studyHours    = getStudyHoursThisWeek(db, today)
  const nextExam      = getNextExam(db, today)
  const recentLogs    = getRecentLogs(db, 10)

  // Last 7 days (including today)
  const [ty, tm, td] = today.split('-').map(Number)
  const from7 = new Date(ty, tm - 1, td - 6)
  const pad = (n: number) => String(n).padStart(2, '0')
  const from7Str = `${from7.getFullYear()}-${pad(from7.getMonth() + 1)}-${pad(from7.getDate())}`
  const last7 = getDaySummaries(from7Str, today, db, today)

  res.json({
    today,
    display_name:            settings.display_name ?? 'Student',
    day_summary:             daySummary,
    streak,
    consistency_30:          consistency30,
    last_7_days:             last7,
    study_hours_this_week:   studyHours,
    weekly_goal_hours:       Number(settings.weekly_goal_hours ?? 15),
    next_exam:               nextExam ?? null,
    recent_logs:             recentLogs,
  })
})

export default router
