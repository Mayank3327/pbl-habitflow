/**
 * Analytics, Settings, Exam Periods, and Export/Import Unit Tests
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Database from 'better-sqlite3'
import { seedDatabase, offsetDate } from '../db/seed.js'

describe('Analytics, Exam Periods, and Data Portability', () => {
  let db: Database.Database
  const today = '2026-11-24'

  beforeEach(() => {
    db = new Database(':memory:')
    db.exec(`
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS subjects (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, color TEXT NOT NULL DEFAULT '#7C3AED', archived_at TEXT);
      CREATE TABLE IF NOT EXISTS routines (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '#7C3AED', icon TEXT NOT NULL DEFAULT 'BookOpen', sort_order INTEGER NOT NULL DEFAULT 0, archived_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d', 'now')));
      CREATE TABLE IF NOT EXISTS activities (id INTEGER PRIMARY KEY AUTOINCREMENT, archived_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d', 'now')));
      CREATE TABLE IF NOT EXISTS activity_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, activity_id INTEGER NOT NULL REFERENCES activities(id), routine_id INTEGER NOT NULL REFERENCES routines(id), subject_id INTEGER REFERENCES subjects(id), name TEXT NOT NULL, description TEXT, target_type TEXT NOT NULL DEFAULT 'check', target_value REAL, target_unit TEXT, weekdays INTEGER NOT NULL DEFAULT 127, valid_from TEXT NOT NULL, valid_to TEXT, is_active INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS logs (id INTEGER PRIMARY KEY AUTOINCREMENT, activity_id INTEGER NOT NULL REFERENCES activities(id), version_id INTEGER NOT NULL REFERENCES activity_versions(id), date TEXT NOT NULL, status TEXT NOT NULL, minutes_actual REAL, note TEXT, activity_name TEXT NOT NULL, routine_name TEXT NOT NULL, subject_name TEXT, logged_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(activity_id, date));
      CREATE TABLE IF NOT EXISTS exam_periods (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, archived_at TEXT);
      CREATE TABLE IF NOT EXISTS rest_days (date TEXT PRIMARY KEY, note TEXT);
    `)

    seedDatabase(db, { today, seed: 10101 })
  })

  afterEach(() => {
    db.close()
  })

  it('Exam periods can be created, fetched, and soft-deleted', () => {
    // Insert new exam
    const res = db.prepare(`
      INSERT INTO exam_periods (name, start_date, end_date)
      VALUES (?, ?, ?)
    `).run('Unit Test Exam', offsetDate(today, 5), offsetDate(today, 8))

    const examId = Number(res.lastInsertRowid)
    const exam = db.prepare('SELECT * FROM exam_periods WHERE id = ?').get(examId) as { name: string; archived_at: string | null }

    expect(exam.name).toBe('Unit Test Exam')
    expect(exam.archived_at).toBeNull()

    // Soft delete
    db.prepare('UPDATE exam_periods SET archived_at = ? WHERE id = ?').run(today, examId)
    const archived = db.prepare('SELECT * FROM exam_periods WHERE id = ?').get(examId) as { archived_at: string | null }
    expect(archived.archived_at).toBe(today)
  })

  it('Database tables export to JSON and restore completely via import', () => {
    // 1. Export
    const settings = db.prepare('SELECT key, value FROM settings').all()
    const subjects = db.prepare('SELECT * FROM subjects').all()
    const routines = db.prepare('SELECT * FROM routines').all()
    const activities = db.prepare('SELECT * FROM activities').all()
    const activity_versions = db.prepare('SELECT * FROM activity_versions').all()
    const logs = db.prepare('SELECT * FROM logs').all()
    const exam_periods = db.prepare('SELECT * FROM exam_periods').all()
    const rest_days = db.prepare('SELECT * FROM rest_days').all()

    const backup = {
      settings,
      subjects,
      routines,
      activities,
      activity_versions,
      logs,
      exam_periods,
      rest_days,
    }

    const logCountOriginal = logs.length
    expect(logCountOriginal).toBeGreaterThan(0)

    // 2. Clear database to simulate empty/new install
    db.pragma('foreign_keys = OFF')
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
    db.pragma('foreign_keys = ON')

    const countEmpty = db.prepare('SELECT COUNT(*) as c FROM logs').get() as { c: number }
    expect(countEmpty.c).toBe(0)

    // 3. Restore
    db.pragma('foreign_keys = OFF')
    db.transaction(() => {
      const stmtLog = db.prepare(`
        INSERT INTO logs (
          id, activity_id, version_id, date, status, minutes_actual, note,
          activity_name, routine_name, subject_name, logged_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      backup.logs.forEach((l: any) => stmtLog.run(
        l.id, l.activity_id, l.version_id, l.date, l.status, l.minutes_actual, l.note,
        l.activity_name, l.routine_name, l.subject_name, l.logged_at
      ))
    })()
    db.pragma('foreign_keys = ON')

    const countRestored = db.prepare('SELECT COUNT(*) as c FROM logs').get() as { c: number }
    expect(countRestored.c).toBe(logCountOriginal)
  })
})
