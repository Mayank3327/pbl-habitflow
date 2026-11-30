/**
 * REST API routes for Subjects & Syllabus Tracker
 */

import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/database.js'
import {
  getAllSubjectsWithSyllabus,
  getSubjectDetail,
  getRevisionQueue,
  toggleTopicDone,
  markTopicRevised,
  setModuleCompletion,
  searchTopics,
} from '../db/syllabusQueries.js'
import { todayLocal, offsetDate } from '../engine/engine.js'

const router = Router()

// ── Subjects & Detail ─────────────────────────────────────────────────────────

router.get('/subjects', (req, res) => {
  const db = getDb()
  const showArchived = req.query.show_archived === 'true'
  const subjects = getAllSubjectsWithSyllabus(db, { showArchived })
  res.json({ subjects })
})

router.get('/subjects/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid subject ID' })

  const db = getDb()
  const showArchived = req.query.show_archived === 'true'
  const detail = getSubjectDetail(db, id, { showArchived })

  if (!detail) return res.status(404).json({ error: 'Subject not found' })
  res.json(detail)
})

// ── Modules CRUD ─────────────────────────────────────────────────────────────

const CreateModuleSchema = z.object({
  title: z.string().min(1).max(120),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
})

router.post('/subjects/:id/modules', (req, res) => {
  const subjectId = Number(req.params.id)
  if (isNaN(subjectId)) return res.status(400).json({ error: 'Invalid subject ID' })

  const parsed = CreateModuleSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.format() })

  const db = getDb()
  // Determine next sort_order
  const maxOrder = db.prepare(`
    SELECT MAX(sort_order) as m FROM modules WHERE subject_id = ?
  `).get(subjectId) as { m: number | null }
  const sortOrder = (maxOrder?.m ?? -1) + 1

  const info = db.prepare(`
    INSERT INTO modules (subject_id, title, target_date, sort_order)
    VALUES (?, ?, ?, ?)
  `).run(subjectId, parsed.data.title.trim(), parsed.data.target_date ?? null, sortOrder)

  const created = db.prepare('SELECT * FROM modules WHERE id = ?').get(info.lastInsertRowid)
  res.status(201).json(created)
})

const UpdateModuleSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
})

router.put('/modules/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid module ID' })

  const parsed = UpdateModuleSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.format() })

  const db = getDb()
  const existing = db.prepare('SELECT * FROM modules WHERE id = ?').get(id)
  if (!existing) return res.status(404).json({ error: 'Module not found' })

  if (parsed.data.title !== undefined) {
    db.prepare('UPDATE modules SET title = ? WHERE id = ?').run(parsed.data.title.trim(), id)
  }
  if (parsed.data.target_date !== undefined) {
    db.prepare('UPDATE modules SET target_date = ? WHERE id = ?').run(parsed.data.target_date, id)
  }

  const updated = db.prepare('SELECT * FROM modules WHERE id = ?').get(id)
  res.json(updated)
})

router.delete('/modules/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid module ID' })

  const db = getDb()
  db.prepare(`
    UPDATE modules SET archived_at = strftime('%Y-%m-%d', 'now') WHERE id = ?
  `).run(id)

  res.json({ ok: true, id })
})

router.post('/subjects/:id/modules/reorder', (req, res) => {
  const subjectId = Number(req.params.id)
  const moduleIds = req.body.module_ids as number[]
  if (!Array.isArray(moduleIds)) return res.status(400).json({ error: 'module_ids array required' })

  const db = getDb()
  db.transaction(() => {
    moduleIds.forEach((modId, index) => {
      db.prepare('UPDATE modules SET sort_order = ? WHERE id = ? AND subject_id = ?').run(index, modId, subjectId)
    })
  })()

  res.json({ ok: true })
})

router.post('/subjects/:id/modules/bulk', (req, res) => {
  const subjectId = Number(req.params.id)
  const text = String(req.body.text ?? '')
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  if (lines.length === 0) return res.status(400).json({ error: 'No non-empty module lines provided' })

  const db = getDb()
  const maxOrder = db.prepare(`
    SELECT MAX(sort_order) as m FROM modules WHERE subject_id = ?
  `).get(subjectId) as { m: number | null }
  let startOrder = (maxOrder?.m ?? -1) + 1

  const insertedIds: number[] = []
  db.transaction(() => {
    for (const title of lines) {
      const info = db.prepare(`
        INSERT INTO modules (subject_id, title, sort_order)
        VALUES (?, ?, ?)
      `).run(subjectId, title, startOrder++)
      insertedIds.push(Number(info.lastInsertRowid))
    }
  })()

  res.status(201).json({ ok: true, count: insertedIds.length, ids: insertedIds })
})

// ── Topics CRUD ──────────────────────────────────────────────────────────────

const CreateTopicSchema = z.object({
  title: z.string().min(1).max(200),
  notes: z.string().max(2000).optional().nullable(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  confidence: z.number().int().min(1).max(5).default(3),
})

router.post('/modules/:id/topics', (req, res) => {
  const moduleId = Number(req.params.id)
  if (isNaN(moduleId)) return res.status(400).json({ error: 'Invalid module ID' })

  const parsed = CreateTopicSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.format() })

  const db = getDb()
  const maxOrder = db.prepare(`
    SELECT MAX(sort_order) as m FROM topics WHERE module_id = ?
  `).get(moduleId) as { m: number | null }
  const sortOrder = (maxOrder?.m ?? -1) + 1

  const info = db.prepare(`
    INSERT INTO topics (module_id, title, notes, priority, confidence, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    moduleId,
    parsed.data.title.trim(),
    parsed.data.notes ?? null,
    parsed.data.priority,
    parsed.data.confidence,
    sortOrder
  )

  const created = db.prepare('SELECT * FROM topics WHERE id = ?').get(info.lastInsertRowid)
  res.status(201).json(created)
})

const UpdateTopicSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  notes: z.string().max(2000).optional().nullable(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  confidence: z.number().int().min(1).max(5).optional(),
})

router.put('/topics/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid topic ID' })

  const parsed = UpdateTopicSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.format() })

  const db = getDb()
  const existing = db.prepare('SELECT * FROM topics WHERE id = ?').get(id)
  if (!existing) return res.status(404).json({ error: 'Topic not found' })

  if (parsed.data.title !== undefined) {
    db.prepare('UPDATE topics SET title = ? WHERE id = ?').run(parsed.data.title.trim(), id)
  }
  if (parsed.data.notes !== undefined) {
    db.prepare('UPDATE topics SET notes = ? WHERE id = ?').run(parsed.data.notes, id)
  }
  if (parsed.data.priority !== undefined) {
    db.prepare('UPDATE topics SET priority = ? WHERE id = ?').run(parsed.data.priority, id)
  }
  if (parsed.data.confidence !== undefined) {
    db.prepare('UPDATE topics SET confidence = ? WHERE id = ?').run(parsed.data.confidence, id)
  }

  const updated = db.prepare('SELECT * FROM topics WHERE id = ?').get(id)
  res.json(updated)
})

router.delete('/topics/:id', (req, res) => {
  const id = Number(req.params.id)
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid topic ID' })

  const db = getDb()
  db.prepare(`
    UPDATE topics SET archived_at = strftime('%Y-%m-%d', 'now') WHERE id = ?
  `).run(id)

  res.json({ ok: true, id })
})

router.post('/modules/:id/topics/reorder', (req, res) => {
  const moduleId = Number(req.params.id)
  const topicIds = req.body.topic_ids as number[]
  if (!Array.isArray(topicIds)) return res.status(400).json({ error: 'topic_ids array required' })

  const db = getDb()
  db.transaction(() => {
    topicIds.forEach((tId, index) => {
      db.prepare('UPDATE topics SET sort_order = ? WHERE id = ? AND module_id = ?').run(index, tId, moduleId)
    })
  })()

  res.json({ ok: true })
})

router.post('/modules/:id/topics/bulk', (req, res) => {
  const moduleId = Number(req.params.id)
  const text = String(req.body.text ?? '')
  const priority = (req.body.priority as 'low' | 'medium' | 'high') ?? 'medium'

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  if (lines.length === 0) return res.status(400).json({ error: 'No non-empty topic lines provided' })

  const db = getDb()
  const maxOrder = db.prepare(`
    SELECT MAX(sort_order) as m FROM topics WHERE module_id = ?
  `).get(moduleId) as { m: number | null }
  let startOrder = (maxOrder?.m ?? -1) + 1

  const insertedIds: number[] = []
  db.transaction(() => {
    for (const title of lines) {
      const info = db.prepare(`
        INSERT INTO topics (module_id, title, priority, confidence, sort_order)
        VALUES (?, ?, ?, 3, ?)
      `).run(moduleId, title, priority, startOrder++)
      insertedIds.push(Number(info.lastInsertRowid))
    }
  })()

  res.status(201).json({ ok: true, count: insertedIds.length, ids: insertedIds })
})

// ── Toggle Done & Revision Actions ───────────────────────────────────────────

router.post('/topics/:id/toggle', (req, res) => {
  const id = Number(req.params.id)
  const isDone = Boolean(req.body.is_done)
  const today = (req.body.date as string) ?? todayLocal()

  try {
    const db = getDb()
    const updated = toggleTopicDone(db, id, isDone, today)
    res.json(updated)
  } catch (err: unknown) {
    res.status(400).json({ error: (err as Error).message })
  }
})

router.post('/topics/:id/revised', (req, res) => {
  const id = Number(req.params.id)
  const today = (req.body.date as string) ?? todayLocal()

  try {
    const db = getDb()
    const updated = markTopicRevised(db, id, today)
    res.json(updated)
  } catch (err: unknown) {
    res.status(400).json({ error: (err as Error).message })
  }
})

router.post('/modules/:id/bulk-status', (req, res) => {
  const id = Number(req.params.id)
  const isDone = Boolean(req.body.is_done)
  const today = (req.body.date as string) ?? todayLocal()

  try {
    const db = getDb()
    setModuleCompletion(db, id, isDone, today)
    res.json({ ok: true, module_id: id, is_done: isDone })
  } catch (err: unknown) {
    res.status(400).json({ error: (err as Error).message })
  }
})

// ── Revision Queue & Search ───────────────────────────────────────────────────

router.get('/revision-queue', (req, res) => {
  const db = getDb()
  const today = (req.query.date as string) ?? todayLocal()
  const queue = getRevisionQueue(db, today)
  res.json({ queue, count: queue.length })
})

router.get('/search', (req, res) => {
  const db = getDb()
  const q = req.query.q as string | undefined
  const subjectId = req.query.subject_id ? Number(req.query.subject_id) : undefined
  const status = req.query.status as 'done' | 'pending' | undefined
  const priority = req.query.priority as string | undefined
  const lowConfidence = req.query.low_confidence === 'true'
  const needsRevision = req.query.needs_revision === 'true'
  const today = (req.query.date as string) ?? todayLocal()

  const results = searchTopics(db, {
    q,
    subjectId,
    status,
    priority,
    lowConfidence,
    needsRevision,
    today,
  })

  res.json({ results, count: results.length })
})

// ── Topic Resources ──────────────────────────────────────────────────────────

router.get('/topics/:id/resources', (req, res) => {
  const id = Number(req.params.id)
  const db = getDb()
  const resources = db.prepare('SELECT * FROM topic_resources WHERE topic_id = ?').all(id)
  res.json({ resources })
})

const ResourceSchema = z.object({
  title: z.string().min(1).max(150),
  url: z.string().url(),
})

router.post('/topics/:id/resources', (req, res) => {
  const id = Number(req.params.id)
  const parsed = ResourceSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.format() })

  const db = getDb()
  const info = db.prepare(`
    INSERT INTO topic_resources (topic_id, title, url)
    VALUES (?, ?, ?)
  `).run(id, parsed.data.title.trim(), parsed.data.url.trim())

  const created = db.prepare('SELECT * FROM topic_resources WHERE id = ?').get(info.lastInsertRowid)
  res.status(201).json(created)
})

router.delete('/resources/:id', (req, res) => {
  const id = Number(req.params.id)
  const db = getDb()
  db.prepare('DELETE FROM topic_resources WHERE id = ?').run(id)
  res.json({ ok: true, id })
})

// ── Syllabus Analytics ───────────────────────────────────────────────────────

router.get('/analytics', (req, res) => {
  const db = getDb()
  const today = (req.query.date as string) ?? todayLocal()

  // 1. Completion by subject
  const subjects = getAllSubjectsWithSyllabus(db, { today })
  const completionBySubject = subjects.map((s) => ({
    id: s.id,
    name: s.name,
    color: s.color,
    total: s.total_topics,
    done: s.done_topics,
    pct: s.progress_pct,
  }))

  // 2. Average confidence by subject
  const avgConfidence = db.prepare(`
    SELECT s.id, s.name, s.color, ROUND(AVG(t.confidence), 1) as avg_confidence
    FROM subjects s
    JOIN modules m ON s.id = m.subject_id
    JOIN topics t ON m.id = t.module_id
    WHERE s.archived_at IS NULL AND m.archived_at IS NULL AND t.archived_at IS NULL
    GROUP BY s.id
  `).all() as Array<{ id: number; name: string; color: string; avg_confidence: number | null }>

  // 3. Topics completed per week (last 8 weeks)
  const weeks: Array<{ week_label: string; start: string; end: string; count: number }> = []
  for (let i = 7; i >= 0; i--) {
    const end = offsetDate(today, -i * 7)
    const start = offsetDate(end, -6)
    const row = db.prepare(`
      SELECT COUNT(*) as c
      FROM topic_events
      WHERE type = 'done' AND date >= ? AND date <= ?
    `).get(start, end) as { c: number }

    weeks.push({
      week_label: `Wk ${8 - i}`,
      start,
      end,
      count: row?.c ?? 0,
    })
  }

  // 4. Revision completion rate: revisions completed vs total due
  const overdueQueueCount = (db.prepare(`
    SELECT COUNT(*) as c
    FROM topics t
    JOIN modules m ON t.module_id = m.id
    JOIN subjects s ON m.subject_id = s.id
    WHERE t.is_done = 1
      AND t.next_revision_date IS NOT NULL
      AND t.next_revision_date <= ?
      AND t.archived_at IS NULL
      AND m.archived_at IS NULL
      AND s.archived_at IS NULL
  `).get(today) as { c: number }).c

  const totalRevisedEvents = (db.prepare(`
    SELECT COUNT(*) as c FROM topic_events WHERE type = 'revised'
  `).get() as { c: number }).c

  const totalRevisionsAll = totalRevisedEvents + overdueQueueCount
  const revRate = totalRevisionsAll > 0
    ? Math.round((totalRevisedEvents / totalRevisionsAll) * 100)
    : 100

  res.json({
    completion_by_subject: completionBySubject,
    avg_confidence_by_subject: avgConfidence,
    topics_completed_per_week: weeks,
    revision_completion_rate: revRate,
  })
})

// ── Starter Syllabus Generator ───────────────────────────────────────────────

router.post('/starter', (_req, res) => {
  const db = getDb()
  const today = todayLocal()

  // 1. Ensure subject DSA exists or create it
  let subject = db.prepare("SELECT id, name FROM subjects WHERE name = 'DSA'").get() as { id: number; name: string } | undefined
  if (!subject) {
    const info = db.prepare("INSERT INTO subjects (name, color, sort_order) VALUES ('DSA', '#7C3AED', 0)").run()
    subject = { id: Number(info.lastInsertRowid), name: 'DSA' }
  }

  // 2. Define sample modules & topics
  const sampleModules = [
    {
      title: 'Module 1: Asymptotic Analysis & Recursion',
      target_date: offsetDate(today, 10),
      topics: [
        { title: 'Big-O, Big-Omega & Theta Notations', priority: 'high', confidence: 4, done: true },
        { title: 'Master Theorem for Divide & Conquer', priority: 'medium', confidence: 3, done: true },
        { title: 'Recursion Trees & Space Complexity', priority: 'medium', confidence: 3, done: false },
        { title: 'Amortized Analysis (Accounting & Potential)', priority: 'low', confidence: 2, done: false },
      ],
    },
    {
      title: 'Module 2: Linear Data Structures',
      target_date: offsetDate(today, 20),
      topics: [
        { title: 'Dynamic Array Doubling & Memory Locality', priority: 'medium', confidence: 4, done: true },
        { title: 'Singly & Doubly Linked List Operations', priority: 'low', confidence: 5, done: true },
        { title: 'Monotonic Stack & Next Greater Element', priority: 'high', confidence: 3, done: true },
        { title: 'Circular Queue Implementation with Arrays', priority: 'medium', confidence: 4, done: false },
      ],
    },
    {
      title: 'Module 3: Binary Search Trees & Balanced Trees',
      target_date: offsetDate(today, 30),
      topics: [
        { title: 'Binary Tree Traversals (In/Pre/Post/Level)', priority: 'medium', confidence: 4, done: false },
        { title: 'BST Search, Insertion, and Deletion', priority: 'high', confidence: 3, done: false },
        { title: 'AVL Tree Rotations (LL, RR, LR, RL)', priority: 'high', confidence: 2, done: false },
        { title: 'Red-Black Tree Balance Invariants', priority: 'low', confidence: 1, done: false },
      ],
    },
    {
      title: 'Module 4: Graph Algorithms & Shortest Paths',
      target_date: offsetDate(today, 45),
      topics: [
        { title: 'Graph Representations (Matrix vs Adj List)', priority: 'low', confidence: 4, done: false },
        { title: 'Breadth-First Search (BFS) & Shortest Path', priority: 'high', confidence: 3, done: false },
        { title: 'Depth-First Search (DFS) & Cycle Detection', priority: 'high', confidence: 3, done: false },
        { title: "Dijkstra's Algorithm with Min-Heap", priority: 'high', confidence: 2, done: false },
      ],
    },
  ]

  db.transaction(() => {
    let modOrder = 0
    for (const m of sampleModules) {
      const modInfo = db.prepare(`
        INSERT INTO modules (subject_id, title, target_date, sort_order)
        VALUES (?, ?, ?, ?)
      `).run(subject.id, m.title, m.target_date, modOrder++)

      const moduleId = Number(modInfo.lastInsertRowid)
      let topOrder = 0

      for (const t of m.topics) {
        const topInfo = db.prepare(`
          INSERT INTO topics (module_id, title, priority, confidence, is_done, done_at, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          moduleId,
          t.title,
          t.priority,
          t.confidence,
          t.done ? 1 : 0,
          t.done ? offsetDate(today, -1) : null,
          topOrder++
        )

        if (t.done) {
          const topicId = Number(topInfo.lastInsertRowid)
          // Schedule revision for today
          db.prepare(`
            UPDATE topics
            SET revision_step = 1, next_revision_date = ?
            WHERE id = ?
          `).run(today, topicId)

          db.prepare(`
            INSERT INTO topic_events (topic_id, type, date, confidence_at_time, topic_title, module_title, subject_name)
            VALUES (?, 'done', ?, ?, ?, ?, ?)
          `).run(topicId, offsetDate(today, -1), t.confidence, t.title, m.title, subject.name)
        }
      }
    }
  })()

  res.status(201).json({ ok: true, subject_id: subject.id, name: subject.name })
})

export default router
