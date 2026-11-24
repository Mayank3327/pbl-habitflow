import { Router } from 'express'
import { getDb } from '../db/database.js'

const router = Router()

router.get('/', (_req, res) => {
  const db = getDb()
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
  const s: Record<string, string> = {}
  rows.forEach(r => { s[r.key] = r.value })
  res.json({
    display_name:      s.display_name ?? 'Student',
    streak_threshold:  Number(s.streak_threshold ?? 60),
    week_start:        Number(s.week_start ?? 1),
    weekly_goal_hours: Number(s.weekly_goal_hours ?? 15),
    semester_start:    s.semester_start || null,
    semester_end:      s.semester_end || null,
  })
})

router.put('/', (req, res) => {
  const db = getDb()
  const body = req.body as Record<string, unknown>
  const upsert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
  db.transaction(() => {
    for (const [k, v] of Object.entries(body)) {
      upsert.run(k, String(v ?? ''))
    }
  })()
  res.json({ ok: true })
})

export default router
