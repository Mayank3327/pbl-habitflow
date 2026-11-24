import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/database.js'
import { getDaySummaries } from '../db/queries.js'
import { todayLocal, dateStrToBit } from '../engine/engine.js'

const router = Router()

const RoutineSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid color code'),
  icon: z.string().trim().min(1, 'Icon name is required').max(30),
})

const ReorderSchema = z.object({
  orders: z.array(z.object({
    id: z.number().int().positive(),
    sort_order: z.number().int(),
  })).min(1),
})

/**
 * GET /api/routines
 * Returns active routines with current activity counts and this week's completion percentage.
 */
router.get('/', (_req, res) => {
  const db = getDb()
  const today = todayLocal()

  const routines = db.prepare(`
    SELECT r.id, r.name, r.color, r.icon, r.sort_order, r.archived_at, r.created_at,
      (
        SELECT COUNT(DISTINCT a.id)
        FROM activities a
        JOIN activity_versions av ON av.activity_id = a.id
        WHERE av.routine_id = r.id
          AND a.archived_at IS NULL
          AND av.valid_to IS NULL
          AND av.is_active = 1
      ) AS activity_count
    FROM routines r
    WHERE r.archived_at IS NULL
    ORDER BY r.sort_order ASC, r.id ASC
  `).all() as Array<{
    id: number
    name: string
    color: string
    icon: string
    sort_order: number
    archived_at: string | null
    created_at: string
    activity_count: number
    week_completion_pct?: number | null
  }>

  // Calculate this week's completion percentage per routine
  const [y, m, d] = today.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const daysFromMon = dateStrToBit(today) // 0=Mon
  const mon = new Date(y, m - 1, d - daysFromMon)
  const pad = (n: number) => String(n).padStart(2, '0')
  const monStr = `${mon.getFullYear()}-${pad(mon.getMonth() + 1)}-${pad(mon.getDate())}`

  const summaries = getDaySummaries(monStr, today, db, today)

  // Aggregate completion per routine
  const routineStats = new Map<number, { completed: number; missed: number }>()
  for (const s of summaries) {
    if (s.is_rest || s.state === 'future') continue
    for (const item of s.items) {
      let stat = routineStats.get(item.routine_id)
      if (!stat) {
        stat = { completed: 0, missed: 0 }
        routineStats.set(item.routine_id, stat)
      }
      if (item.status === 'completed') stat.completed++
      else if (item.status === 'missed') stat.missed++
    }
  }

  for (const r of routines) {
    const stat = routineStats.get(r.id)
    if (stat) {
      const denom = stat.completed + stat.missed
      r.week_completion_pct = denom > 0 ? stat.completed / denom : null
    } else {
      r.week_completion_pct = null
    }
  }

  res.json(routines)
})

/**
 * PUT /api/routines/reorder
 * Reorders routines.
 */
router.put('/reorder', (req, res) => {
  const parsed = ReorderSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid order payload' })
  }

  const db = getDb()
  const updateStmt = db.prepare('UPDATE routines SET sort_order = ? WHERE id = ?')

  db.transaction(() => {
    for (const item of parsed.data.orders) {
      updateStmt.run(item.sort_order, item.id)
    }
  })()

  res.json({ ok: true })
})

/**
 * POST /api/routines
 * Creates a new routine.
 */
router.post('/', (req, res) => {
  const parsed = RoutineSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' })
  }

  const db = getDb()
  const today = todayLocal()

  // Find max sort_order
  const maxOrder = db.prepare('SELECT MAX(sort_order) as max_order FROM routines').get() as { max_order: number | null }
  const nextOrder = (maxOrder.max_order ?? 0) + 1

  const info = db.prepare(`
    INSERT INTO routines (name, color, icon, sort_order, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(parsed.data.name, parsed.data.color, parsed.data.icon, nextOrder, today)

  const created = db.prepare(`
    SELECT id, name, color, icon, sort_order, archived_at, created_at, 0 as activity_count
    FROM routines WHERE id = ?
  `).get(info.lastInsertRowid)

  res.status(201).json(created)
})

/**
 * PUT /api/routines/:id
 * Updates routine name, color, or icon.
 */
router.put('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid id' })

  const parsed = RoutineSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' })
  }

  const db = getDb()
  const info = db.prepare(`
    UPDATE routines
    SET name = ?, color = ?, icon = ?
    WHERE id = ? AND archived_at IS NULL
  `).run(parsed.data.name, parsed.data.color, parsed.data.icon, id)

  if (info.changes === 0) {
    return res.status(404).json({ error: 'Routine not found' })
  }

  const updated = db.prepare(`
    SELECT id, name, color, icon, sort_order, archived_at, created_at
    FROM routines WHERE id = ?
  `).get(id)

  res.json(updated)
})

/**
 * DELETE /api/routines/:id
 * Archives routine (soft delete). Historical activity logs are preserved.
 */
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid id' })

  const db = getDb()
  const today = todayLocal()

  const info = db.prepare(`
    UPDATE routines
    SET archived_at = ?
    WHERE id = ? AND archived_at IS NULL
  `).run(today, id)

  if (info.changes === 0) {
    return res.status(404).json({ error: 'Routine not found' })
  }

  res.json({ ok: true, id, archived_at: today })
})

export default router
