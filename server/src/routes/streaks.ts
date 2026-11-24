import { Router } from 'express'
import { getDb } from '../db/database.js'
import { getStreakInfo } from '../db/queries.js'

const router = Router()

/** GET /api/streaks */
router.get('/', (_req, res) => {
  const db = getDb()
  const info = getStreakInfo(db)
  res.json(info)
})

export default router
