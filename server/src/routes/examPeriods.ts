import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/database.js'
import { todayLocal } from '../engine/engine.js'

const router = Router()

const ExamPeriodSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid start date'),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid end date'),
})

/**
 * GET /api/exam-periods
 * Returns all active exam periods ordered by start date.
 */
router.get('/', (_req, res) => {
  const db = getDb()
  const rows = db.prepare(`
    SELECT id, name, start_date, end_date, archived_at
    FROM exam_periods
    WHERE archived_at IS NULL
    ORDER BY start_date ASC
  `).all()
  res.json(rows)
})

/**
 * POST /api/exam-periods
 * Creates a new exam period.
 */
router.post('/', (req, res) => {
  const parsed = ExamPeriodSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' })
  }

  const { name, start_date, end_date } = parsed.data
  if (start_date > end_date) {
    return res.status(400).json({ error: 'Start date must be on or before end date' })
  }

  const db = getDb()
  const info = db.prepare(`
    INSERT INTO exam_periods (name, start_date, end_date)
    VALUES (?, ?, ?)
  `).run(name, start_date, end_date)

  const created = db.prepare('SELECT id, name, start_date, end_date FROM exam_periods WHERE id = ?').get(info.lastInsertRowid)
  res.status(201).json(created)
})

/**
 * PUT /api/exam-periods/:id
 * Updates an exam period.
 */
router.put('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid id' })

  const parsed = ExamPeriodSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' })
  }

  const { name, start_date, end_date } = parsed.data
  if (start_date > end_date) {
    return res.status(400).json({ error: 'Start date must be on or before end date' })
  }

  const db = getDb()
  const info = db.prepare(`
    UPDATE exam_periods
    SET name = ?, start_date = ?, end_date = ?
    WHERE id = ? AND archived_at IS NULL
  `).run(name, start_date, end_date, id)

  if (info.changes === 0) {
    return res.status(404).json({ error: 'Exam period not found' })
  }

  const updated = db.prepare('SELECT id, name, start_date, end_date FROM exam_periods WHERE id = ?').get(id)
  res.json(updated)
})

/**
 * DELETE /api/exam-periods/:id
 * Soft deletes (archives) an exam period.
 */
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid id' })

  const db = getDb()
  const today = todayLocal()

  const info = db.prepare(`
    UPDATE exam_periods
    SET archived_at = ?
    WHERE id = ? AND archived_at IS NULL
  `).run(today, id)

  if (info.changes === 0) {
    return res.status(404).json({ error: 'Exam period not found' })
  }

  res.json({ ok: true, id, archived_at: today })
})

export default router
