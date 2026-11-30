import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/database.js'
import { todayLocal } from '../engine/engine.js'

const router = Router()

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/

const ActivityBaseSchema = z.object({
  routine_id: z.number().int().positive('Routine is required'),
  subject_id: z.number().int().positive().nullable().optional(),
  name: z.string().trim().min(1, 'Name is required').max(100),
  description: z.string().trim().max(300).nullable().optional(),
  target_type: z.enum(['check', 'count', 'duration']),
  target_value: z.number().positive().nullable().optional(),
  target_unit: z.string().trim().max(20).nullable().optional(),
  weekdays: z.number().int().min(1).max(127), // bitmask: bit0=Mon ... bit6=Sun
  start_time: z.string().trim().regex(timeRegex, 'Start time must be HH:mm').nullable().optional(),
  end_time: z.string().trim().regex(timeRegex, 'End time must be HH:mm').nullable().optional(),
})

const ActivityCreateSchema = ActivityBaseSchema
  .refine(data => {
    const hasStart = !!data.start_time
    const hasEnd = !!data.end_time
    return (hasStart && hasEnd) || (!hasStart && !hasEnd)
  }, {
    message: 'Start time and end time must be provided together',
    path: ['end_time'],
  })
  .refine(data => {
    if (!data.start_time || !data.end_time) return true
    return data.end_time > data.start_time
  }, {
    message: 'End time must be after start time',
    path: ['end_time'],
  })

const ActivityUpdateSchema = ActivityCreateSchema

/**
 * GET /api/activities
 * Returns list of current active activity configurations.
 * Supports optional ?routine_id filter.
 */
router.get('/', (req, res) => {
  const db = getDb()
  const routineId = req.query.routine_id ? Number(req.query.routine_id) : null

  let query = `
    SELECT
      a.id,
      av.id AS current_version_id,
      av.routine_id,
      r.name AS routine_name,
      r.color AS routine_color,
      av.subject_id,
      s.name AS subject_name,
      s.color AS subject_color,
      av.name,
      av.description,
      av.target_type,
      av.target_value,
      av.target_unit,
      av.weekdays,
      av.start_time,
      av.end_time,
      av.is_active,
      av.valid_from,
      a.archived_at
    FROM activities a
    JOIN activity_versions av ON av.activity_id = a.id AND av.valid_to IS NULL
    JOIN routines r ON r.id = av.routine_id
    LEFT JOIN subjects s ON s.id = av.subject_id
    WHERE a.archived_at IS NULL AND r.archived_at IS NULL
  `
  const params: unknown[] = []
  if (routineId && !isNaN(routineId)) {
    query += ' AND av.routine_id = ?'
    params.push(routineId)
  }

  query += ' ORDER BY r.sort_order ASC, av.name ASC'

  const activities = db.prepare(query).all(...params)
  res.json(activities)
})

/**
 * POST /api/activities
 * Creates a new activity with initial version valid from today.
 */
router.post('/', (req, res) => {
  const parsed = ActivityCreateSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' })
  }

  const db = getDb()
  const today = todayLocal()
  const d = parsed.data

  let newActId: number = 0
  let newVerId: number = 0

  db.transaction(() => {
    // Verify routine exists and is active
    const routine = db.prepare('SELECT id FROM routines WHERE id = ? AND archived_at IS NULL').get(d.routine_id)
    if (!routine) throw new Error('Routine does not exist or is archived')

    // Verify subject if provided
    if (d.subject_id) {
      const subject = db.prepare('SELECT id FROM subjects WHERE id = ? AND archived_at IS NULL').get(d.subject_id)
      if (!subject) throw new Error('Subject does not exist or is archived')
    }

    const actInfo = db.prepare('INSERT INTO activities (created_at) VALUES (?)').run(today)
    newActId = Number(actInfo.lastInsertRowid)

    const verInfo = db.prepare(`
      INSERT INTO activity_versions (
        activity_id, routine_id, subject_id, name, description,
        target_type, target_value, target_unit, weekdays,
        start_time, end_time,
        valid_from, valid_to, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1)
    `).run(
      newActId,
      d.routine_id,
      d.subject_id ?? null,
      d.name,
      d.description ?? null,
      d.target_type,
      d.target_value ?? null,
      d.target_unit ?? null,
      d.weekdays,
      d.start_time ?? null,
      d.end_time ?? null,
      today
    )
    newVerId = Number(verInfo.lastInsertRowid)
  })()

  const created = db.prepare(`
    SELECT
      a.id,
      av.id AS current_version_id,
      av.routine_id,
      r.name AS routine_name,
      r.color AS routine_color,
      av.subject_id,
      s.name AS subject_name,
      s.color AS subject_color,
      av.name,
      av.description,
      av.target_type,
      av.target_value,
      av.target_unit,
      av.weekdays,
      av.start_time,
      av.end_time,
      av.is_active,
      av.valid_from,
      a.archived_at
    FROM activities a
    JOIN activity_versions av ON av.id = ?
    JOIN routines r ON r.id = av.routine_id
    LEFT JOIN subjects s ON s.id = av.subject_id
    WHERE a.id = ?
  `).get(newVerId, newActId)

  res.status(201).json(created)
})

/**
 * PUT /api/activities/:id
 * Versioned edit of an activity.
 * - If current version started today, update in-place.
 * - If current version started before today, close it with valid_to = today and create a new version valid_from = today.
 * Preserves 100% historical accuracy for past dates!
 */
router.put('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid activity id' })

  const parsed = ActivityUpdateSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' })
  }

  const db = getDb()
  const today = todayLocal()
  const d = parsed.data

  let updatedVerId: number = 0

  try {
    db.transaction(() => {
      // Find current open version
      const cur = db.prepare(`
        SELECT id, valid_from, is_active
        FROM activity_versions
        WHERE activity_id = ? AND valid_to IS NULL
      `).get(id) as { id: number; valid_from: string; is_active: number } | undefined

      if (!cur) throw new Error('Activity not found or archived')

      if (cur.valid_from === today) {
        // Edit made on same day as creation or previous edit -> update in place
        db.prepare(`
          UPDATE activity_versions
          SET routine_id = ?, subject_id = ?, name = ?, description = ?,
              target_type = ?, target_value = ?, target_unit = ?, weekdays = ?,
              start_time = ?, end_time = ?
          WHERE id = ?
        `).run(
          d.routine_id,
          d.subject_id ?? null,
          d.name,
          d.description ?? null,
          d.target_type,
          d.target_value ?? null,
          d.target_unit ?? null,
          d.weekdays,
          d.start_time ?? null,
          d.end_time ?? null,
          cur.id
        )
        updatedVerId = cur.id
      } else {
        // Version started on a past date -> close current version with valid_to = today
        db.prepare('UPDATE activity_versions SET valid_to = ? WHERE id = ?').run(today, cur.id)

        // Insert new version valid from today
        const verInfo = db.prepare(`
          INSERT INTO activity_versions (
            activity_id, routine_id, subject_id, name, description,
            target_type, target_value, target_unit, weekdays,
            start_time, end_time,
            valid_from, valid_to, is_active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
        `).run(
          id,
          d.routine_id,
          d.subject_id ?? null,
          d.name,
          d.description ?? null,
          d.target_type,
          d.target_value ?? null,
          d.target_unit ?? null,
          d.weekdays,
          d.start_time ?? null,
          d.end_time ?? null,
          today,
          cur.is_active
        )
        updatedVerId = Number(verInfo.lastInsertRowid)
      }
    })()
  } catch (err: unknown) {
    return res.status(400).json({ error: (err as Error).message })
  }

  const result = db.prepare(`
    SELECT
      a.id,
      av.id AS current_version_id,
      av.routine_id,
      r.name AS routine_name,
      r.color AS routine_color,
      av.subject_id,
      s.name AS subject_name,
      s.color AS subject_color,
      av.name,
      av.description,
      av.target_type,
      av.target_value,
      av.target_unit,
      av.weekdays,
      av.start_time,
      av.end_time,
      av.is_active,
      av.valid_from,
      a.archived_at
    FROM activities a
    JOIN activity_versions av ON av.id = ?
    JOIN routines r ON r.id = av.routine_id
    LEFT JOIN subjects s ON s.id = av.subject_id
    WHERE a.id = ?
  `).get(updatedVerId, id)

  res.json(result)
})

/**
 * PATCH /api/activities/:id/toggle
 * Toggles active/inactive status with versioning.
 * Inactive activities stop appearing from today onwards, but past records stay unchanged.
 */
router.patch('/:id/toggle', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid activity id' })

  const db = getDb()
  const today = todayLocal()

  let newStatus = 0

  try {
    db.transaction(() => {
      const cur = db.prepare(`
        SELECT *
        FROM activity_versions
        WHERE activity_id = ? AND valid_to IS NULL
      `).get(id) as Record<string, unknown> | undefined

      if (!cur) throw new Error('Activity not found or archived')

      const curActive = Number(cur.is_active) === 1
      newStatus = curActive ? 0 : 1

      if (cur.valid_from === today) {
        db.prepare('UPDATE activity_versions SET is_active = ? WHERE id = ?').run(newStatus, cur.id)
      } else {
        db.prepare('UPDATE activity_versions SET valid_to = ? WHERE id = ?').run(today, cur.id)
        db.prepare(`
          INSERT INTO activity_versions (
            activity_id, routine_id, subject_id, name, description,
            target_type, target_value, target_unit, weekdays,
            start_time, end_time,
            valid_from, valid_to, is_active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
        `).run(
          id,
          cur.routine_id,
          cur.subject_id,
          cur.name,
          cur.description,
          cur.target_type,
          cur.target_value,
          cur.target_unit,
          cur.weekdays,
          cur.start_time ?? null,
          cur.end_time ?? null,
          today,
          newStatus
        )
      }
    })()
  } catch (err: unknown) {
    return res.status(400).json({ error: (err as Error).message })
  }

  res.json({ ok: true, id, is_active: newStatus === 1 })
})

/**
 * DELETE /api/activities/:id
 * Soft deletes (archives) an activity. Historical records remain visible.
 */
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid activity id' })

  const db = getDb()
  const today = todayLocal()

  const info = db.prepare(`
    UPDATE activities
    SET archived_at = ?
    WHERE id = ? AND archived_at IS NULL
  `).run(today, id)

  if (info.changes === 0) {
    return res.status(404).json({ error: 'Activity not found' })
  }

  res.json({ ok: true, id, archived_at: today })
})

export default router
