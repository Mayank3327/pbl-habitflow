import { Router } from 'express'
import { getDb } from '../db/database.js'

const router = Router()

/**
 * GET /api/export
 * Dumps complete SQLite database as JSON for backup and portability.
 */
router.get('/', (_req, res) => {
  const db = getDb()

  const settings = db.prepare('SELECT key, value FROM settings').all()
  const subjects = db.prepare('SELECT * FROM subjects').all()
  const routines = db.prepare('SELECT * FROM routines').all()
  const activities = db.prepare('SELECT * FROM activities').all()
  const activity_versions = db.prepare('SELECT * FROM activity_versions').all()
  const logs = db.prepare('SELECT * FROM logs').all()
  const exam_periods = db.prepare('SELECT * FROM exam_periods').all()
  const rest_days = db.prepare('SELECT * FROM rest_days').all()

  const backup = {
    app: 'HabitFlow',
    version: 1,
    exported_at: new Date().toISOString(),
    data: {
      settings,
      subjects,
      routines,
      activities,
      activity_versions,
      logs,
      exam_periods,
      rest_days,
    },
  }

  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Content-Disposition', `attachment; filename="habitflow_backup_${Date.now()}.json"`)
  res.json(backup)
})

/**
 * POST /api/export/import
 * Restores data from JSON backup in an atomic transaction.
 */
router.post('/import', (req, res) => {
  const body = req.body

  if (!body || typeof body !== 'object' || !body.data) {
    return res.status(400).json({ error: 'Invalid backup format' })
  }

  const { settings, subjects, routines, activities, activity_versions, logs, exam_periods, rest_days } = body.data

  const db = getDb()

  try {
    db.pragma('foreign_keys = OFF')

    db.transaction(() => {
      // Clear tables
      db.exec(`
        DELETE FROM logs;
        DELETE FROM activity_versions;
        DELETE FROM activities;
        DELETE FROM routines;
        DELETE FROM subjects;
        DELETE FROM exam_periods;
        DELETE FROM rest_days;
        DELETE FROM settings;
      `)

      // Restore settings
      if (Array.isArray(settings)) {
        const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
        settings.forEach((s: { key: string; value: string }) => stmt.run(s.key, String(s.value)))
      }

      // Restore subjects
      if (Array.isArray(subjects)) {
        const stmt = db.prepare('INSERT INTO subjects (id, name, color, archived_at) VALUES (?, ?, ?, ?)')
        subjects.forEach((s: { id: number; name: string; color: string; archived_at: string | null }) =>
          stmt.run(s.id, s.name, s.color, s.archived_at)
        )
      }

      // Restore routines
      if (Array.isArray(routines)) {
        const stmt = db.prepare('INSERT INTO routines (id, name, color, icon, sort_order, archived_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        routines.forEach((r: { id: number; name: string; color: string; icon: string; sort_order: number; archived_at: string | null; created_at: string }) =>
          stmt.run(r.id, r.name, r.color, r.icon, r.sort_order, r.archived_at, r.created_at)
        )
      }

      // Restore activities
      if (Array.isArray(activities)) {
        const stmt = db.prepare('INSERT INTO activities (id, archived_at, created_at) VALUES (?, ?, ?)')
        activities.forEach((a: { id: number; archived_at: string | null; created_at: string }) =>
          stmt.run(a.id, a.archived_at, a.created_at)
        )
      }

      // Restore activity_versions
      if (Array.isArray(activity_versions)) {
        const stmt = db.prepare(`
          INSERT INTO activity_versions (
            id, activity_id, routine_id, subject_id, name, description,
            target_type, target_value, target_unit, weekdays,
            start_time, end_time,
            valid_from, valid_to, is_active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        activity_versions.forEach((av: {
          id: number; activity_id: number; routine_id: number; subject_id: number | null;
          name: string; description: string | null; target_type: string; target_value: number | null;
          target_unit: string | null; weekdays: number;
          start_time?: string | null; end_time?: string | null;
          valid_from: string; valid_to: string | null; is_active: number
        }) => stmt.run(
          av.id, av.activity_id, av.routine_id, av.subject_id, av.name, av.description,
          av.target_type, av.target_value, av.target_unit, av.weekdays,
          av.start_time ?? null, av.end_time ?? null,
          av.valid_from, av.valid_to, av.is_active
        ))
      }

      // Restore logs
      if (Array.isArray(logs)) {
        const stmt = db.prepare(`
          INSERT INTO logs (
            id, activity_id, version_id, date, status, minutes_actual, note,
            activity_name, routine_name, subject_name, logged_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        logs.forEach((l: {
          id: number; activity_id: number; version_id: number; date: string; status: string;
          minutes_actual: number | null; note: string | null; activity_name: string;
          routine_name: string; subject_name: string | null; logged_at: string
        }) => stmt.run(
          l.id, l.activity_id, l.version_id, l.date, l.status, l.minutes_actual, l.note,
          l.activity_name, l.routine_name, l.subject_name, l.logged_at
        ))
      }

      // Restore exam_periods
      if (Array.isArray(exam_periods)) {
        const stmt = db.prepare('INSERT INTO exam_periods (id, name, start_date, end_date, archived_at) VALUES (?, ?, ?, ?, ?)')
        exam_periods.forEach((ep: { id: number; name: string; start_date: string; end_date: string; archived_at: string | null }) =>
          stmt.run(ep.id, ep.name, ep.start_date, ep.end_date, ep.archived_at)
        )
      }

      // Restore rest_days
      if (Array.isArray(rest_days)) {
        const stmt = db.prepare('INSERT INTO rest_days (date, note) VALUES (?, ?)')
        rest_days.forEach((rd: { date: string; note: string | null }) => stmt.run(rd.date, rd.note))
      }
    })()

    db.pragma('foreign_keys = ON')

    res.json({ ok: true, message: 'Data imported and restored successfully' })
  } catch (err: unknown) {
    db.pragma('foreign_keys = ON')
    res.status(500).json({ error: (err as Error).message || 'Failed to import data' })
  }
})

export default router
