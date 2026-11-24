import { Router } from 'express'
import { getDb } from '../db/database.js'
import { todayLocal } from '../engine/engine.js'

const router = Router()

/**
 * POST /api/starter
 * Creates a starter pack of student routines, subjects, and activities starting from today.
 */
router.post('/', (_req, res) => {
  const db = getDb()
  const today = todayLocal()

  // Check if routines already exist
  const existingCount = db.prepare('SELECT COUNT(*) as count FROM routines WHERE archived_at IS NULL').get() as { count: number }
  if (existingCount.count > 0) {
    return res.status(400).json({ error: 'Routines already exist. Use settings reset if you want demo data.' })
  }

  db.transaction(() => {
    // 1. Subjects
    const subjects = [
      { name: 'DSA', color: '#7C3AED' },
      { name: 'Maths', color: '#3B82F6' },
      { name: 'Physics', color: '#10B981' },
      { name: 'Database Systems', color: '#F59E0B' },
      { name: 'English', color: '#EC4899' },
    ]
    const insertSub = db.prepare('INSERT OR IGNORE INTO subjects (name, color) VALUES (?, ?)')
    const getSubId = db.prepare('SELECT id FROM subjects WHERE name = ?')
    const subMap: Record<string, number> = {}

    for (const s of subjects) {
      insertSub.run(s.name, s.color)
      const row = getSubId.get(s.name) as { id: number }
      subMap[s.name] = row.id
    }

    // 2. Routines
    const routines = [
      { name: 'Morning Routine', color: '#F59E0B', icon: 'Sun', sort_order: 1 },
      { name: 'Classes & Self-study', color: '#3B82F6', icon: 'GraduationCap', sort_order: 2 },
      { name: 'Assignments & Revision', color: '#7C3AED', icon: 'BookOpen', sort_order: 3 },
      { name: 'Fitness & Health', color: '#10B981', icon: 'Activity', sort_order: 4 },
      { name: 'Night Routine', color: '#6366F1', icon: 'Moon', sort_order: 5 },
    ]

    const insertRoutine = db.prepare('INSERT INTO routines (name, color, icon, sort_order, created_at) VALUES (?, ?, ?, ?, ?)')
    const insertActivity = db.prepare('INSERT INTO activities (created_at) VALUES (?)')
    const insertVersion = db.prepare(`
      INSERT INTO activity_versions (
        activity_id, routine_id, subject_id, name, description,
        target_type, target_value, target_unit, weekdays, valid_from, valid_to, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `)

    for (const r of routines) {
      const rRes = insertRoutine.run(r.name, r.color, r.icon, r.sort_order, today)
      const rId = Number(rRes.lastInsertRowid)

      if (r.name === 'Morning Routine') {
        const a1 = insertActivity.run(today)
        insertVersion.run(Number(a1.lastInsertRowid), rId, null, 'Wake up by 7:00 AM', null, 'check', null, null, 127, today, null)
        const a2 = insertActivity.run(today)
        insertVersion.run(Number(a2.lastInsertRowid), rId, null, 'Hydration & light breakfast', null, 'check', null, null, 127, today, null)
        const a3 = insertActivity.run(today)
        insertVersion.run(Number(a3.lastInsertRowid), rId, null, 'Review daily lecture schedule', null, 'check', null, null, 31, today, null)
      } else if (r.name === 'Classes & Self-study') {
        const a1 = insertActivity.run(today)
        insertVersion.run(Number(a1.lastInsertRowid), rId, subMap['DSA'], 'DSA Lecture & Practice', null, 'duration', 90, 'min', 21, today, null)
        const a2 = insertActivity.run(today)
        insertVersion.run(Number(a2.lastInsertRowid), rId, subMap['Maths'], 'Engineering Maths Problem Set', null, 'duration', 60, 'min', 21, today, null)
        const a3 = insertActivity.run(today)
        insertVersion.run(Number(a3.lastInsertRowid), rId, subMap['Database Systems'], 'Database Systems Notes', null, 'duration', 60, 'min', 10, today, null)
      } else if (r.name === 'Assignments & Revision') {
        const a1 = insertActivity.run(today)
        insertVersion.run(Number(a1.lastInsertRowid), rId, subMap['DSA'], 'LeetCode Problem Solving', null, 'count', 2, 'problems', 127, today, null)
        const a2 = insertActivity.run(today)
        insertVersion.run(Number(a2.lastInsertRowid), rId, null, 'Active Recall Anki Flashcards', null, 'count', 30, 'cards', 127, today, null)
      } else if (r.name === 'Fitness & Health') {
        const a1 = insertActivity.run(today)
        insertVersion.run(Number(a1.lastInsertRowid), rId, null, 'Gym / Workout Session', null, 'duration', 45, 'min', 21, today, null)
        const a2 = insertActivity.run(today)
        insertVersion.run(Number(a2.lastInsertRowid), rId, null, 'Drink 2.5L Water', null, 'count', 8, 'glasses', 127, today, null)
        const a3 = insertActivity.run(today)
        insertVersion.run(Number(a3.lastInsertRowid), rId, null, 'Run 30 min (Campus Track)', null, 'duration', 30, 'min', 42, today, null)
      } else if (r.name === 'Night Routine') {
        const a1 = insertActivity.run(today)
        insertVersion.run(Number(a1.lastInsertRowid), rId, null, 'Pack bag for tomorrow', null, 'check', null, null, 63, today, null)
        const a2 = insertActivity.run(today)
        insertVersion.run(Number(a2.lastInsertRowid), rId, null, 'Read 20 min before sleep', null, 'duration', 20, 'min', 127, today, null)
        const a3 = insertActivity.run(today)
        insertVersion.run(Number(a3.lastInsertRowid), rId, null, 'Sleep 7.5+ hours', null, 'duration', 450, 'min', 127, today, null)
      }
    }
  })()

  res.json({ ok: true, message: 'Student starter pack created successfully' })
})

export default router
