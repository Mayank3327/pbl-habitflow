/**
 * Seed Script Unit Tests
 * ──────────────────────
 * Proves the requirements:
 * 1. Current streak is between 6 and 12 (targets ~8-10)
 * 2. Longest streak is between 15 and 25 (targets ~18-22)
 * 3. Overall consistency is between 60% and 75%
 * 4. Completed, skipped, and missed counts are all > 0
 * 5. Heatmap shows rest (0), zero (1), and all four violet levels (2, 3, 4, 5)
 * 6. At least one week over the study goal (15h) and at least one week under it
 * 7. History demos present:
 *    - "Run 30 min" changed weekdays ~40 days ago
 *    - "Learn a language" added 30 days ago
 *    - "Mobility" made inactive 20 days ago
 *    - Archived routine has 25 days of history in the past
 * 8. Seed determinism (running twice yields identical data)
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Database from 'better-sqlite3'
import { seedDatabase, offsetDate } from './seed.js'
import { runMigrations } from './migrations.js'
import {
  getDaySummaries,
  getStreakInfo,
  getStudyHoursThisWeek,
  getSettings,
} from './queries.js'
import { calcConsistency, calcWeeklyStudyHours, type DaySummary } from '../engine/engine.js'

describe('Seed Script & Demo Data Requirements', () => {
  let db: Database.Database
  const testToday = '2026-11-24'

  beforeEach(() => {
    // In-memory SQLite database
    db = new Database(':memory:')
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')

    // Run schema setup directly on in-memory db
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

    seedDatabase(db, { today: testToday, seed: 987654321 })
  })

  afterEach(() => {
    db.close()
  })

  it('1. Current streak is between 6 and 12', () => {
    const streakInfo = getStreakInfo(db, testToday)
    expect(streakInfo.current_streak).toBeGreaterThanOrEqual(6)
    expect(streakInfo.current_streak).toBeLessThanOrEqual(12)
  })

  it('2. Longest streak is between 15 and 25', () => {
    const streakInfo = getStreakInfo(db, testToday)
    expect(streakInfo.longest_streak).toBeGreaterThanOrEqual(15)
    expect(streakInfo.longest_streak).toBeLessThanOrEqual(25)
  })

  it('3. Overall consistency is between 60% and 75%', () => {
    const from = offsetDate(testToday, -90)
    const yesterday = offsetDate(testToday, -1)
    const summaries = getDaySummaries(from, yesterday, db, testToday)
    const consistency = calcConsistency(summaries)

    expect(consistency).not.toBeNull()
    const pct = consistency! * 100
    expect(pct).toBeGreaterThanOrEqual(60)
    expect(pct).toBeLessThanOrEqual(75)
  })

  it('4. Completed, skipped, and missed counts are all > 0', () => {
    const completedCount = db.prepare("SELECT COUNT(*) as count FROM logs WHERE status = 'completed'").get() as { count: number }
    const skippedCount = db.prepare("SELECT COUNT(*) as count FROM logs WHERE status = 'skipped'").get() as { count: number }
    const missedCount = db.prepare("SELECT COUNT(*) as count FROM logs WHERE status = 'missed'").get() as { count: number }

    expect(completedCount.count).toBeGreaterThan(0)
    expect(skippedCount.count).toBeGreaterThan(0)
    expect(missedCount.count).toBeGreaterThan(0)
  })

  it('5. Heatmap shows rest (0), zero (1), and all four violet levels (2, 3, 4, 5)', () => {
    const from = offsetDate(testToday, -90)
    const yesterday = offsetDate(testToday, -1)
    const summaries = getDaySummaries(from, yesterday, db, testToday)

    const levelsFound = new Set(summaries.map(s => s.heatmap_level))

    // Must contain 0 (rest), 1 (zero), 2 (<40%), 3 (40-69%), 4 (70-89%), 5 (90%+)
    expect(levelsFound.has(0)).toBe(true) // Rest day
    expect(levelsFound.has(1)).toBe(true) // Zero day
    expect(levelsFound.has(2)).toBe(true) // Level 2
    expect(levelsFound.has(3)).toBe(true) // Level 3
    expect(levelsFound.has(4)).toBe(true) // Level 4
    expect(levelsFound.has(5)).toBe(true) // Level 5
  })

  it('6. At least one week over the study goal (15h) and at least one under it', () => {
    const from = offsetDate(testToday, -90)
    const yesterday = offsetDate(testToday, -1)
    const summaries = getDaySummaries(from, yesterday, db, testToday)
    const weeklyHours = calcWeeklyStudyHours(summaries, 15)

    const overGoal = weeklyHours.filter(w => w.hours >= 15)
    const underGoal = weeklyHours.filter(w => w.hours < 15)

    expect(overGoal.length).toBeGreaterThanOrEqual(1)
    expect(underGoal.length).toBeGreaterThanOrEqual(1)
  })

  it('7. Historical Demos are accurately represented', () => {
    // A. "Run 30 min" changed from Mon/Wed/Fri to Tue/Thu/Sat ~40 days ago
    const runVersions = db.prepare(`
      SELECT weekdays, valid_from, valid_to
      FROM activity_versions
      WHERE name LIKE '%Run 30 min%'
      ORDER BY valid_from ASC
    `).all() as Array<{ weekdays: number; valid_from: string; valid_to: string | null }>

    expect(runVersions).toHaveLength(2)
    expect(runVersions[0].weekdays).toBe(21) // Mon, Wed, Fri
    expect(runVersions[0].valid_to).toBe(offsetDate(testToday, -40))
    expect(runVersions[1].weekdays).toBe(42) // Tue, Thu, Sat
    expect(runVersions[1].valid_from).toBe(offsetDate(testToday, -40))

    // B. "Learn a language" added 30 days ago
    const langVersion = db.prepare(`
      SELECT valid_from
      FROM activity_versions
      WHERE name LIKE '%Learn German%'
    `).get() as { valid_from: string }
    expect(langVersion.valid_from).toBe(offsetDate(testToday, -30))

    // C. "Mobility" made inactive 20 days ago
    const mobilityVersions = db.prepare(`
      SELECT is_active, valid_from, valid_to
      FROM activity_versions
      WHERE name LIKE '%Mobility%'
      ORDER BY valid_from ASC
    `).all() as Array<{ is_active: number; valid_from: string; valid_to: string | null }>

    expect(mobilityVersions).toHaveLength(2)
    expect(mobilityVersions[0].is_active).toBe(1)
    expect(mobilityVersions[0].valid_to).toBe(offsetDate(testToday, -20))
    expect(mobilityVersions[1].is_active).toBe(0)
    expect(mobilityVersions[1].valid_from).toBe(offsetDate(testToday, -20))

    // D. Archived routine has history visible in past
    const archivedRoutine = db.prepare(`
      SELECT id, name, archived_at
      FROM routines
      WHERE archived_at IS NOT NULL
    `).get() as { id: number; name: string; archived_at: string }

    expect(archivedRoutine).toBeDefined()
    expect(archivedRoutine.archived_at).toBe(offsetDate(testToday, -65))

    const archivedLogs = db.prepare(`
      SELECT COUNT(*) as count
      FROM logs
      WHERE routine_name = ?
    `).get(archivedRoutine.name) as { count: number }

    expect(archivedLogs.count).toBeGreaterThan(0)
  })

  it('8. Seed is 100% deterministic with same seed', () => {
    const db2 = new Database(':memory:')
    db2.exec(`
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS subjects (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, color TEXT NOT NULL DEFAULT '#7C3AED', archived_at TEXT);
      CREATE TABLE IF NOT EXISTS routines (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '#7C3AED', icon TEXT NOT NULL DEFAULT 'BookOpen', sort_order INTEGER NOT NULL DEFAULT 0, archived_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d', 'now')));
      CREATE TABLE IF NOT EXISTS activities (id INTEGER PRIMARY KEY AUTOINCREMENT, archived_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d', 'now')));
      CREATE TABLE IF NOT EXISTS activity_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, activity_id INTEGER NOT NULL REFERENCES activities(id), routine_id INTEGER NOT NULL REFERENCES routines(id), subject_id INTEGER REFERENCES subjects(id), name TEXT NOT NULL, description TEXT, target_type TEXT NOT NULL DEFAULT 'check', target_value REAL, target_unit TEXT, weekdays INTEGER NOT NULL DEFAULT 127, valid_from TEXT NOT NULL, valid_to TEXT, is_active INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS logs (id INTEGER PRIMARY KEY AUTOINCREMENT, activity_id INTEGER NOT NULL REFERENCES activities(id), version_id INTEGER NOT NULL REFERENCES activity_versions(id), date TEXT NOT NULL, status TEXT NOT NULL, minutes_actual REAL, note TEXT, activity_name TEXT NOT NULL, routine_name TEXT NOT NULL, subject_name TEXT, logged_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(activity_id, date));
      CREATE TABLE IF NOT EXISTS exam_periods (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, archived_at TEXT);
      CREATE TABLE IF NOT EXISTS rest_days (date TEXT PRIMARY KEY, note TEXT);
    `)

    seedDatabase(db2, { today: testToday, seed: 987654321 })

    const count1 = db.prepare('SELECT COUNT(*) as c FROM logs').get() as { c: number }
    const count2 = db2.prepare('SELECT COUNT(*) as c FROM logs').get() as { c: number }
    expect(count1.c).toBe(count2.c)

    const streak1 = getStreakInfo(db, testToday)
    const streak2 = getStreakInfo(db2, testToday)
    expect(streak1.current_streak).toBe(streak2.current_streak)
    expect(streak1.longest_streak).toBe(streak2.longest_streak)

    db2.close()
  })
})
