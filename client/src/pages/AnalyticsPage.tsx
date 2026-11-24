import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { formatDate, pctStr, formatMinutes } from '../lib/utils'
import { SkeletonCard } from '../components/ui/Skeleton'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ReferenceLine,
  CartesianGrid,
} from 'recharts'
import {
  BarChart3,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertCircle,
  XCircle,
  GraduationCap,
  Calendar,
  Layers,
  Award,
} from 'lucide-react'

interface ActivityConsistencyItem {
  activity_id: number
  name: string
  routine_name: string
  subject_name: string | null
  subject_color: string | null
  scheduled: number
  completed: number
  missed: number
  skipped: number
  consistency: number | null
}

interface AnalyticsApiResponse {
  from: string
  to: string
  range: string
  overall_consistency: number | null
  total_completed: number
  total_skipped: number
  total_missed: number
  total_scheduled: number
  total_study_hours: number
  weekly_goal_hours: number
  status_breakdown: Array<{ name: string; value: number; color: string }>
  daily_trend: Array<{ date: string; pct: number | null; rolling_avg: number | null }>
  dow_performance: Array<{ dow: number; label: string; pct: number | null }>
  routine_comparison: Array<{ routine_id: number; name: string; color: string; completed: number; scheduled: number; pct: number }>
  weekly_study_hours: Array<{ week_start: string; hours: number; goal: number }>
  study_hours_by_subject: Array<{ subject_id: number | null; subject_name: string | null; subject_color: string | null; hours: number }>
  activity_consistencies: ActivityConsistencyItem[]
  most_consistent: ActivityConsistencyItem[]
  least_consistent: ActivityConsistencyItem[]
  exam_comparison: {
    exam_days_count: number
    normal_days_count: number
    exam_consistency: number | null
    normal_consistency: number | null
    exam_weekly_study_hours: number
    normal_weekly_study_hours: number
  }
}

export default function AnalyticsPage() {
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'semester' | 'custom'>('30d')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')

  const queryParams = new URLSearchParams()
  queryParams.set('range', range)
  if (range === 'custom' && customFrom && customTo) {
    queryParams.set('from', customFrom)
    queryParams.set('to', customTo)
  }

  const { data: aData, isLoading } = useQuery<AnalyticsApiResponse>({
    queryKey: ['analytics', range, customFrom, customTo],
    queryFn: () => api.get<AnalyticsApiResponse>(`/analytics?${queryParams.toString()}`),
  })

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* ── Page Header & Range Switcher ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-surface-border">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight">Analytics & Insights</h1>
          <p className="text-sm text-ink-muted">
            Detailed performance trends, study hour distributions, and subject consistency.
          </p>
        </div>

        {/* Range Selector */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-surface-border p-0.5 bg-surface-bg text-xs">
            {(['7d', '30d', '90d', 'semester', 'custom'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 rounded-md font-medium transition-all capitalize ${
                  range === r
                    ? 'bg-white text-violet-700 font-bold shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {r === '7d' ? '7 Days' : r === '30d' ? '30 Days' : r === '90d' ? '90 Days' : r === 'semester' ? 'Semester' : 'Custom'}
              </button>
            ))}
          </div>

          {range === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                className="input py-1 text-xs w-32"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
              />
              <span className="text-ink-muted">to</span>
              <input
                type="date"
                className="input py-1 text-xs w-32"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>

      {isLoading || !aData ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <SkeletonCard lines={6} />
          <SkeletonCard lines={6} />
        </div>
      ) : (
        <>
          {/* ── Key Metrics Cards Row ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Overall Consistency */}
            <div className="card p-5 space-y-1 shadow-card">
              <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
                Completion Rate
              </span>
              <div className="flex items-baseline gap-2 pt-1">
                <span className="text-3xl font-bold text-violet-700">
                  {pctStr(aData.overall_consistency)}
                </span>
                <span className="text-xs text-ink-muted">consistency</span>
              </div>
              <p className="text-xs text-ink-muted">
                Completed / (Completed + Missed)
              </p>
            </div>

            {/* Total Study Hours */}
            <div className="card p-5 space-y-1 shadow-card">
              <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
                Total Study Time
              </span>
              <div className="flex items-baseline gap-2 pt-1">
                <span className="text-3xl font-bold text-blue-600">
                  {aData.total_study_hours.toFixed(1)}h
                </span>
                <span className="text-xs text-ink-muted">hours logged</span>
              </div>
              <p className="text-xs text-ink-muted">
                From duration habits across the period
              </p>
            </div>

            {/* Total Habits Completed */}
            <div className="card p-5 space-y-1 shadow-card">
              <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
                Completed Habits
              </span>
              <div className="flex items-baseline gap-2 pt-1">
                <span className="text-3xl font-bold text-emerald-600">
                  {aData.total_completed}
                </span>
                <span className="text-xs text-ink-muted">/ {aData.total_scheduled} scheduled</span>
              </div>
              <p className="text-xs text-ink-muted">
                {aData.total_skipped} skipped • {aData.total_missed} missed
              </p>
            </div>

            {/* Weekly Goal Progress */}
            <div className="card p-5 space-y-1 shadow-card">
              <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
                Weekly Target
              </span>
              <div className="flex items-baseline gap-2 pt-1">
                <span className="text-3xl font-bold text-ink">
                  {aData.weekly_goal_hours}h
                </span>
                <span className="text-xs text-ink-muted">goal / week</span>
              </div>
              <p className="text-xs text-ink-muted">
                Target study benchmark
              </p>
            </div>
          </div>

          {/* ── Trend Line & Status Donut ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Daily Trend Line with 7-Day Moving Average (8 cols) */}
            <div className="lg:col-span-8 card-lg p-5 sm:p-6 space-y-4 shadow-card">
              <div className="flex items-center justify-between pb-2 border-b border-surface-border">
                <div>
                  <h3 className="text-base font-bold text-ink">Daily Completion Trend</h3>
                  <p className="text-xs text-ink-muted">
                    Daily completion % (bars) with 7-day smoothed rolling average (line)
                  </p>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={aData.daily_trend.filter((d) => d.pct !== null)}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEAF3" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(d: string) => formatDate(d, 'MMM d')}
                      stroke="#A09BBF"
                      fontSize={11}
                      tickLine={false}
                    />
                    <YAxis stroke="#A09BBF" fontSize={11} domain={[0, 100]} tickLine={false} unit="%" />
                    <Tooltip
                      formatter={(val: number) => [`${val}%`, '']}
                      labelFormatter={(d: string) => formatDate(d, 'EEEE, MMM d, yyyy')}
                      contentStyle={{ backgroundColor: '#1B1730', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                    <Line
                      type="monotone"
                      dataKey="pct"
                      name="Daily Completion"
                      stroke="#DDD6FE"
                      strokeWidth={1.5}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="rolling_avg"
                      name="7-Day Moving Avg"
                      stroke="#7C3AED"
                      strokeWidth={2.5}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Status Donut Chart (4 cols) */}
            <div className="lg:col-span-4 card-lg p-5 sm:p-6 space-y-4 shadow-card">
              <div className="flex items-center justify-between pb-2 border-b border-surface-border">
                <h3 className="text-base font-bold text-ink">Habit Breakdown</h3>
              </div>

              <div className="h-64 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={aData.status_breakdown}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {aData.status_breakdown.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => [val, 'habits']}
                      contentStyle={{ backgroundColor: '#1B1730', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* ── Day of Week & Routine Performance ── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            {/* Day of Week Performance */}
            <div className="card-lg p-5 sm:p-6 space-y-4 shadow-card">
              <div className="pb-2 border-b border-surface-border">
                <h3 className="text-base font-bold text-ink">Day of Week Performance</h3>
                <p className="text-xs text-ink-muted">Average completion rate by weekday</p>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={aData.dow_performance}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEAF3" />
                    <XAxis dataKey="label" stroke="#A09BBF" fontSize={11} tickLine={false} />
                    <YAxis stroke="#A09BBF" fontSize={11} domain={[0, 100]} tickLine={false} unit="%" />
                    <Tooltip
                      formatter={(val: number) => [`${Math.round(val * 100)}%`, 'Average Rate']}
                      contentStyle={{ backgroundColor: '#1B1730', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                    />
                    <Bar
                      dataKey={(d: { pct: number | null }) => (d.pct != null ? Math.round(d.pct * 100) : 0)}
                      name="Completion %"
                      fill="#7C3AED"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Routine Comparison */}
            <div className="card-lg p-5 sm:p-6 space-y-4 shadow-card">
              <div className="pb-2 border-b border-surface-border">
                <h3 className="text-base font-bold text-ink">Routine Performance</h3>
                <p className="text-xs text-ink-muted">Completion rate across routines</p>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={aData.routine_comparison} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#ECEAF3" />
                    <XAxis type="number" domain={[0, 100]} stroke="#A09BBF" fontSize={11} tickLine={false} unit="%" />
                    <YAxis type="category" dataKey="name" stroke="#A09BBF" fontSize={10} width={100} tickLine={false} />
                    <Tooltip
                      formatter={(val: number) => [`${val}%`, 'Completion %']}
                      contentStyle={{ backgroundColor: '#1B1730', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                    />
                    <Bar dataKey="pct" radius={[0, 6, 6, 0]}>
                      {aData.routine_comparison.map((entry, index) => (
                        <Cell key={`cell-r-${index}`} fill={entry.color || '#7C3AED'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* ── Weekly Study Hours vs Goal & Subject Breakdown ── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            {/* Weekly Study Hours vs Goal */}
            <div className="card-lg p-5 sm:p-6 space-y-4 shadow-card">
              <div className="pb-2 border-b border-surface-border">
                <h3 className="text-base font-bold text-ink">Study Hours per Week</h3>
                <p className="text-xs text-ink-muted">
                  Actual duration studied vs {aData.weekly_goal_hours}h weekly goal
                </p>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={aData.weekly_study_hours}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEAF3" />
                    <XAxis
                      dataKey="week_start"
                      tickFormatter={(d: string) => formatDate(d, 'MMM d')}
                      stroke="#A09BBF"
                      fontSize={11}
                      tickLine={false}
                    />
                    <YAxis stroke="#A09BBF" fontSize={11} unit="h" tickLine={false} />
                    <Tooltip
                      formatter={(val: number) => [`${val.toFixed(1)} hours`, 'Studied']}
                      labelFormatter={(d: string) => `Week of ${formatDate(d, 'MMM d, yyyy')}`}
                      contentStyle={{ backgroundColor: '#1B1730', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                    />
                    <ReferenceLine y={aData.weekly_goal_hours} stroke="#F59E0B" strokeDasharray="4 4" label={{ value: 'Goal (15h)', fill: '#F59E0B', fontSize: 10, position: 'top' }} />
                    <Bar dataKey="hours" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Study Hours by Subject */}
            <div className="card-lg p-5 sm:p-6 space-y-4 shadow-card">
              <div className="pb-2 border-b border-surface-border">
                <h3 className="text-base font-bold text-ink">Study Hours by Subject</h3>
                <p className="text-xs text-ink-muted">Time allocation across your enrolled subjects</p>
              </div>

              <div className="h-56 w-full">
                {aData.study_hours_by_subject.length === 0 ? (
                  <p className="text-xs text-ink-muted py-16 text-center">No duration study hours logged.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={aData.study_hours_by_subject}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEAF3" />
                      <XAxis dataKey="subject_name" stroke="#A09BBF" fontSize={10} tickLine={false} />
                      <YAxis stroke="#A09BBF" fontSize={11} unit="h" tickLine={false} />
                      <Tooltip
                        formatter={(val: number) => [`${val.toFixed(1)} hours`, 'Time Studied']}
                        contentStyle={{ backgroundColor: '#1B1730', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                      />
                      <Bar dataKey="hours" radius={[6, 6, 0, 0]}>
                        {aData.study_hours_by_subject.map((entry, index) => (
                          <Cell key={`cell-s-${index}`} fill={entry.subject_color || '#7C3AED'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* ── Exam Period vs Normal Weeks Comparison Card ── */}
          <div className="card-lg p-5 sm:p-6 space-y-4 shadow-card bg-violet-50/20 border-violet-100">
            <div className="flex items-center gap-2 pb-2 border-b border-surface-border">
              <GraduationCap className="w-5 h-5 text-violet-600" />
              <div>
                <h3 className="text-base font-bold text-ink">Exam Period vs Normal Weeks Comparison</h3>
                <p className="text-xs text-ink-muted">
                  How your academic habits and study volume adapt during high-stakes exam crunch
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {/* Normal Weeks */}
              <div className="p-4 rounded-xl border border-surface-border bg-white space-y-2">
                <span className="text-xs font-bold text-ink-muted uppercase tracking-wider block">
                  Normal Academic Weeks
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-bold text-ink">
                    {aData.exam_comparison.normal_weekly_study_hours}h / week
                  </span>
                  <span className="text-xs font-semibold text-violet-700">
                    {pctStr(aData.exam_comparison.normal_consistency)} completion
                  </span>
                </div>
                <p className="text-xs text-ink-muted">
                  Balanced study distribution alongside regular sleep, fitness, and morning routines.
                </p>
              </div>

              {/* Exam Weeks */}
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-2">
                <span className="text-xs font-bold text-amber-900 uppercase tracking-wider block">
                  Exam Period Weeks
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-bold text-amber-950">
                    {aData.exam_comparison.exam_weekly_study_hours}h / week
                  </span>
                  <span className="text-xs font-semibold text-amber-800">
                    {pctStr(aData.exam_comparison.exam_consistency)} completion
                  </span>
                </div>
                <p className="text-xs text-ink-muted">
                  Study hours spike heavily on core subjects (DSA, Maths, Physics) while non-academic habits temporarily drop.
                </p>
              </div>
            </div>
          </div>

          {/* ── Per-Activity Consistency (Most & Least Consistent) ── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            {/* Most Consistent (Top 5) */}
            <div className="card-lg p-5 sm:p-6 space-y-3 shadow-card">
              <div className="flex items-center gap-2 pb-2 border-b border-surface-border">
                <Award className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-ink">Most Consistent Habits</h3>
                <span className="text-xs text-ink-muted ml-auto">(≥5 scheduled days)</span>
              </div>

              <div className="space-y-2">
                {aData.most_consistent.map((item, idx) => (
                  <div key={item.activity_id} className="flex items-center justify-between p-2.5 rounded-lg border border-surface-border bg-white text-xs">
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-700 font-bold flex items-center justify-center shrink-0 text-[10px]">
                        {idx + 1}
                      </span>
                      <div className="truncate">
                        <span className="font-semibold text-ink truncate block">{item.name}</span>
                        <span className="text-[10px] text-ink-muted">{item.routine_name}</span>
                      </div>
                    </div>
                    <span className="font-bold text-emerald-600 shrink-0 text-sm">
                      {pctStr(item.consistency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Least Consistent (Bottom 5) */}
            <div className="card-lg p-5 sm:p-6 space-y-3 shadow-card">
              <div className="flex items-center gap-2 pb-2 border-b border-surface-border">
                <AlertCircle className="w-4 h-4 text-rose-500" />
                <h3 className="text-sm font-bold text-ink">Needs Focus & Attention</h3>
                <span className="text-xs text-ink-muted ml-auto">(≥5 scheduled days)</span>
              </div>

              <div className="space-y-2">
                {aData.least_consistent.map((item, idx) => (
                  <div key={item.activity_id} className="flex items-center justify-between p-2.5 rounded-lg border border-surface-border bg-white text-xs">
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <span className="w-5 h-5 rounded-full bg-rose-50 text-rose-700 font-bold flex items-center justify-center shrink-0 text-[10px]">
                        {idx + 1}
                      </span>
                      <div className="truncate">
                        <span className="font-semibold text-ink truncate block">{item.name}</span>
                        <span className="text-[10px] text-ink-muted">{item.routine_name}</span>
                      </div>
                    </div>
                    <span className="font-bold text-rose-600 shrink-0 text-sm">
                      {pctStr(item.consistency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
