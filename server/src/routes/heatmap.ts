import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/database.js'
import { getDaySummaries } from '../db/queries.js'
import { todayLocal } from '../engine/engine.js'

const router = Router()

const QuerySchema = z.object({
  year:     z.string().regex(/^\d{4}$/).optional(),
  semester: z.enum(['full', 'semester']).optional().default('full'),
})

/** GET /api/heatmap?year=2026&semester=full */
router.get('/', (req, res) => {
  const parsed = QuerySchema.safeParse(req.query)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() })

  const db    = getDb()
  const today = todayLocal()
  const year  = Number(parsed.data.year ?? today.substring(0, 4))

  let from = `${year}-01-01`
  let to   = `${year}-12-31`

  // If 'semester' view: use semester_start/end from settings if available
  if (parsed.data.semester === 'semester') {
    const settings = db.prepare('SELECT key, value FROM settings WHERE key IN (?, ?)').all(
      'semester_start', 'semester_end',
    ) as { key: string; value: string }[]
    const sm: Record<string, string> = {}
    settings.forEach(r => { sm[r.key] = r.value })
    if (sm.semester_start) from = sm.semester_start
    if (sm.semester_end)   to   = sm.semester_end
  }

  // Cap `to` at today (no future days in heatmap need computing beyond level)
  if (to > today) to = today

  const summaries = getDaySummaries(from, to, db, today)

  // Load exam periods for overlay
  const examPeriods = db.prepare(`
    SELECT id, name, start_date, end_date
    FROM exam_periods
    WHERE archived_at IS NULL AND start_date <= ? AND end_date >= ?
    ORDER BY start_date
  `).all(to, from)

  res.json({
    year,
    from,
    to,
    days: summaries.map(s => ({
      date:          s.date,
      heatmap_level: s.heatmap_level,
      state:         s.state,
      pct:           s.pct,
      is_rest:       s.is_rest,
      completed:     s.completed,
      missed:        s.missed,
      skipped:       s.skipped,
      scheduled:     s.scheduled,
    })),
    exam_periods: examPeriods,
  })
})

export default router
