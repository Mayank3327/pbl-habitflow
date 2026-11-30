/**
 * Syllabus Engine & Database Unit Tests
 * ──────────────────────────────────────
 * Tests:
 * 1. Progress calculation (standard vs weighted priority)
 * 2. Spaced revision scheduling (1 -> 3 -> 7 -> 21 days -> complete)
 * 3. Exam readiness calculation based on velocity
 * 4. Progress-over-time timeline from topic events
 * 5. Database operations & event logging
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Database from 'better-sqlite3'
import {
  calcTopicsProgress,
  getNextRevisionInfo,
  calcExamReadiness,
  buildProgressOverTime,
  REVISION_INTERVALS,
} from './syllabusEngine.js'
import { runMigrations } from '../db/migrations.js'
import {
  toggleTopicDone,
  markTopicRevised,
  getRevisionQueue,
  getSubjectDetail,
  getAllSubjectsWithSyllabus,
} from '../db/syllabusQueries.js'

describe('Syllabus Engine - Progress Calculations', () => {
  it('Calculates standard progress accurately', () => {
    expect(calcTopicsProgress([])).toEqual({ total: 0, done: 0, pct: 0, weighted_total: 0, weighted_done: 0 })

    const topics = [
      { is_done: 1, priority: 'medium' },
      { is_done: 1, priority: 'low' },
      { is_done: 0, priority: 'high' },
      { is_done: 0, priority: 'medium' },
    ]
    const res = calcTopicsProgress(topics, false)
    expect(res.total).toBe(4)
    expect(res.done).toBe(2)
    expect(res.pct).toBe(50)
  })

  it('Calculates weighted progress where High priority counts double', () => {
    // 1 High done (weight 2) + 1 Low not done (weight 1)
    // totalWeight = 3, doneWeight = 2 -> 2/3 = 67%
    const topics = [
      { is_done: 1, priority: 'high' },
      { is_done: 0, priority: 'low' },
    ]
    const res = calcTopicsProgress(topics, true)
    expect(res.weighted_total).toBe(3)
    expect(res.weighted_done).toBe(2)
    expect(res.pct).toBe(67)

    // Compare with standard (1 of 2 = 50%)
    const unweighted = calcTopicsProgress(topics, false)
    expect(unweighted.pct).toBe(50)
  })
})

describe('Syllabus Engine - Spaced Revision Scheduling', () => {
  const baseDate = '2026-11-24'

  it('Follows the 1, 3, 7, 21 day progression', () => {
    expect(REVISION_INTERVALS).toEqual([1, 3, 7, 21])

    // Step 0 -> Step 1 (+1 day)
    const step1 = getNextRevisionInfo(0, baseDate)
    expect(step1.nextStep).toBe(1)
    expect(step1.nextDate).toBe('2026-11-25')

    // Step 1 -> Step 2 (+3 days)
    const step2 = getNextRevisionInfo(1, baseDate)
    expect(step2.nextStep).toBe(2)
    expect(step2.nextDate).toBe('2026-11-27')

    // Step 2 -> Step 3 (+7 days)
    const step3 = getNextRevisionInfo(2, baseDate)
    expect(step3.nextStep).toBe(3)
    expect(step3.nextDate).toBe('2026-12-01')

    // Step 3 -> Step 4 (+21 days)
    const step4 = getNextRevisionInfo(3, baseDate)
    expect(step4.nextStep).toBe(4)
    expect(step4.nextDate).toBe('2026-12-15')

    // Step 4 -> Completed (nextDate is null)
    const step5 = getNextRevisionInfo(4, baseDate)
    expect(step5.nextStep).toBe(5)
    expect(step5.nextDate).toBeNull()
  })
})

describe('Syllabus Engine - Exam Readiness', () => {
  const today = '2026-11-24'

  it('Returns "No exam linked" when examStartDate is null', () => {
    const res = calcExamReadiness(10, null, 14, today)
    expect(res.status).toBe('No exam linked')
    expect(res.examLinked).toBe(false)
    expect(res.daysLeft).toBeNull()
  })

  it('Returns "On track" when all topics are finished', () => {
    const res = calcExamReadiness(0, '2026-12-10', 0, today, 'Finals')
    expect(res.status).toBe('On track')
    expect(res.topicsRemaining).toBe(0)
    expect(res.topicsPerDayNeeded).toBe(0)
  })

  it('Returns "On track" when student velocity meets or exceeds needed topics/day', () => {
    // 20 topics remaining, exam in 10 days -> 2.0 topics/day needed.
    // 28 topics done in last 14 days -> 2.0 topics/day actual velocity.
    const res = calcExamReadiness(20, '2026-12-04', 28, today, 'Finals')
    expect(res.daysLeft).toBe(10)
    expect(res.topicsPerDayNeeded).toBe(2.0)
    expect(res.actualAvgPerDay).toBe(2.0)
    expect(res.status).toBe('On track')
  })

  it('Returns "Slightly behind" when student velocity is between 70% and 99% of needed', () => {
    // 20 topics remaining, exam in 10 days -> 2.0 needed.
    // 21 topics done in last 14 days -> 1.5 topics/day actual velocity (75% of 2.0).
    const res = calcExamReadiness(20, '2026-12-04', 21, today, 'Finals')
    expect(res.topicsPerDayNeeded).toBe(2.0)
    expect(res.actualAvgPerDay).toBe(1.5)
    expect(res.status).toBe('Slightly behind')
  })

  it('Returns "Behind" when student velocity is below 70% of needed', () => {
    // 20 topics remaining, exam in 10 days -> 2.0 needed.
    // 7 topics done in last 14 days -> 0.5 topics/day actual velocity (25% of 2.0).
    const res = calcExamReadiness(20, '2026-12-04', 7, today, 'Finals')
    expect(res.topicsPerDayNeeded).toBe(2.0)
    expect(res.actualAvgPerDay).toBe(0.5)
    expect(res.status).toBe('Behind')
  })
})

describe('Syllabus Engine - Progress Over Time', () => {
  it('Constructs cumulative progress timeline from events including undoes', () => {
    const events = [
      { date: '2026-11-20', type: 'done' },
      { date: '2026-11-20', type: 'done' },
      { date: '2026-11-21', type: 'undone' },
      { date: '2026-11-22', type: 'done' },
    ]

    const timeline = buildProgressOverTime(events, '2026-11-20', '2026-11-22', 0)
    expect(timeline).toHaveLength(3)

    // 2026-11-20: +2 done -> cumulative 2
    expect(timeline[0].date).toBe('2026-11-20')
    expect(timeline[0].cumulative_done).toBe(2)

    // 2026-11-21: -1 undone -> cumulative 1
    expect(timeline[1].date).toBe('2026-11-21')
    expect(timeline[1].cumulative_done).toBe(1)

    // 2026-11-22: +1 done -> cumulative 2
    expect(timeline[2].date).toBe('2026-11-22')
    expect(timeline[2].cumulative_done).toBe(2)
  })
})

describe('Syllabus Database & Event Logging Integration', () => {
  let db: Database.Database
  const today = '2026-11-24'

  beforeEach(() => {
    db = new Database(':memory:')
    runMigrations(db)

    // Insert test subject
    db.prepare("INSERT INTO subjects (name, color, sort_order) VALUES ('DSA', '#7C3AED', 0)").run()
    // Insert test module
    db.prepare("INSERT INTO modules (subject_id, title, sort_order) VALUES (1, 'Binary Trees', 0)").run()
    // Insert test topic
    db.prepare("INSERT INTO topics (module_id, title, priority, confidence, sort_order) VALUES (1, 'AVL Rotations', 'high', 3, 0)").run()
  })

  afterEach(() => {
    db.close()
  })

  it('Toggling a topic done creates a topic_events record and schedules revision for +1 day', () => {
    const updated = toggleTopicDone(db, 1, true, today)
    expect(updated.is_done).toBe(1)
    expect(updated.done_at).toBe(today)
    expect(updated.revision_step).toBe(1)
    expect(updated.next_revision_date).toBe('2026-11-25')

    // Check event table
    const event = db.prepare('SELECT * FROM topic_events WHERE topic_id = 1').get() as {
      type: string
      date: string
      topic_title: string
    }
    expect(event).toBeDefined()
    expect(event.type).toBe('done')
    expect(event.date).toBe(today)
    expect(event.topic_title).toBe('AVL Rotations')
  })

  it('Marking a topic revised advances revision_step and updates next_revision_date', () => {
    toggleTopicDone(db, 1, true, today)
    const revised = markTopicRevised(db, 1, '2026-11-25')

    expect(revised.revision_step).toBe(2)
    expect(revised.next_revision_date).toBe('2026-11-28') // +3 days from 2026-11-25

    const events = db.prepare('SELECT * FROM topic_events WHERE topic_id = 1 ORDER BY id ASC').all()
    expect(events).toHaveLength(2)
    expect((events[1] as { type: string }).type).toBe('revised')
  })

  it('Revision queue lists topics due on or before today', () => {
    toggleTopicDone(db, 1, true, '2026-11-20')
    // Next revision date was set to 2026-11-21, which is <= today (2026-11-24)
    const queue = getRevisionQueue(db, today)
    expect(queue).toHaveLength(1)
    expect(queue[0].title).toBe('AVL Rotations')
    expect(queue[0].subject_name).toBe('DSA')
  })

  it('Archiving a module hides it from active list but preserves topic_events in history', () => {
    toggleTopicDone(db, 1, true, today)

    // Archive module
    db.prepare("UPDATE modules SET archived_at = '2026-11-24' WHERE id = 1").run()

    // Active detail should show 0 active modules
    const detail = getSubjectDetail(db, 1, { showArchived: false, today })
    expect(detail?.modules).toHaveLength(0)

    // But topic_events history is 100% preserved
    const events = db.prepare('SELECT * FROM topic_events WHERE topic_id = 1').all()
    expect(events).toHaveLength(1)

    // Showing archived brings it back
    const detailWithArchived = getSubjectDetail(db, 1, { showArchived: true, today })
    expect(detailWithArchived?.modules).toHaveLength(1)
  })
})
