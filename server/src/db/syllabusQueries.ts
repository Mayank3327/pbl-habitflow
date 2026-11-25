/**
 * Database queries for Subjects & Syllabus Tracker
 */

import Database from 'better-sqlite3'
import { todayLocal, offsetDate } from '../engine/engine.js'
import {
  calcTopicsProgress,
  calcExamReadiness,
  getNextRevisionInfo,
  buildProgressOverTime,
  type ExamReadinessResult,
  type ProgressResult,
  type ProgressTimelinePoint,
} from '../engine/syllabusEngine.js'
import { getSettings } from './queries.js'

export interface SubjectSyllabusSummary {
  id: number
  name: string
  color: string
  sort_order: number
  archived_at: string | null
  total_topics: number
  done_topics: number
  progress_pct: number
  total_hours: number
  week_hours: number
  exam_readiness: ExamReadinessResult
}

export interface TopicRecord {
  id: number
  module_id: number
  title: string
  notes: string | null
  priority: 'low' | 'medium' | 'high'
  confidence: number
  is_done: number
  done_at: string | null
  next_revision_date: string | null
  revision_step: number
  sort_order: number
  archived_at: string | null
  created_at: string
  resource_count?: number
  module_title?: string
  subject_id?: number
  subject_name?: string
  subject_color?: string
}

export interface ModuleRecord {
  id: number
  subject_id: number
  title: string
  sort_order: number
  target_date: string | null
  archived_at: string | null
  created_at: string
  topics: TopicRecord[]
  progress: ProgressResult
}

export function isWeightedProgressEnabled(db: Database.Database): boolean {
  const settings = getSettings(db)
  return settings.weighted_progress === 'true'
}

/**
 * Get study hours for a subject (both total and in the last 7 days)
 */
export function getStudyHoursForSubject(
  db: Database.Database,
  subjectId: number,
  today: string
): { total_hours: number; week_hours: number } {
  const totalRow = db.prepare(`
    SELECT SUM(COALESCE(l.minutes_actual, av.target_value, 0)) as total_mins
    FROM logs l
    JOIN activity_versions av ON l.version_id = av.id
    WHERE av.subject_id = ? AND l.status = 'completed'
  `).get(subjectId) as { total_mins: number | null }

  const weekStart = offsetDate(today, -6)
  const weekRow = db.prepare(`
    SELECT SUM(COALESCE(l.minutes_actual, av.target_value, 0)) as week_mins
    FROM logs l
    JOIN activity_versions av ON l.version_id = av.id
    WHERE av.subject_id = ? AND l.status = 'completed' AND l.date >= ? AND l.date <= ?
  `).get(subjectId, weekStart, today) as { week_mins: number | null }

  return {
    total_hours: Math.round(((totalRow?.total_mins ?? 0) / 60) * 10) / 10,
    week_hours: Math.round(((weekRow?.week_mins ?? 0) / 60) * 10) / 10,
  }
}

/**
 * Count topic 'done' events in the last 14 days for a subject
 */
export function getRecentCompletedTopicsCountLast14Days(
  db: Database.Database,
  subjectId: number,
  today: string
): number {
  const fourteenDaysAgo = offsetDate(today, -13)
  const row = db.prepare(`
    SELECT COUNT(*) as count
    FROM topic_events te
    JOIN topics t ON te.topic_id = t.id
    JOIN modules m ON t.module_id = m.id
    WHERE m.subject_id = ? AND te.type = 'done' AND te.date >= ? AND te.date <= ?
  `).get(subjectId, fourteenDaysAgo, today) as { count: number }

  return row?.count ?? 0
}

/**
 * Get nearest linked exam period for a subject
 */
export function getLinkedExamForSubject(
  db: Database.Database,
  subjectId: number
): { id: number; name: string; start_date: string; end_date: string } | undefined {
  return db.prepare(`
    SELECT id, name, start_date, end_date
    FROM exam_periods
    WHERE subject_id = ? AND archived_at IS NULL
    ORDER BY start_date ASC
    LIMIT 1
  `).get(subjectId) as { id: number; name: string; start_date: string; end_date: string } | undefined
}

/**
 * Fetch all subjects with syllabus summary metrics
 */
export function getAllSubjectsWithSyllabus(
  db: Database.Database,
  options: { showArchived?: boolean; today?: string } = {}
): SubjectSyllabusSummary[] {
  const today = options.today ?? todayLocal()
  const weighted = isWeightedProgressEnabled(db)

  const whereClause = options.showArchived ? '' : 'WHERE s.archived_at IS NULL'
  const subjects = db.prepare(`
    SELECT s.id, s.name, s.color, s.sort_order, s.archived_at
    FROM subjects s
    ${whereClause}
    ORDER BY s.sort_order ASC, s.id ASC
  `).all() as Array<{ id: number; name: string; color: string; sort_order: number; archived_at: string | null }>

  return subjects.map((sub) => {
    // Topics in active modules
    const topics = db.prepare(`
      SELECT t.is_done, t.priority
      FROM topics t
      JOIN modules m ON t.module_id = m.id
      WHERE m.subject_id = ? AND m.archived_at IS NULL AND t.archived_at IS NULL
    `).all(sub.id) as Array<{ is_done: number; priority: 'low' | 'medium' | 'high' }>

    const progress = calcTopicsProgress(topics, weighted)
    const hours = getStudyHoursForSubject(db, sub.id, today)

    // Exam readiness
    const exam = getLinkedExamForSubject(db, sub.id)
    const recentVelocity = getRecentCompletedTopicsCountLast14Days(db, sub.id, today)
    const remaining = progress.total - progress.done
    const examReadiness = calcExamReadiness(
      remaining,
      exam ? exam.start_date : null,
      recentVelocity,
      today,
      exam ? exam.name : null
    )

    return {
      id: sub.id,
      name: sub.name,
      color: sub.color,
      sort_order: sub.sort_order,
      archived_at: sub.archived_at,
      total_topics: progress.total,
      done_topics: progress.done,
      progress_pct: progress.pct,
      total_hours: hours.total_hours,
      week_hours: hours.week_hours,
      exam_readiness: examReadiness,
    }
  })
}

/**
 * Fetch detailed subject view with modules, topics, resources, timeline and weakest topics
 */
export function getSubjectDetail(
  db: Database.Database,
  subjectId: number,
  options: { showArchived?: boolean; today?: string } = {}
) {
  const today = options.today ?? todayLocal()
  const weighted = isWeightedProgressEnabled(db)

  const subject = db.prepare(`
    SELECT id, name, color, sort_order, archived_at
    FROM subjects
    WHERE id = ?
  `).get(subjectId) as { id: number; name: string; color: string; sort_order: number; archived_at: string | null } | undefined

  if (!subject) return null

  const modWhere = options.showArchived
    ? 'WHERE subject_id = ?'
    : 'WHERE subject_id = ? AND archived_at IS NULL'

  const moduleRows = db.prepare(`
    SELECT id, subject_id, title, sort_order, target_date, archived_at, created_at
    FROM modules
    ${modWhere}
    ORDER BY sort_order ASC, id ASC
  `).all(subjectId) as Array<{
    id: number
    subject_id: number
    title: string
    sort_order: number
    target_date: string | null
    archived_at: string | null
    created_at: string
  }>

  const topWhere = options.showArchived
    ? 'WHERE module_id = ?'
    : 'WHERE module_id = ? AND archived_at IS NULL'

  const modules: ModuleRecord[] = moduleRows.map((m) => {
    const topicRows = db.prepare(`
      SELECT t.*,
        (SELECT COUNT(*) FROM topic_resources tr WHERE tr.topic_id = t.id) as resource_count
      FROM topics t
      ${topWhere}
      ORDER BY t.sort_order ASC, t.id ASC
    `).all(m.id) as TopicRecord[]

    const progress = calcTopicsProgress(topicRows, weighted)

    return {
      ...m,
      topics: topicRows,
      progress,
    }
  })

  // All active topics for overall subject progress
  const allActiveTopics = modules.flatMap((m) => m.topics.filter((t) => !t.archived_at))
  const overallProgress = calcTopicsProgress(allActiveTopics, weighted)
  const hours = getStudyHoursForSubject(db, subjectId, today)

  // Exam readiness
  const exam = getLinkedExamForSubject(db, subjectId)
  const recentVelocity = getRecentCompletedTopicsCountLast14Days(db, subjectId, today)
  const remaining = overallProgress.total - overallProgress.done
  const examReadiness = calcExamReadiness(
    remaining,
    exam ? exam.start_date : null,
    recentVelocity,
    today,
    exam ? exam.name : null
  )

  // Weakest topics: confidence <= 2, active only
  const weakestTopics = db.prepare(`
    SELECT t.*, m.title as module_title
    FROM topics t
    JOIN modules m ON t.module_id = m.id
    WHERE m.subject_id = ? AND m.archived_at IS NULL AND t.archived_at IS NULL AND t.confidence <= 2
    ORDER BY t.confidence ASC, t.sort_order ASC
    LIMIT 6
  `).all(subjectId) as TopicRecord[]

  // Progress over time from topic_events for the past 60 days
  const fromDate = offsetDate(today, -59)
  const events = db.prepare(`
    SELECT te.date, te.type
    FROM topic_events te
    JOIN topics t ON te.topic_id = t.id
    JOIN modules m ON t.module_id = m.id
    WHERE m.subject_id = ?
    ORDER BY te.date ASC, te.id ASC
  `).all(subjectId) as Array<{ date: string; type: string }>

  // Initial cumulative count before fromDate
  const priorDone = db.prepare(`
    SELECT COUNT(*) as count
    FROM topic_events te
    JOIN topics t ON te.topic_id = t.id
    JOIN modules m ON t.module_id = m.id
    WHERE m.subject_id = ? AND te.type = 'done' AND te.date < ?
  `).get(subjectId, fromDate) as { count: number }

  const priorUndone = db.prepare(`
    SELECT COUNT(*) as count
    FROM topic_events te
    JOIN topics t ON te.topic_id = t.id
    JOIN modules m ON t.module_id = m.id
    WHERE m.subject_id = ? AND te.type = 'undone' AND te.date < ?
  `).get(subjectId, fromDate) as { count: number }

  const initialCount = Math.max(0, (priorDone?.count ?? 0) - (priorUndone?.count ?? 0))
  const progressTimeline = buildProgressOverTime(events, fromDate, today, initialCount)

  return {
    subject,
    modules,
    progress: overallProgress,
    total_hours: hours.total_hours,
    week_hours: hours.week_hours,
    exam_readiness: examReadiness,
    weakest_topics: weakestTopics,
    progress_timeline: progressTimeline,
  }
}

/**
 * Fetch the revision queue: topics due for revision today or earlier
 */
export function getRevisionQueue(db: Database.Database, today: string = todayLocal()): TopicRecord[] {
  return db.prepare(`
    SELECT t.*, m.title as module_title, s.id as subject_id, s.name as subject_name, s.color as subject_color
    FROM topics t
    JOIN modules m ON t.module_id = m.id
    JOIN subjects s ON m.subject_id = s.id
    WHERE t.is_done = 1
      AND t.next_revision_date IS NOT NULL
      AND t.next_revision_date <= ?
      AND t.archived_at IS NULL
      AND m.archived_at IS NULL
      AND s.archived_at IS NULL
    ORDER BY t.confidence ASC, t.next_revision_date ASC, t.id ASC
  `).all(today) as TopicRecord[]
}

/**
 * Toggle topic completion status and log event
 */
export function toggleTopicDone(
  db: Database.Database,
  topicId: number,
  isDone: boolean,
  today: string = todayLocal()
): TopicRecord {
  const topic = db.prepare(`
    SELECT t.*, m.title as module_title, s.name as subject_name
    FROM topics t
    JOIN modules m ON t.module_id = m.id
    JOIN subjects s ON m.subject_id = s.id
    WHERE t.id = ?
  `).get(topicId) as (TopicRecord & { module_title: string; subject_name: string }) | undefined

  if (!topic) throw new Error('Topic not found')

  if (isDone) {
    const rev = getNextRevisionInfo(0, today)
    db.prepare(`
      UPDATE topics
      SET is_done = 1,
          done_at = ?,
          revision_step = ?,
          next_revision_date = ?
      WHERE id = ?
    `).run(today, rev.nextStep, rev.nextDate, topicId)

    db.prepare(`
      INSERT INTO topic_events (topic_id, type, date, confidence_at_time, topic_title, module_title, subject_name)
      VALUES (?, 'done', ?, ?, ?, ?, ?)
    `).run(topicId, today, topic.confidence, topic.title, topic.module_title, topic.subject_name)
  } else {
    db.prepare(`
      UPDATE topics
      SET is_done = 0,
          done_at = NULL,
          revision_step = 0,
          next_revision_date = NULL
      WHERE id = ?
    `).run(topicId)

    db.prepare(`
      INSERT INTO topic_events (topic_id, type, date, confidence_at_time, topic_title, module_title, subject_name)
      VALUES (?, 'undone', ?, ?, ?, ?, ?)
    `).run(topicId, today, topic.confidence, topic.title, topic.module_title, topic.subject_name)
  }

  return db.prepare('SELECT * FROM topics WHERE id = ?').get(topicId) as TopicRecord
}

/**
 * Mark topic revised and advance to next spaced repetition interval
 */
export function markTopicRevised(
  db: Database.Database,
  topicId: number,
  today: string = todayLocal()
): TopicRecord {
  const topic = db.prepare(`
    SELECT t.*, m.title as module_title, s.name as subject_name
    FROM topics t
    JOIN modules m ON t.module_id = m.id
    JOIN subjects s ON m.subject_id = s.id
    WHERE t.id = ?
  `).get(topicId) as (TopicRecord & { module_title: string; subject_name: string }) | undefined

  if (!topic) throw new Error('Topic not found')

  const rev = getNextRevisionInfo(topic.revision_step, today)

  db.prepare(`
    UPDATE topics
    SET revision_step = ?,
        next_revision_date = ?
    WHERE id = ?
  `).run(rev.nextStep, rev.nextDate, topicId)

  db.prepare(`
    INSERT INTO topic_events (topic_id, type, date, confidence_at_time, topic_title, module_title, subject_name)
    VALUES (?, 'revised', ?, ?, ?, ?, ?)
  `).run(topicId, today, topic.confidence, topic.title, topic.module_title, topic.subject_name)

  return db.prepare('SELECT * FROM topics WHERE id = ?').get(topicId) as TopicRecord
}

/**
 * Bulk mark all active topics in a module as completed or reset
 */
export function setModuleCompletion(
  db: Database.Database,
  moduleId: number,
  isDone: boolean,
  today: string = todayLocal()
) {
  const topics = db.prepare(`
    SELECT t.id FROM topics t WHERE t.module_id = ? AND t.archived_at IS NULL
  `).all(moduleId) as Array<{ id: number }>

  db.transaction(() => {
    for (const t of topics) {
      toggleTopicDone(db, t.id, isDone, today)
    }
  })()
}

/**
 * Search and filter topics across subjects
 */
export function searchTopics(
  db: Database.Database,
  options: {
    q?: string
    subjectId?: number
    status?: 'done' | 'pending'
    priority?: string
    lowConfidence?: boolean
    needsRevision?: boolean
    today?: string
  }
): TopicRecord[] {
  const today = options.today ?? todayLocal()
  let sql = `
    SELECT t.*, m.title as module_title, s.id as subject_id, s.name as subject_name, s.color as subject_color,
      (SELECT COUNT(*) FROM topic_resources tr WHERE tr.topic_id = t.id) as resource_count
    FROM topics t
    JOIN modules m ON t.module_id = m.id
    JOIN subjects s ON m.subject_id = s.id
    WHERE t.archived_at IS NULL AND m.archived_at IS NULL AND s.archived_at IS NULL
  `
  const params: unknown[] = []

  if (options.q && options.q.trim()) {
    sql += ` AND (t.title LIKE ? OR t.notes LIKE ?)`
    const term = `%${options.q.trim()}%`
    params.push(term, term)
  }

  if (options.subjectId) {
    sql += ` AND s.id = ?`
    params.push(options.subjectId)
  }

  if (options.status === 'done') {
    sql += ` AND t.is_done = 1`
  } else if (options.status === 'pending') {
    sql += ` AND t.is_done = 0`
  }

  if (options.priority) {
    sql += ` AND t.priority = ?`
    params.push(options.priority)
  }

  if (options.lowConfidence) {
    sql += ` AND t.confidence <= 2`
  }

  if (options.needsRevision) {
    sql += ` AND t.is_done = 1 AND t.next_revision_date IS NOT NULL AND t.next_revision_date <= ?`
    params.push(today)
  }

  sql += ` ORDER BY s.sort_order ASC, m.sort_order ASC, t.sort_order ASC, t.id ASC`

  return db.prepare(sql).all(...params) as TopicRecord[]
}
