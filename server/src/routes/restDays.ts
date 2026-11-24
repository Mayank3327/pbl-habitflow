import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/database.js'
import { dateRange } from '../engine/engine.js'

const router = Router()

const SingleRestDaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().max(200).nullable().optional(),
})

const RangeRestDaySchema = z.object({
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().max(200).nullable().optional(),
})

const PostRestDaySchema = z.union([SingleRestDaySchema, RangeRestDaySchema])

/**
 * GET /api/rest-days
 * Returns all declared rest days.
 */
router.get('/', (_req, res) => {
  const db = getDb()
  const rows = db.prepare('SELECT date, note FROM rest_days ORDER BY date ASC').all()
  res.json(rows)
})

/**
 * POST /api/rest-days
 * Declares a single rest day or a date range (Break Mode).
 * Each date is stored as a separate row in rest_days(date, note).
 */
router.post('/', (req, res) => {
  const parsed = PostRestDaySchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' })
  }

  const db = getDb()
  const insertStmt = db.prepare('INSERT OR REPLACE INTO rest_days (date, note) VALUES (?, ?)')

  if ('date' in parsed.data) {
    insertStmt.run(parsed.data.date, parsed.data.note ?? null)
    return res.status(201).json({ ok: true, dates: [parsed.data.date] })
  }

  const { start_date, end_date, note } = parsed.data
  if (start_date > end_date) {
    return res.status(400).json({ error: 'start_date must be before or equal to end_date' })
  }

  const datesAdded: string[] = []
  db.transaction(() => {
    for (const d of dateRange(start_date, end_date)) {
      insertStmt.run(d, note ?? 'Break Mode')
      datesAdded.push(d)
    }
  })()

  res.status(201).json({ ok: true, count: datesAdded.length, dates: datesAdded })
})

/**
 * DELETE /api/rest-days/:date
 * Unmarks a declared rest day.
 */
router.delete('/:date', (req, res) => {
  const date = req.params.date
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Invalid date format' })
  }

  const db = getDb()
  const info = db.prepare('DELETE FROM rest_days WHERE date = ?').run(date)

  res.json({ ok: true, date, removed: info.changes > 0 })
})

export default router
