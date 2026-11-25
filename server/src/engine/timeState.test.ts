import { describe, it, expect, beforeEach } from 'vitest'
import Database from 'better-sqlite3'
import { getTimeState } from './timeState.js'
import { runMigrations } from '../db/migrations.js'
import { loadEngineInput } from '../db/queries.js'

describe('Pure time-state function: getTimeState', () => {
  const startTime = '09:00'
  const endTime = '10:30'
  const today = '2026-11-25'

  describe('Rule a: Untimed activities', () => {
    it('returns phase none, progress 0, empty label when times are missing', () => {
      const res1 = getTimeState({ now: '09:15', rowDate: today, startTime: null, endTime: null, status: 'pending', today })
      expect(res1).toEqual({ phase: 'none', progress: 0, label: '' })

      const res2 = getTimeState({ now: '09:15', rowDate: today, startTime: '09:00', endTime: null, status: 'pending', today })
      expect(res2).toEqual({ phase: 'none', progress: 0, label: '' })
    })
  })

  describe('Rule b: Completed status', () => {
    it('returns completed with progress 1 and label Completed regardless of time', () => {
      // Before start
      const res1 = getTimeState({ now: '08:00', rowDate: today, startTime, endTime, status: 'completed', today })
      expect(res1).toEqual({ phase: 'completed', progress: 1, label: 'Completed' })

      // During window
      const res2 = getTimeState({ now: '09:30', rowDate: today, startTime, endTime, status: 'completed', today })
      expect(res2).toEqual({ phase: 'completed', progress: 1, label: 'Completed' })

      // After window
      const res3 = getTimeState({ now: '11:00', rowDate: today, startTime, endTime, status: 'completed', today })
      expect(res3).toEqual({ phase: 'completed', progress: 1, label: 'Completed' })
    })
  })

  describe('Rule c: Skipped or Missed status', () => {
    it('returns phase ended, progress 0 with status label for skipped', () => {
      const res = getTimeState({ now: '09:30', rowDate: today, startTime, endTime, status: 'skipped', today })
      expect(res).toEqual({ phase: 'ended', progress: 0, label: 'Skipped' })
    })

    it('returns phase ended, progress 0 with status label for missed', () => {
      const res = getTimeState({ now: '09:30', rowDate: today, startTime, endTime, status: 'missed', today })
      expect(res).toEqual({ phase: 'ended', progress: 0, label: 'Missed' })
    })
  })

  describe('Rule d: Past dates', () => {
    it('returns static ended state with progress 1 and time range label', () => {
      const res = getTimeState({
        now: '12:00',
        rowDate: '2026-11-20',
        startTime,
        endTime,
        status: 'pending',
        today,
      })
      expect(res).toEqual({ phase: 'ended', progress: 1, label: '09:00 to 10:30' })
    })
  })

  describe('Rule e: Future dates', () => {
    it('returns static upcoming state with progress 0 and time range label', () => {
      const res = getTimeState({
        now: '12:00',
        rowDate: '2026-11-28',
        startTime,
        endTime,
        status: 'pending',
        today,
      })
      expect(res).toEqual({ phase: 'upcoming', progress: 0, label: 'Upcoming • 09:00 to 10:30' })
    })
  })

  describe('Rule f: Today and Pending status', () => {
    it('before start (> 3 hours away): displays Starts at HH:mm', () => {
      const res = getTimeState({ now: '05:30', rowDate: today, startTime, endTime, status: 'pending', today })
      expect(res.phase).toBe('upcoming')
      expect(res.progress).toBe(0)
      expect(res.label).toBe('Starts at 09:00')
    })

    it('before start (within 3 hours): displays Starts in N min', () => {
      const res = getTimeState({ now: '08:15', rowDate: today, startTime, endTime, status: 'pending', today })
      expect(res.phase).toBe('upcoming')
      expect(res.progress).toBe(0)
      expect(res.label).toBe('Starts in 45 min')
    })

    it('exactly at start time: in_progress with progress 0', () => {
      const res = getTimeState({ now: '09:00', rowDate: today, startTime, endTime, status: 'pending', today })
      expect(res.phase).toBe('in_progress')
      expect(res.progress).toBe(0)
      expect(res.label).toBe('In progress • 90 min left')
    })

    it('midway through window: in_progress with proportional progress', () => {
      // 09:00 to 10:30 is 90 mins total; 09:45 is 45 mins elapsed (0.5 progress)
      const res = getTimeState({ now: '09:45', rowDate: today, startTime, endTime, status: 'pending', today })
      expect(res.phase).toBe('in_progress')
      expect(res.progress).toBeCloseTo(0.5, 2)
      expect(res.label).toBe('In progress • 45 min left')
    })

    it('near end of window: in_progress with correct minutes left', () => {
      const res = getTimeState({ now: '10:29', rowDate: today, startTime, endTime, status: 'pending', today })
      expect(res.phase).toBe('in_progress')
      expect(res.progress).toBeGreaterThan(0.9)
      expect(res.label).toBe('In progress • 1 min left')
    })

    it('exactly at end of window: in_progress with progress 1', () => {
      const res = getTimeState({ now: '10:30', rowDate: today, startTime, endTime, status: 'pending', today })
      expect(res.phase).toBe('in_progress')
      expect(res.progress).toBe(1)
    })

    it('after end of window while still pending: overdue with progress 1', () => {
      const res = getTimeState({ now: '10:31', rowDate: today, startTime, endTime, status: 'pending', today })
      expect(res.phase).toBe('overdue')
      expect(res.progress).toBe(1)
      expect(res.label).toBe('Overdue')
    })

    it('accepts Date objects for now parameter', () => {
      const nowDate = new Date('2026-11-25T09:45:00')
      const res = getTimeState({ now: nowDate, rowDate: today, startTime, endTime, status: 'pending', today })
      expect(res.phase).toBe('in_progress')
      expect(res.progress).toBeCloseTo(0.5, 2)
    })
  })
})

describe('Database migration & Activity versioning for scheduled times', () => {
  let db: Database.Database

  beforeEach(() => {
    db = new Database(':memory:')
    runMigrations(db)
  })

  it('adds start_time and end_time columns to activity_versions in migration v3', () => {
    const cols = db.prepare('PRAGMA table_info(activity_versions)').all() as { name: string }[]
    expect(cols.some(c => c.name === 'start_time')).toBe(true)
    expect(cols.some(c => c.name === 'end_time')).toBe(true)
  })

  it('preserves past version times when editing times on a new day', () => {
    // 1. Create routine
    db.prepare("INSERT INTO routines (name, color, icon) VALUES ('Morning', '#7C3AED', 'Sun')").run()

    // 2. Insert activity created 10 days ago with initial time 08:00 - 09:00
    const pastDate = '2026-11-15'
    const today = '2026-11-25'
    const actRes = db.prepare('INSERT INTO activities (created_at) VALUES (?)').run(pastDate)
    const actId = Number(actRes.lastInsertRowid)

    const v1Res = db.prepare(`
      INSERT INTO activity_versions (
        activity_id, routine_id, name, target_type, weekdays, start_time, end_time, valid_from, valid_to, is_active
      ) VALUES (?, 1, 'Deep Focus', 'duration', 127, '08:00', '09:00', ?, NULL, 1)
    `).run(actId, pastDate)
    const v1Id = Number(v1Res.lastInsertRowid)

    // Verify engine on past date sees 08:00 to 09:00
    const inputPast = loadEngineInput(pastDate, pastDate, db, today)
    expect(inputPast.versions[0].start_time).toBe('08:00')
    expect(inputPast.versions[0].end_time).toBe('09:00')

    // 3. Edit times today: close v1 with valid_to = today, create v2 from today with 09:30 - 11:00
    db.prepare('UPDATE activity_versions SET valid_to = ? WHERE id = ?').run(today, v1Id)
    db.prepare(`
      INSERT INTO activity_versions (
        activity_id, routine_id, name, target_type, weekdays, start_time, end_time, valid_from, valid_to, is_active
      ) VALUES (?, 1, 'Deep Focus', 'duration', 127, '09:30', '11:00', ?, NULL, 1)
    `).run(actId, today)

    // Query past date: still sees v1 with 08:00 - 09:00!
    const pastCheck = loadEngineInput(pastDate, pastDate, db, today)
    expect(pastCheck.versions).toHaveLength(1)
    expect(pastCheck.versions[0].start_time).toBe('08:00')
    expect(pastCheck.versions[0].end_time).toBe('09:00')

    // Query today: sees v2 with 09:30 - 11:00!
    const todayCheck = loadEngineInput(today, today, db, today)
    expect(todayCheck.versions).toHaveLength(1)
    expect(todayCheck.versions[0].start_time).toBe('09:30')
    expect(todayCheck.versions[0].end_time).toBe('11:00')
  })
})
