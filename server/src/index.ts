import express from 'express'
import cors from 'cors'
import compression from 'compression'
import path from 'path'
import { fileURLToPath } from 'url'
import fs from 'fs'
import { runMigrations } from './db/migrations.js'
import { seedDatabase } from './db/seed.js'
import { getDb } from './db/database.js'

// Route imports (added phase by phase)
import routinesRouter    from './routes/routines.js'
import activitiesRouter  from './routes/activities.js'
import subjectsRouter    from './routes/subjects.js'
import logsRouter        from './routes/logs.js'
import dashboardRouter   from './routes/dashboard.js'
import heatmapRouter     from './routes/heatmap.js'
import streaksRouter     from './routes/streaks.js'
import analyticsRouter   from './routes/analytics.js'
import settingsRouter    from './routes/settings.js'
import examPeriodsRouter from './routes/examPeriods.js'
import restDaysRouter    from './routes/restDays.js'
import exportRouter      from './routes/export.js'
import starterRouter     from './routes/starter.js'
import demoRouter        from './routes/demo.js'
import syllabusRouter    from './routes/syllabus.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Run DB migrations before starting
runMigrations()

// Auto-seed with 90-day demo dataset if database has no routines yet
const db = getDb()
const routineCount = db.prepare('SELECT count(*) as c FROM routines').get() as { c: number }
if (routineCount.c === 0) {
  console.log('Fresh database detected. Auto-seeding 90-day student demo dataset...')
  seedDatabase(db)
}

const app = express()
const PORT = Number(process.env.PORT ?? 3001)

app.use(compression())
app.use(cors({ origin: 'http://localhost:5173' }))
app.use(express.json({ limit: '10mb' }))

// ── API routes ───────────────────────────────────
app.use('/api/routines',     routinesRouter)
app.use('/api/activities',   activitiesRouter)
app.use('/api/subjects',     subjectsRouter)
app.use('/api/logs',         logsRouter)
app.use('/api/dashboard',    dashboardRouter)
app.use('/api/heatmap',      heatmapRouter)
app.use('/api/streaks',      streaksRouter)
app.use('/api/analytics',    analyticsRouter)
app.use('/api/settings',     settingsRouter)
app.use('/api/exam-periods', examPeriodsRouter)
app.use('/api/rest-days',    restDaysRouter)
app.use('/api/export',       exportRouter)
app.use('/api/starter',      starterRouter)
app.use('/api/demo',         demoRouter)
app.use('/api/syllabus',     syllabusRouter)

// ── Health check ─────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ ok: true, ts: new Date().toISOString() }))

// ── Serve built client in production ─────────────
const publicDir = path.join(__dirname, '..', 'public')
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir))
  app.get('*', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'))
  })
}

app.listen(PORT, () => {
  console.log(`HabitFlow server running on http://localhost:${PORT}`)
})

export default app
