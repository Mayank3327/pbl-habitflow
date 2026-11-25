/**
 * Syllabus Engine
 * ───────────────
 * Pure calculation logic for:
 * 1. Syllabus & module progress (standard and weighted)
 * 2. Spaced revision scheduling (1, 3, 7, 21 days)
 * 3. Exam readiness calculation based on actual 14-day velocity
 * 4. Progress-over-time timeline built from topic_events
 */

import { dateRange, offsetDate } from './engine.js'

export interface TopicProgressItem {
  is_done: number
  priority: 'low' | 'medium' | 'high' | string
}

export interface ProgressResult {
  total: number
  done: number
  pct: number
  weighted_total?: number
  weighted_done?: number
}

export function getPriorityWeight(priority: string): number {
  switch (priority?.toLowerCase()) {
    case 'high':
      return 2
    case 'low':
    case 'medium':
    default:
      return 1
  }
}

/**
 * Calculates progress for a set of topics.
 * In weighted mode: High priority topics count double (weight 2 vs 1).
 */
export function calcTopicsProgress(
  topics: TopicProgressItem[],
  weighted: boolean = false
): ProgressResult {
  const total = topics.length
  const done = topics.filter((t) => t.is_done === 1).length

  if (total === 0) {
    return { total: 0, done: 0, pct: 0, weighted_total: 0, weighted_done: 0 }
  }

  if (!weighted) {
    const pct = Math.round((done / total) * 100)
    return { total, done, pct }
  }

  let totalWeight = 0
  let doneWeight = 0

  for (const t of topics) {
    const weight = getPriorityWeight(t.priority)
    totalWeight += weight
    if (t.is_done === 1) {
      doneWeight += weight
    }
  }

  const pct = totalWeight === 0 ? 0 : Math.round((doneWeight / totalWeight) * 100)
  return {
    total,
    done,
    pct,
    weighted_total: totalWeight,
    weighted_done: doneWeight,
  }
}

/**
 * Revision Intervals: 1, 3, 7, 21 days.
 * Step 1: 1 day after done
 * Step 2: 3 days after step 1
 * Step 3: 7 days after step 2
 * Step 4: 21 days after step 3
 * Step 5: Completed all intervals
 */
export const REVISION_INTERVALS = [1, 3, 7, 21] as const

export function getNextRevisionInfo(
  currentStep: number,
  baseDate: string
): { nextStep: number; nextDate: string | null } {
  if (currentStep < 0) currentStep = 0

  if (currentStep >= REVISION_INTERVALS.length) {
    // All intervals completed
    return { nextStep: currentStep + 1, nextDate: null }
  }

  const days = REVISION_INTERVALS[currentStep]
  const nextDate = offsetDate(baseDate, days)
  return { nextStep: currentStep + 1, nextDate }
}

export type ReadinessStatus = 'On track' | 'Slightly behind' | 'Behind' | 'No exam linked'

export interface ExamReadinessResult {
  examLinked: boolean
  examName: string | null
  examStartDate: string | null
  daysLeft: number | null
  topicsRemaining: number
  topicsPerDayNeeded: number | null
  actualAvgPerDay: number
  status: ReadinessStatus
}

/**
 * Calculates exam readiness by comparing needed topics/day with actual velocity over the last 14 days.
 */
export function calcExamReadiness(
  remainingTopics: number,
  examStartDate: string | null,
  recentDoneCountLast14Days: number,
  today: string,
  examName: string | null = null
): ExamReadinessResult {
  const actualAvgPerDay = Math.round((recentDoneCountLast14Days / 14) * 100) / 100

  if (!examStartDate) {
    return {
      examLinked: false,
      examName: null,
      examStartDate: null,
      daysLeft: null,
      topicsRemaining: remainingTopics,
      topicsPerDayNeeded: null,
      actualAvgPerDay,
      status: 'No exam linked',
    }
  }

  const [y1, m1, d1] = today.split('-').map(Number)
  const [y2, m2, d2] = examStartDate.split('-').map(Number)
  const diffMs = new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()
  const rawDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24))
  const daysLeft = Math.max(0, rawDays)

  if (remainingTopics <= 0) {
    return {
      examLinked: true,
      examName,
      examStartDate,
      daysLeft,
      topicsRemaining: 0,
      topicsPerDayNeeded: 0,
      actualAvgPerDay,
      status: 'On track',
    }
  }

  const divisor = Math.max(1, daysLeft)
  const topicsPerDayNeeded = Math.round((remainingTopics / divisor) * 10) / 10

  let status: ReadinessStatus = 'Behind'
  if (daysLeft === 0 && remainingTopics > 0) {
    status = 'Behind'
  } else if (actualAvgPerDay >= topicsPerDayNeeded) {
    status = 'On track'
  } else if (actualAvgPerDay >= topicsPerDayNeeded * 0.7) {
    status = 'Slightly behind'
  } else {
    status = 'Behind'
  }

  return {
    examLinked: true,
    examName,
    examStartDate,
    daysLeft,
    topicsRemaining: remainingTopics,
    topicsPerDayNeeded,
    actualAvgPerDay,
    status,
  }
}

export interface ProgressTimelinePoint {
  date: string
  daily_completed: number
  cumulative_done: number
}

/**
 * Builds a progress-over-time timeline based on topic_events, immune to future topic edits.
 */
export function buildProgressOverTime(
  events: Array<{ date: string; type: string }>,
  fromDate: string,
  toDate: string,
  initialCumulativeBefore: number = 0
): ProgressTimelinePoint[] {
  const dailyNet = new Map<string, number>()

  for (const e of events) {
    if (e.date < fromDate || e.date > toDate) continue
    const curr = dailyNet.get(e.date) ?? 0
    if (e.type === 'done') {
      dailyNet.set(e.date, curr + 1)
    } else if (e.type === 'undone') {
      dailyNet.set(e.date, curr - 1)
    }
  }

  let running = Math.max(0, initialCumulativeBefore)
  const result: ProgressTimelinePoint[] = []

  for (const d of dateRange(fromDate, toDate)) {
    const netChange = dailyNet.get(d) ?? 0
    running = Math.max(0, running + netChange)
    const dailyDone = Math.max(0, netChange)
    result.push({
      date: d,
      daily_completed: dailyDone,
      cumulative_done: running,
    })
  }

  return result
}
