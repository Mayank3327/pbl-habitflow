import type Database from 'better-sqlite3'
import { getDb } from './database.js'

const MIGRATIONS: { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE IF NOT EXISTS settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      INSERT OR IGNORE INTO settings (key, value) VALUES
        ('display_name',      'Student'),
        ('streak_threshold',  '60'),
        ('week_start',        '1'),
        ('weekly_goal_hours', '15'),
        ('semester_start',    ''),
        ('semester_end',      '');

      CREATE TABLE IF NOT EXISTS subjects (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        name        TEXT NOT NULL UNIQUE,
        color       TEXT NOT NULL DEFAULT '#7C3AED',
        archived_at TEXT
      );

      CREATE TABLE IF NOT EXISTS routines (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        name        TEXT NOT NULL,
        color       TEXT NOT NULL DEFAULT '#7C3AED',
        icon        TEXT NOT NULL DEFAULT 'BookOpen',
        sort_order  INTEGER NOT NULL DEFAULT 0,
        archived_at TEXT,
        created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d', 'now'))
      );

      CREATE TABLE IF NOT EXISTS activities (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        archived_at TEXT,
        created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d', 'now'))
      );

      CREATE TABLE IF NOT EXISTS activity_versions (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        activity_id  INTEGER NOT NULL REFERENCES activities(id),
        routine_id   INTEGER NOT NULL REFERENCES routines(id),
        subject_id   INTEGER REFERENCES subjects(id),
        name         TEXT NOT NULL,
        description  TEXT,
        target_type  TEXT NOT NULL DEFAULT 'check',  -- check | count | duration
        target_value REAL,
        target_unit  TEXT,
        weekdays     INTEGER NOT NULL DEFAULT 127,   -- bitmask: bit0=Mon,...,bit6=Sun
        valid_from   TEXT NOT NULL,
        valid_to     TEXT,                           -- NULL = current version
        is_active    INTEGER NOT NULL DEFAULT 1
      );

      CREATE INDEX IF NOT EXISTS idx_av_activity ON activity_versions(activity_id);
      CREATE INDEX IF NOT EXISTS idx_av_routine  ON activity_versions(routine_id);
      CREATE INDEX IF NOT EXISTS idx_av_valid    ON activity_versions(valid_from, valid_to);

      CREATE TABLE IF NOT EXISTS logs (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        activity_id   INTEGER NOT NULL REFERENCES activities(id),
        version_id    INTEGER NOT NULL REFERENCES activity_versions(id),
        date          TEXT NOT NULL,
        status        TEXT NOT NULL,  -- completed | skipped | missed
        minutes_actual REAL,
        note          TEXT,
        activity_name TEXT NOT NULL,
        routine_name  TEXT NOT NULL,
        subject_name  TEXT,
        logged_at     TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(activity_id, date)
      );

      CREATE INDEX IF NOT EXISTS idx_logs_date     ON logs(date);
      CREATE INDEX IF NOT EXISTS idx_logs_activity ON logs(activity_id);

      CREATE TABLE IF NOT EXISTS exam_periods (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        name        TEXT NOT NULL,
        start_date  TEXT NOT NULL,
        end_date    TEXT NOT NULL,
        archived_at TEXT
      );

      CREATE TABLE IF NOT EXISTS rest_days (
        date TEXT PRIMARY KEY,
        note TEXT
      );

      CREATE TABLE IF NOT EXISTS schema_migrations (
        version    INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `,
  },
]

export function runMigrations(database?: Database.Database) {
  const db = database ?? getDb()

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `)

  const applied = new Set<number>(
    db.prepare('SELECT version FROM schema_migrations').all().map((r: unknown) => (r as { version: number }).version),
  )

  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue
    db.transaction(() => {
      db.exec(m.sql)
      db.prepare('INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)').run(m.version)
    })()
    console.log(`Applied migration v${m.version}`)
  }
}
