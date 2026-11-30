// Shared TypeScript types mirroring the server API shapes

export type LogStatus = 'completed' | 'skipped' | 'missed'
export type DayState = 'rest' | 'zero' | 'active' | 'today' | 'future'
export type HeatmapLevel = 0 | 1 | 2 | 3 | 4  // 0=rest,1=zero,2=low,3=mid,4=high,5=top → mapped to colours
export type TargetType = 'check' | 'count' | 'duration'

export interface Routine {
  id: number
  name: string
  color: string
  icon: string
  sort_order: number
  archived_at: string | null
  created_at: string
}

export interface Subject {
  id: number
  name: string
  color: string
  archived_at: string | null
}

export interface Activity {
  id: number
  routine_id: number
  subject_id: number | null
  name: string
  description: string | null
  target_type: TargetType
  target_value: number | null
  target_unit: string | null
  weekdays: number  // bitmask: bit0=Mon,...,bit6=Sun
  start_time: string | null
  end_time: string | null
  is_active: boolean
  archived_at: string | null
  current_version_id: number
  routine_name: string
  subject_name: string | null
  subject_color: string | null
}

export interface ActivityVersion {
  id: number
  activity_id: number
  routine_id: number
  subject_id: number | null
  name: string
  description: string | null
  target_type: TargetType
  target_value: number | null
  target_unit: string | null
  weekdays: number
  start_time: string | null
  end_time: string | null
  valid_from: string
  valid_to: string | null
}

export interface Log {
  id: number
  activity_id: number
  version_id: number
  date: string
  status: LogStatus
  minutes_actual: number | null
  note: string | null
  activity_name: string
  routine_name: string
  subject_name: string | null
  logged_at: string
}

export interface DayItem {
  activity_id: number
  version_id: number
  name: string
  routine_id: number
  routine_name: string
  subject_id: number | null
  subject_name: string | null
  subject_color: string | null
  target_type: TargetType
  target_value: number | null
  target_unit: string | null
  start_time: string | null
  end_time: string | null
  status: LogStatus | 'pending'
  minutes_actual: number | null
  note: string | null
}

export interface DaySummary {
  date: string
  state: DayState
  scheduled: number
  completed: number
  skipped: number
  missed: number
  pending: number
  pct: number | null   // null for rest/future
  heatmap_level: number  // 0-5
  is_good: boolean
  is_rest: boolean
  items: DayItem[]
}

export interface ExamPeriod {
  id: number
  name: string
  start_date: string
  end_date: string
  archived_at: string | null
}

export interface RestDay {
  date: string
  note: string | null
}

export interface Settings {
  display_name: string
  streak_threshold: number
  week_start: number  // 0=Sun, 1=Mon
  weekly_goal_hours: number
  semester_start: string | null
  semester_end: string | null
}

export interface StreakInfo {
  current_streak: number
  longest_streak: number
  longest_start: string | null
  longest_end: string | null
  past_streaks: Array<{ start: string; end: string; length: number }>
}

export interface DashboardData {
  today: string
  display_name: string
  day_summary: DaySummary
  streak: StreakInfo
  consistency_30: number | null
  last_7_days: DaySummary[]
  study_hours_this_week: number
  weekly_goal_hours: number
  next_exam: ExamPeriod | null
  recent_logs: Log[]
}

// ── Syllabus & Subjects Types ────────────────────────────────────────────────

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

export interface TopicResource {
  id: number
  topic_id: number
  title: string
  url: string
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
  progress: {
    total: number
    done: number
    pct: number
  }
}

export interface SubjectDetailData {
  subject: Subject & { sort_order: number }
  modules: ModuleRecord[]
  progress: {
    total: number
    done: number
    pct: number
    weighted_total?: number
    weighted_done?: number
  }
  total_hours: number
  week_hours: number
  exam_readiness: ExamReadinessResult
  weakest_topics: TopicRecord[]
  progress_timeline: Array<{
    date: string
    daily_completed: number
    cumulative_done: number
  }>
}

export interface SyllabusAnalyticsData {
  completion_by_subject: Array<{
    id: number
    name: string
    color: string
    total: number
    done: number
    pct: number
  }>
  avg_confidence_by_subject: Array<{
    id: number
    name: string
    color: string
    avg_confidence: number | null
  }>
  topics_completed_per_week: Array<{
    week_label: string
    start: string
    end: string
    count: number
  }>
  revision_completion_rate: number
}

