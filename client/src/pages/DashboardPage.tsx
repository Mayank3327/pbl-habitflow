import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { DashboardData, DayItem, SubjectSyllabusSummary, TopicRecord } from '../types/api'
import { formatDate, pctStr, STATUS_STYLES } from '../lib/utils'
import { SkeletonCard, SkeletonList } from '../components/ui/Skeleton'
import { EmptyState } from '../components/ui/EmptyState'
import { useToast } from '../components/ui/Toast'
import { DurationModal } from '../components/today/DurationModal'
import {
  Zap,
  Trophy,
  Flame,
  CheckCircle2,
  Clock,
  Calendar,
  ArrowRight,
  TrendingUp,
  GraduationCap,
  Sparkles,
  BookOpen,
  RotateCw,
  ChevronRight,
} from 'lucide-react'

export default function DashboardPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { toast } = useToast()

  const [durationItem, setDurationItem] = useState<DayItem | null>(null)

  // Fetch Dashboard Data
  const {
    data: dash,
    isLoading,
  } = useQuery<DashboardData>({
    queryKey: ['dashboard'],
    queryFn: () => api.get<DashboardData>('/dashboard'),
  })

  // Quick complete mutation from dashboard checklist
  const setLogMut = useMutation({
    mutationFn: (data: {
      activity_id: number
      date: string
      status: 'completed' | 'skipped' | 'missed'
      minutes_actual?: number | null
      note?: string | null
    }) => api.post('/logs', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['day-log'] })
      queryClient.invalidateQueries({ queryKey: ['heatmap'] })
      queryClient.invalidateQueries({ queryKey: ['streaks'] })
      toast('Activity marked as completed! 🎯', 'success')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  // Starter pack mutation if user has no routines
  const starterMut = useMutation({
    mutationFn: () => api.post('/starter', {}),
    onSuccess: () => {
      queryClient.invalidateQueries()
      toast('Student starter pack loaded successfully!', 'success')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  // Fetch Subjects Syllabus summary
  const { data: syllabusData } = useQuery<{ subjects: SubjectSyllabusSummary[] }>({
    queryKey: ['syllabus-subjects'],
    queryFn: () => api.get<{ subjects: SubjectSyllabusSummary[] }>('/syllabus/subjects'),
  })

  // Fetch Revision Queue
  const { data: revQueueData } = useQuery<{ queue: TopicRecord[] }>({
    queryKey: ['syllabus-revision-queue'],
    queryFn: () => api.get<{ queue: TopicRecord[] }>('/syllabus/revision-queue'),
  })

  // Quick mark revised mutation from dashboard
  const reviseMut = useMutation({
    mutationFn: (topicId: number) => api.post(`/syllabus/topics/${topicId}/revise`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['syllabus-revision-queue'] })
      queryClient.invalidateQueries({ queryKey: ['syllabus-subjects'] })
      queryClient.invalidateQueries({ queryKey: ['syllabus-analytics'] })
      toast('Topic marked as revised! Next interval scheduled. 🧠', 'success')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  const todaySummary = dash?.day_summary
  const todayItems = todaySummary?.items ?? []
  const todayPct = todaySummary?.pct
  const streak = dash?.streak

  // Study hours progress
  const studyHours = dash?.study_hours_this_week ?? 0
  const weeklyGoal = dash?.weekly_goal_hours ?? 15
  const studyProgressPct = Math.min(100, Math.round((studyHours / weeklyGoal) * 100))

  // Syllabus metrics
  const subjects = syllabusData?.subjects ?? []
  const totalTopics = subjects.reduce((acc, s) => acc + s.total_topics, 0)
  const doneTopics = subjects.reduce((acc, s) => acc + s.done_topics, 0)
  const overallSyllabusPct = totalTopics > 0 ? Math.round((doneTopics / totalTopics) * 100) : 0

  // Subject with nearest exam
  const nearestExamSubject = useMemo(() => {
    const withExams = subjects.filter(
      (s) => s.exam_readiness && s.exam_readiness.examLinked && s.exam_readiness.daysLeft !== null && s.exam_readiness.daysLeft >= 0
    )
    if (withExams.length === 0) return null
    withExams.sort((a, b) => (a.exam_readiness.daysLeft ?? 999) - (b.exam_readiness.daysLeft ?? 999))
    return withExams[0]
  }, [subjects])

  const revisionQueue = revQueueData?.queue ?? []

  // Next exam countdown
  const nextExam = dash?.next_exam
  const examDaysLeft = useMemo(() => {
    if (!nextExam || !dash?.today) return null
    const [ty, tm, td] = dash.today.split('-').map(Number)
    const [sy, sm, sd] = nextExam.start_date.split('-').map(Number)
    const tDate = new Date(ty, tm - 1, td)
    const sDate = new Date(sy, sm - 1, sd)
    const diffDays = Math.ceil((sDate.getTime() - tDate.getTime()) / (1000 * 3600 * 24))
    return diffDays
  }, [nextExam, dash?.today])

  // Greeting based on time of day
  const greeting = useMemo(() => {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 17) return 'Good afternoon'
    return 'Good evening'
  }, [])

  if (isLoading) {
    return (
      <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
        <SkeletonCard lines={2} />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8"><SkeletonCard lines={6} /></div>
          <div className="lg:col-span-4"><SkeletonCard lines={6} /></div>
        </div>
      </div>
    )
  }

  // If user has zero scheduled items and no routines
  if (!dash || (todayItems.length === 0 && (!streak || streak.longest_streak === 0) && (!dash.recent_logs || dash.recent_logs.length === 0))) {
    return (
      <div className="p-4 md:p-8 max-w-4xl mx-auto py-16">
        <EmptyState
          icon={<BookOpen className="w-10 h-10 text-violet-500" />}
          title="Welcome to HabitFlow!"
          description="Your personal college student habit & routine tracker. Set up your study routines, track daily consistency, and crush your semester goals."
          action={
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <button
                onClick={() => starterMut.mutate()}
                disabled={starterMut.isPending}
                className="btn-primary"
              >
                <Sparkles className="w-4 h-4 mr-1.5" />
                {starterMut.isPending ? 'Setting up...' : 'Load Student Starter Pack'}
              </button>
              <Link to="/routines" className="btn-secondary">
                Build Custom Routines
              </Link>
            </div>
          }
        />
      </div>
    )
  }

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* ── Header & Greeting ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-surface-border">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight">
            {greeting}, {dash.display_name}! 👋
          </h1>
          <p className="text-sm text-ink-muted">
            {formatDate(dash.today, 'EEEE, MMMM d, yyyy')} • Let's keep your streak alive today.
          </p>
        </div>
        <Link to="/today" className="btn-primary self-start sm:self-auto text-xs sm:text-sm">
          Go to Today's Checklist
          <ArrowRight className="w-4 h-4 ml-1.5" />
        </Link>
      </div>

      {/* ── Four Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Daily Progress Ring */}
        <div className="card p-5 space-y-2 shadow-card hover:shadow-card-hover transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              Today's Progress
            </span>
            <span className="w-7 h-7 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>

          <div className="flex items-center gap-4 pt-1">
            <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-surface-border"
                  strokeWidth="3.5"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className="text-violet-500"
                  strokeDasharray={`${Math.round((todayPct ?? 0) * 100)}, 100`}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
              <span className="absolute text-xs font-bold text-ink">
                {todayPct != null ? `${Math.round(todayPct * 100)}%` : '—'}
              </span>
            </div>

            <div className="min-w-0">
              <div className="text-base font-bold text-ink">
                {todaySummary?.completed ?? 0} of {todaySummary?.scheduled ?? 0} done
              </div>
              <p className="text-xs text-ink-muted truncate">
                {todaySummary?.pending ?? 0} pending habits
              </p>
            </div>
          </div>
        </div>

        {/* 2. Current Streak */}
        <div className="card p-5 space-y-2 shadow-card hover:shadow-card-hover transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              Current Streak
            </span>
            <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Flame className="w-4 h-4" />
            </span>
          </div>

          <div className="pt-1">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-ink">{streak?.current_streak ?? 0}</span>
              <span className="text-sm font-semibold text-ink-muted">days</span>
            </div>
            <p className="text-xs text-ink-muted mt-1">
              {(streak?.current_streak ?? 0) >= 7
                ? '🔥 Impressive momentum! Keep it going.'
                : 'Complete habits at ≥60% to build your streak.'}
            </p>
          </div>
        </div>

        {/* 3. Longest Streak */}
        <div className="card p-5 space-y-2 shadow-card hover:shadow-card-hover transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              Best Streak
            </span>
            <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Trophy className="w-4 h-4" />
            </span>
          </div>

          <div className="pt-1">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-ink">{streak?.longest_streak ?? 0}</span>
              <span className="text-sm font-semibold text-ink-muted">days record</span>
            </div>
            <p className="text-xs text-ink-muted mt-1 truncate">
              {streak?.longest_start && streak?.longest_end
                ? `${formatDate(streak.longest_start, 'MMM d')} – ${formatDate(streak.longest_end, 'MMM d')}`
                : 'Personal best all-time'}
            </p>
          </div>
        </div>

        {/* 4. 30-Day Consistency */}
        <div className="card p-5 space-y-2 shadow-card hover:shadow-card-hover transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              30-Day Consistency
            </span>
            <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>

          <div className="pt-1">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-ink">
                {pctStr(dash.consistency_30)}
              </span>
              <span className="text-xs text-ink-muted">rate</span>
            </div>
            <p className="text-xs text-ink-muted mt-1">
              {dash.consistency_30 && dash.consistency_30 >= 0.7
                ? 'Strong academic consistency'
                : 'Habits completed / (completed + missed)'}
            </p>
          </div>
        </div>
      </div>

      {/* ── Three Small Syllabus Cards ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. Overall Syllabus Completion % */}
        <div className="card p-5 space-y-3 shadow-card hover:shadow-card-hover transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-violet-600" />
              Syllabus Completion
            </span>
            <Link to="/subjects" className="text-[11px] font-semibold text-violet-600 hover:text-violet-700 flex items-center">
              All Subjects <ArrowRight className="w-3 h-3 ml-0.5" />
            </Link>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-ink">{overallSyllabusPct}%</span>
                <span className="text-xs text-ink-muted">curriculum done</span>
              </div>
              <span className="text-xs font-medium text-ink-muted">
                {doneTopics} / {totalTopics} topics
              </span>
            </div>

            <div className="w-full h-2 rounded-full bg-surface-bg border border-surface-border overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-violet-500 to-indigo-600 rounded-full transition-all duration-500"
                style={{ width: `${overallSyllabusPct}%` }}
              />
            </div>

            <p className="text-[11px] text-ink-muted truncate">
              {subjects.length > 0
                ? `${subjects.length} enrolled subjects tracked`
                : 'No subjects created yet'}
            </p>
          </div>
        </div>

        {/* 2. "Revise Today" Count with the first few topics */}
        <div className="card p-5 space-y-3 shadow-card hover:shadow-card-hover transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider flex items-center gap-1.5">
              <RotateCw className="w-3.5 h-3.5 text-amber-600" />
              Revise Today
            </span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
              revisionQueue.length > 0
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-50 text-emerald-700'
            }`}>
              {revisionQueue.length} {revisionQueue.length === 1 ? 'due' : 'due'}
            </span>
          </div>

          {revisionQueue.length === 0 ? (
            <div className="py-2 space-y-1">
              <p className="text-xs font-medium text-ink">All caught up on revisions! 🎉</p>
              <p className="text-[11px] text-ink-muted">
                Spaced repetition prompts will appear at 1, 3, 7, and 21 day intervals.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="space-y-1.5 max-h-[85px] overflow-y-auto pr-0.5">
                {revisionQueue.slice(0, 2).map((top) => (
                  <div
                    key={top.id}
                    className="flex items-center justify-between gap-2 p-1.5 rounded-lg border border-surface-border bg-surface-bg/50 text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-1.5">
                      {top.subject_color && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: top.subject_color }}
                          title={top.subject_name}
                        />
                      )}
                      <span className="font-medium text-ink truncate text-[11px]">
                        {top.title}
                      </span>
                    </div>

                    <button
                      onClick={() => reviseMut.mutate(top.id)}
                      disabled={reviseMut.isPending}
                      className="px-2 py-0.5 rounded bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-bold shrink-0 transition-colors"
                      title="Mark as Revised today"
                    >
                      Revised
                    </button>
                  </div>
                ))}
              </div>

              {revisionQueue.length > 2 && (
                <Link
                  to="/subjects"
                  className="text-[11px] font-semibold text-violet-600 hover:text-violet-700 flex items-center justify-end"
                >
                  +{revisionQueue.length - 2} more due in Revision Queue <ChevronRight className="w-3 h-3 ml-0.5" />
                </Link>
              )}
            </div>
          )}
        </div>

        {/* 3. Subject with Nearest Exam & Readiness Status */}
        <div className="card p-5 space-y-3 shadow-card hover:shadow-card-hover transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-violet-600" />
              Nearest Exam Readiness
            </span>
            {nearestExamSubject && nearestExamSubject.exam_readiness.examLinked && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                nearestExamSubject.exam_readiness.status === 'On track'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : nearestExamSubject.exam_readiness.status === 'Slightly behind'
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}>
                {nearestExamSubject.exam_readiness.status}
              </span>
            )}
          </div>

          {nearestExamSubject && nearestExamSubject.exam_readiness.examLinked ? (
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-bold text-ink truncate max-w-[180px]">
                  {nearestExamSubject.name}
                </span>
                <span className="text-[11px] font-semibold text-amber-700">
                  {nearestExamSubject.exam_readiness.daysLeft != null && nearestExamSubject.exam_readiness.daysLeft >= 0
                    ? `${nearestExamSubject.exam_readiness.daysLeft} days left`
                    : 'Exam today'}
                </span>
              </div>

              <div className="text-xs text-ink-muted truncate">
                {nearestExamSubject.exam_readiness.examName}
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-surface-border text-[11px]">
                <span className="text-ink-muted">
                  <span className="font-bold text-ink">{nearestExamSubject.exam_readiness.topicsRemaining}</span> topics left
                </span>
                <span className="text-ink-muted">
                  Needed: <span className="font-semibold text-ink">{nearestExamSubject.exam_readiness.topicsPerDayNeeded ?? 0}/d</span>
                  {' '}(pace: {nearestExamSubject.exam_readiness.actualAvgPerDay}/d)
                </span>
              </div>
            </div>
          ) : (
            <div className="py-2 space-y-1">
              <p className="text-xs font-medium text-ink">No exam linked to subjects</p>
              <p className="text-[11px] text-ink-muted">
                Link a subject to an upcoming exam to see countdown & pace readiness.
              </p>
              <Link to="/subjects" className="text-[11px] font-semibold text-violet-600 hover:text-violet-700 inline-block pt-1">
                Configure Subjects &rarr;
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* ── Middle Row: Today's Checklist & Last 7 Days Progress ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Today's Checklist (7 cols) */}
        <div className="lg:col-span-7 card-lg p-5 sm:p-6 space-y-4 shadow-card">
          <div className="flex items-center justify-between pb-3 border-b border-surface-border">
            <div>
              <h2 className="text-base font-bold text-ink">Today's Habits</h2>
              <p className="text-xs text-ink-muted">
                {todaySummary?.completed ?? 0} completed • {todaySummary?.pending ?? 0} remaining
              </p>
            </div>
            <Link to="/today" className="text-xs font-semibold text-violet-600 hover:text-violet-700 flex items-center">
              Full View <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Link>
          </div>

          {todayItems.length === 0 ? (
            <p className="text-xs text-ink-muted py-6 text-center">No habits scheduled for today.</p>
          ) : (
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {todayItems.map((item) => {
                const isCompleted = item.status === 'completed'
                const isPending = item.status === 'pending'

                return (
                  <div
                    key={item.activity_id}
                    className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                      isCompleted ? 'bg-violet-50/40 border-violet-200' : 'bg-white border-surface-border hover:border-violet-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        onClick={() => {
                          if (isCompleted) return
                          if (item.target_type === 'duration') {
                            setDurationItem(item)
                          } else {
                            setLogMut.mutate({
                              activity_id: item.activity_id,
                              date: dash.today,
                              status: 'completed',
                            })
                          }
                        }}
                        disabled={isCompleted}
                        className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all shrink-0 ${
                          isCompleted
                            ? 'bg-violet-600 text-white'
                            : 'border-2 border-surface-border hover:border-violet-500 text-transparent hover:text-violet-300'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-medium truncate ${isCompleted ? 'line-through text-ink-muted' : 'text-ink'}`}>
                            {item.name}
                          </span>
                          {item.subject_name && (
                            <span
                              className="px-1.5 py-0.2 rounded-full text-[10px] font-medium text-white shrink-0"
                              style={{ backgroundColor: item.subject_color || '#7C3AED' }}
                            >
                              {item.subject_name}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-ink-muted block truncate">
                          {item.routine_name}
                        </span>
                      </div>
                    </div>

                    <span className={`chip capitalize text-[10px] shrink-0 ${STATUS_STYLES[item.status as keyof typeof STATUS_STYLES]?.chip || 'chip-pending'}`}>
                      {item.status}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Last 7 Days Progress (5 cols) */}
        <div className="lg:col-span-5 card-lg p-5 sm:p-6 space-y-4 shadow-card">
          <div className="flex items-center justify-between pb-3 border-b border-surface-border">
            <div>
              <h2 className="text-base font-bold text-ink">Last 7 Days Progress</h2>
              <p className="text-xs text-ink-muted">Daily completion performance</p>
            </div>
            <Link to="/consistency" className="text-xs font-semibold text-violet-600 hover:text-violet-700 flex items-center">
              Heatmap <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {dash.last_7_days.map((day) => {
              const pct = day.pct
              const pctVal = pct != null ? Math.round(pct * 100) : 0
              const isToday = day.date === dash.today

              return (
                <div key={day.date} className="flex items-center gap-3 text-xs">
                  <span className={`w-14 shrink-0 font-medium ${isToday ? 'text-violet-700 font-bold' : 'text-ink-muted'}`}>
                    {isToday ? 'Today' : formatDate(day.date, 'EEE, d')}
                  </span>

                  {/* Mini bar */}
                  <div className="flex-1 h-3 rounded-full bg-surface-bg border border-surface-border overflow-hidden flex">
                    {day.is_rest ? (
                      <div className="h-full w-full bg-gray-200" title="Rest Day" />
                    ) : (
                      <div
                        className={`h-full transition-all duration-300 ${day.is_good ? 'bg-violet-500' : 'bg-amber-400'}`}
                        style={{ width: `${pctVal}%` }}
                      />
                    )}
                  </div>

                  <span className="w-10 text-right font-semibold text-ink shrink-0">
                    {day.is_rest ? 'Rest' : `${pctVal}%`}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* ── Bottom Row: Study Hours vs Goal & Next Exam & Recent Activity ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
        {/* Study Hours Card */}
        <div className="card-lg p-5 space-y-3 shadow-card">
          <div className="flex items-center justify-between pb-2 border-b border-surface-border">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              Weekly Study Goal
            </span>
            <span className="w-7 h-7 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </span>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1">
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-bold text-ink">{studyHours.toFixed(1)}</span>
                <span className="text-xs text-ink-muted">/ {weeklyGoal}h goal</span>
              </div>
              <span className="text-xs font-bold text-violet-600">{studyProgressPct}%</span>
            </div>

            <div className="w-full h-3 rounded-full bg-surface-bg border border-surface-border overflow-hidden">
              <div
                className="h-full bg-violet-500 rounded-full transition-all duration-500"
                style={{ width: `${studyProgressPct}%` }}
              />
            </div>
            <p className="text-xs text-ink-muted mt-2">
              {studyHours >= weeklyGoal
                ? '🎉 Weekly target achieved! Great dedication.'
                : `${(weeklyGoal - studyHours).toFixed(1)} hours needed this week.`}
            </p>
          </div>
        </div>

        {/* Next Exam Countdown Card */}
        <div className="card-lg p-5 space-y-3 shadow-card">
          <div className="flex items-center justify-between pb-2 border-b border-surface-border">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              Exam Countdown
            </span>
            <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <GraduationCap className="w-4 h-4" />
            </span>
          </div>

          {nextExam ? (
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-ink">{nextExam.name}</h3>
              <p className="text-xs text-ink-muted">
                {formatDate(nextExam.start_date, 'MMM d')} – {formatDate(nextExam.end_date, 'MMM d, yyyy')}
              </p>
              <div className="pt-1">
                {examDaysLeft !== null && examDaysLeft > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    ⏳ Starts in {examDaysLeft} days
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                    ✍️ Exam in progress!
                  </span>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-ink-muted py-3">No upcoming exam periods scheduled.</p>
          )}
        </div>

        {/* Recent Activity Feed */}
        <div className="card-lg p-5 space-y-3 shadow-card md:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between pb-2 border-b border-surface-border">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              Recent Logs
            </span>
            <span className="w-7 h-7 rounded-lg bg-surface-bg text-ink-muted flex items-center justify-center">
              <Zap className="w-4 h-4" />
            </span>
          </div>

          {dash.recent_logs.length === 0 ? (
            <p className="text-xs text-ink-muted py-3">No logs recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1">
              {dash.recent_logs.slice(0, 5).map((log) => (
                <div key={log.id} className="flex items-center justify-between text-xs py-1 border-b border-surface-border/50 last:border-none">
                  <div className="min-w-0 pr-2">
                    <span className="font-medium text-ink truncate block">{log.activity_name}</span>
                    <span className="text-[10px] text-ink-muted">{formatDate(log.date, 'MMM d')} • {log.routine_name}</span>
                  </div>
                  <span className={`chip capitalize text-[9px] shrink-0 ${STATUS_STYLES[log.status as keyof typeof STATUS_STYLES]?.chip || 'chip-pending'}`}>
                    {log.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Duration Modal */}
      <DurationModal
        open={durationItem !== null}
        onClose={() => setDurationItem(null)}
        item={durationItem}
        onConfirm={async (minutes, note) => {
          if (!durationItem) return
          await setLogMut.mutateAsync({
            activity_id: durationItem.activity_id,
            date: dash.today,
            status: 'completed',
            minutes_actual: minutes,
            note,
          })
        }}
      />
    </div>
  )
}
