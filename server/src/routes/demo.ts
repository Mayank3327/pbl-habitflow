import { Router } from 'express'
import { getDb } from '../db/database.js'
import { seedDatabase } from '../db/seed.js'

const router = Router()

/**
 * POST /api/demo/reset
 * Resets database and re-seeds deterministic 90-day demo dataset.
 */
router.post('/reset', (_req, res) => {
  const db = getDb()
  seedDatabase(db)
  res.json({ ok: true, message: 'Demo data reset successfully' })
})

export default router
