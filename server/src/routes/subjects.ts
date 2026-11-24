import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/database.js'
import { todayLocal } from '../engine/engine.js'

const router = Router()

const SubjectSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(50),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid color code'),
})

/**
 * GET /api/subjects
 * Returns all active (non-archived) subjects.
 */
router.get('/', (_req, res) => {
  const db = getDb()
  const rows = db.prepare(`
    SELECT id, name, color, archived_at
    FROM subjects
    WHERE archived_at IS NULL
    ORDER BY name ASC
  `).all()
  res.json(rows)
})

/**
 * POST /api/subjects
 * Creates a new subject.
 */
router.post('/', (req, res) => {
  const parsed = SubjectSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' })
  }

  const db = getDb()
  try {
    const info = db.prepare(`
      INSERT INTO subjects (name, color)
      VALUES (?, ?)
    `).run(parsed.data.name, parsed.data.color)

    const created = db.prepare('SELECT id, name, color, archived_at FROM subjects WHERE id = ?').get(info.lastInsertRowid)
    res.status(201).json(created)
  } catch (err: unknown) {
    if (String(err).includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'A subject with this name already exists' })
    }
    res.status(500).json({ error: 'Failed to create subject' })
  }
})

/**
 * PUT /api/subjects/:id
 * Updates an existing subject (name, color).
 */
router.put('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid id' })

  const parsed = SubjectSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' })
  }

  const db = getDb()
  try {
    const info = db.prepare(`
      UPDATE subjects
      SET name = ?, color = ?
      WHERE id = ? AND archived_at IS NULL
    `).run(parsed.data.name, parsed.data.color, id)

    if (info.changes === 0) {
      return res.status(404).json({ error: 'Subject not found' })
    }

    const updated = db.prepare('SELECT id, name, color, archived_at FROM subjects WHERE id = ?').get(id)
    res.json(updated)
  } catch (err: unknown) {
    if (String(err).includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'A subject with this name already exists' })
    }
    res.status(500).json({ error: 'Failed to update subject' })
  }
})

/**
 * DELETE /api/subjects/:id
 * Soft deletes (archives) a subject.
 */
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid id' })

  const db = getDb()
  const today = todayLocal()

  const info = db.prepare(`
    UPDATE subjects
    SET archived_at = ?
    WHERE id = ? AND archived_at IS NULL
  `).run(today, id)

  if (info.changes === 0) {
    return res.status(404).json({ error: 'Subject not found' })
  }

  res.json({ ok: true, id, archived_at: today })
})

export default router
