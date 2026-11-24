/**
 * Routines, Activities and Subjects API & Versioning Tests
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Database from 'better-sqlite3'
import { seedDatabase, offsetDate } from '../db/seed.js'
import { getDaySummaries } from '../db/queries.js'

describe('Versioning & Historical Accuracy on Edits', () => {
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

    seedDatabase(db, { today, seed: 12345 })
  })

  afterEach(() => {
    db.close()
  })

  it('Editing activity name/target today creates a new version starting today and closes the previous one', () => {
    // Pick an existing activity that has history
    const act = db.prepare('SELECT id FROM activities LIMIT 1').get() as { id: number }
    const oldVersion = db.prepare('SELECT * FROM activity_versions WHERE activity_id = ? AND valid_to IS NULL').get(act.id) as Record<string, unknown>

    expect(oldVersion.valid_to).toBeNull()

    // Simulate versioned edit:
    // 1. Close current version with valid_to = today
    db.prepare('UPDATE activity_versions SET valid_to = ? WHERE id = ?').run(today, oldVersion.id)
    // 2. Insert new version
    const newVerRes = db.prepare(`
      INSERT INTO activity_versions (
        activity_id, routine_id, subject_id, name, description,
        target_type, target_value, target_unit, weekdays,
        valid_from, valid_to, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
    `).run(
      act.id,
      oldVersion.routine_id,
      oldVersion.subject_id,
      'Updated Activity Name for Today',
      'New description',
      'count',
      5,
      'items',
      127,
      today,
      1
    )

    const updatedOld = db.prepare('SELECT * FROM activity_versions WHERE id = ?').get(oldVersion.id) as Record<string, unknown>
    const newVersion = db.prepare('SELECT * FROM activity_versions WHERE id = ?').get(newVerRes.lastInsertRowid) as Record<string, unknown>

    expect(updatedOld.valid_to).toBe(today)
    expect(newVersion.valid_from).toBe(today)
    expect(newVersion.valid_to).toBeNull()
    expect(newVersion.name).toBe('Updated Activity Name for Today')

    // Historical records 10 days ago still resolve under oldVersion
    const pastDay = offsetDate(today, -10)
    const summariesPast = getDaySummaries(pastDay, pastDay, db, today)
    const itemPast = summariesPast[0]?.items.find(i => i.activity_id === act.id)
    if (itemPast) {
      expect(itemPast.version_id).toBe(oldVersion.id)
      expect(itemPast.name).toBe(oldVersion.name)
    }

    // Today's summary resolves under newVersion
    const summariesToday = getDaySummaries(today, today, db, today)
    const itemToday = summariesToday[0]?.items.find(i => i.activity_id === act.id)
    expect(itemToday).toBeDefined()
    expect(itemToday?.version_id).toBe(newVerRes.lastInsertRowid)
    expect(itemToday?.name).toBe('Updated Activity Name for Today')
  })

  it('Soft deleting (archiving) an activity preserves past logs in summaries', () => {
    const log = db.prepare('SELECT * FROM logs LIMIT 1').get() as { activity_id: number; date: string; activity_name: string }

    // Archive this activity today
    db.prepare('UPDATE activities SET archived_at = ? WHERE id = ?').run(today, log.activity_id)

    // Check past date when it was active
    const pastSummaries = getDaySummaries(log.date, log.date, db, today)
    const pastItem = pastSummaries[0]?.items.find(i => i.activity_id === log.activity_id)

    expect(pastItem).toBeDefined()
    expect(pastItem?.status).toBeDefined()

    // Check future date: it should not be scheduled
    const futureDay = offsetDate(today, 2)
    const futureSummaries = getDaySummaries(futureDay, futureDay, db, today)
    const futureItem = futureSummaries[0]?.items.find(i => i.activity_id === log.activity_id)

    expect(futureItem).toBeUndefined()
  })
})
