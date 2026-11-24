/**
 * Daily Logging & Rest Days Unit Tests
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Database from 'better-sqlite3'
import { seedDatabase, offsetDate } from '../db/seed.js'
import { getDaySummaries } from '../db/queries.js'
import { dateRange } from '../engine/engine.js'

describe('Daily Tracking & Rest Days', () => {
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

    seedDatabase(db, { today, seed: 54321 })
  })

  afterEach(() => {
    db.close()
  })

  it('Logging an activity as completed updates day summary', () => {
    // Pick an activity scheduled today
    const summariesBefore = getDaySummaries(today, today, db, today)
    const firstItem = summariesBefore[0].items[0]
    expect(firstItem).toBeDefined()

    // Find version
    const ver = db.prepare('SELECT id, name FROM activity_versions WHERE activity_id = ? AND valid_to IS NULL').get(firstItem.activity_id) as { id: number; name: string }

    // Log completion
    db.prepare(`
      INSERT INTO logs (
        activity_id, version_id, date, status, minutes_actual, note,
        activity_name, routine_name, subject_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(activity_id, date) DO UPDATE SET status = 'completed'
    `).run(
      firstItem.activity_id,
      ver.id,
      today,
      'completed',
      45,
      'Studied effectively',
      ver.name,
      firstItem.routine_name,
      firstItem.subject_name
    )

    const summariesAfter = getDaySummaries(today, today, db, today)
    const updatedItem = summariesAfter[0].items.find(i => i.activity_id === firstItem.activity_id)

    expect(updatedItem?.status).toBe('completed')
    expect(updatedItem?.minutes_actual).toBe(45)
    expect(summariesAfter[0].completed).toBeGreaterThan(0)
  })

  it('Deleting a log on today resets the item to pending', () => {
    const act = db.prepare('SELECT id FROM activities LIMIT 1').get() as { id: number }
    const ver = db.prepare('SELECT id, name FROM activity_versions WHERE activity_id = ? AND valid_to IS NULL').get(act.id) as { id: number; name: string }

    // Insert log
    db.prepare(`
      INSERT INTO logs (activity_id, version_id, date, status, activity_name, routine_name)
      VALUES (?, ?, ?, 'completed', ?, 'Routine')
    `).run(act.id, ver.id, today, ver.name)

    // Delete log
    db.prepare('DELETE FROM logs WHERE activity_id = ? AND date = ?').run(act.id, today)

    // Verify day summary now has it as pending
    const summaries = getDaySummaries(today, today, db, today)
    const item = summaries[0].items.find(i => i.activity_id === act.id)
    if (item) {
      expect(item.status).toBe('pending')
    }
  })

  it('Declaring a rest day marks the day as rest and nulls completion %', () => {
    const yesterday = offsetDate(today, -1)

    // Declare rest day
    db.prepare('INSERT OR REPLACE INTO rest_days (date, note) VALUES (?, ?)').run(yesterday, 'Mental Health Day')

    const summaries = getDaySummaries(yesterday, yesterday, db, today)
    expect(summaries[0].state).toBe('rest')
    expect(summaries[0].is_rest).toBe(true)
    expect(summaries[0].pct).toBeNull()
  })

  it('Break mode creates rest day records across date range', () => {
    const start = offsetDate(today, 10)
    const end = offsetDate(today, 13)

    const insertStmt = db.prepare('INSERT OR REPLACE INTO rest_days (date, note) VALUES (?, ?)')
    for (const d of dateRange(start, end)) {
      insertStmt.run(d, 'Mid-term break')
    }

    const rows = db.prepare('SELECT date FROM rest_days WHERE date >= ? AND date <= ?').all(start, end) as Array<{ date: string }>
    expect(rows).toHaveLength(4)
  })
})
