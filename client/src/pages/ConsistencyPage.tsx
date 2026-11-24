import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { StreakInfo, ExamPeriod, DaySummary } from '../types/api'
import { Heatmap, HeatmapDayData } from '../components/heatmap/Heatmap'
import { formatDate, pctStr, STATUS_STYLES } from '../lib/utils'
import { SkeletonCard } from '../components/ui/Skeleton'
import {
  Flame,
  Trophy,
  History,
  Calendar,
  CheckCircle2,
  Clock,
  ArrowRight,
  Coffee,
  XCircle,
  HelpCircle,
} from 'lucide-react'

interface HeatmapApiResponse {
  year: number
  from: string
  to: string
  days: HeatmapDayData[]
  exam_periods: ExamPeriod[]
}

interface DayLogResponse {
  date: string
  summary: DaySummary
  is_rest: boolean
  is_zero: boolean
  rest_note: string | null
}

export default function ConsistencyPage() {
  const navigate = useNavigate()

  const currentYear = new Date().getFullYear()
  const [selectedYear, setSelectedYear] = useState<number>(currentYear)
  const [viewMode, setViewMode] = useState<'full' | 'semester'>('full')
  const [selectedDayDate, setSelectedDayDate] = useState<string | null>(null)

  // 1. Fetch Streaks Info
  const { data: streaks, isLoading: loadingStreaks } = useQuery<StreakInfo>({
    queryKey: ['streaks'],
    queryFn: () => api.get<StreakInfo>('/streaks'),
  })

  // 2. Fetch Heatmap
  const { data: heatmapData, isLoading: loadingHeatmap } = useQuery<HeatmapApiResponse>({
    queryKey: ['heatmap', selectedYear, viewMode],
    queryFn: () => api.get<HeatmapApiResponse>(`/heatmap?year=${selectedYear}&semester=${viewMode}`),
  })

  // 3. Fetch Selected Day details (when clicked)
  const { data: selectedDayLog } = useQuery<DayLogResponse>({
    queryKey: ['day-log', selectedDayDate],
    queryFn: () => api.get<DayLogResponse>(`/logs/day/${selectedDayDate}`),
    enabled: !!selectedDayDate,
  })

  const todayStr = heatmapData?.to ?? `${currentYear}-12-31`

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-surface-border">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight">Consistency & Streaks</h1>
          <p className="text-sm text-ink-muted">
            Visualize your daily habit momentum and view full semester history.
          </p>
        </div>
      </div>

      {/* ── Streak Cards Row ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Current Streak */}
        <div className="card p-5 space-y-2 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              Current Streak
            </span>
            <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Flame className="w-5 h-5" />
            </span>
          </div>

          <div className="pt-1">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-ink">{streaks?.current_streak ?? 0}</span>
              <span className="text-sm font-semibold text-ink-muted">consecutive days</span>
            </div>
            <p className="text-xs text-ink-muted mt-1">
              Active days ≥60% completion extend your streak. Rest days skip safely.
            </p>
          </div>
        </div>

        {/* Longest Streak */}
        <div className="card p-5 space-y-2 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              Longest Streak Record
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Trophy className="w-5 h-5" />
            </span>
          </div>

          <div className="pt-1">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-ink">{streaks?.longest_streak ?? 0}</span>
              <span className="text-sm font-semibold text-ink-muted">days record</span>
            </div>
            <p className="text-xs text-ink-muted mt-1 truncate">
              {streaks?.longest_start && streaks?.longest_end
                ? `Achieved ${formatDate(streaks.longest_start, 'MMM d, yyyy')} to ${formatDate(streaks.longest_end, 'MMM d, yyyy')}`
                : 'Scans all history from the engine'}
            </p>
          </div>
        </div>

        {/* Past Streaks Count */}
        <div className="card p-5 space-y-2 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              Past Streak Runs
            </span>
            <span className="w-8 h-8 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
              <History className="w-5 h-5" />
            </span>
          </div>

          <div className="pt-1">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-ink">
                {streaks?.past_streaks?.length ?? 0}
              </span>
              <span className="text-sm font-semibold text-ink-muted">completed runs</span>
            </div>
            <p className="text-xs text-ink-muted mt-1">
              Total historical periods of consistent daily study.
            </p>
          </div>
        </div>
      </div>

      {/* ── Yearly Heatmap Card ── */}
      <div className="card-lg p-5 sm:p-6 space-y-4 shadow-card">
        {/* Heatmap Controls Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-surface-border">
          <div>
            <h2 className="text-base font-bold text-ink flex items-center gap-2">
              <Calendar className="w-4 h-4 text-violet-600" />
              Activity Heatmap
            </h2>
            <p className="text-xs text-ink-muted">
              Click any square to inspect that day's scheduled activities and completed logs.
            </p>
          </div>

          {/* Switcher & Year Dropdown */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {/* View Mode Toggle */}
            <div className="flex rounded-lg border border-surface-border p-0.5 bg-surface-bg text-xs">
              <button
                onClick={() => setViewMode('full')}
                className={`px-3 py-1 rounded-md font-medium transition-colors ${
                  viewMode === 'full'
                    ? 'bg-white text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Full Year
              </button>
              <button
                onClick={() => setViewMode('semester')}
                className={`px-3 py-1 rounded-md font-medium transition-colors ${
                  viewMode === 'semester'
                    ? 'bg-white text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                This Semester
              </button>
            </div>

            {/* Year selector */}
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="input py-1 text-xs w-24"
            >
              {[currentYear, currentYear - 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Heatmap Component */}
        {loadingHeatmap || !heatmapData ? (
          <SkeletonCard lines={6} />
        ) : (
          <Heatmap
            days={heatmapData.days}
            year={heatmapData.year}
            from={heatmapData.from}
            to={heatmapData.to}
            examPeriods={heatmapData.exam_periods}
            today={todayStr}
            selectedDate={selectedDayDate}
            onSelectDate={(d) => setSelectedDayDate(d)}
          />
        )}
      </div>

      {/* ── Day Detail Panel (when a day is clicked on heatmap) ── */}
      {selectedDayDate && selectedDayLog && (
        <div className="card-lg p-5 sm:p-6 space-y-4 shadow-card border-violet-200 bg-violet-50/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-surface-border">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-ink">
                  {formatDate(selectedDayDate, 'EEEE, MMMM d, yyyy')}
                </h3>
                {selectedDayLog.is_rest ? (
                  <span className="chip chip-pending text-[11px]">Rest Day</span>
                ) : selectedDayLog.is_zero ? (
                  <span className="chip chip-missed text-[11px]">Zero Day</span>
                ) : selectedDayLog.summary.is_good ? (
                  <span className="chip chip-completed text-[11px]">Good Day</span>
                ) : (
                  <span className="chip chip-skipped text-[11px]">Under Threshold</span>
                )}
              </div>
              <p className="text-xs text-ink-muted mt-0.5">
                {selectedDayLog.summary.completed} of {selectedDayLog.summary.scheduled} habits completed
                {selectedDayLog.summary.pct != null ? ` (${pctStr(selectedDayLog.summary.pct)})` : ''}
                {selectedDayLog.rest_note && ` • Note: ${selectedDayLog.rest_note}`}
              </p>
            </div>

            <button
              onClick={() => navigate('/today')}
              className="btn-secondary text-xs py-1.5 px-3 self-start sm:self-auto"
            >
              Open in Today View
              <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </button>
          </div>

          {/* Activities list for selected day */}
          <div className="space-y-2">
            {selectedDayLog.summary.items.length === 0 ? (
              <p className="text-xs text-ink-muted py-2">No habits scheduled for this date.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {selectedDayLog.summary.items.map((item) => (
                  <div
                    key={item.activity_id}
                    className="p-2.5 rounded-lg border border-surface-border bg-white flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="font-semibold text-ink truncate">{item.name}</div>
                      <div className="text-[11px] text-ink-muted truncate">
                        {item.routine_name}
                        {item.subject_name ? ` • ${item.subject_name}` : ''}
                        {item.minutes_actual ? ` (${item.minutes_actual}m studied)` : ''}
                      </div>
                    </div>
                    <span
                      className={`chip capitalize text-[10px] shrink-0 ${
                        STATUS_STYLES[item.status as keyof typeof STATUS_STYLES]?.chip || 'chip-pending'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Past Streaks Timeline History ── */}
      {streaks?.past_streaks && streaks.past_streaks.length > 0 && (
        <div className="card-lg p-5 sm:p-6 space-y-4 shadow-card">
          <h2 className="text-base font-bold text-ink flex items-center gap-2">
            <History className="w-4 h-4 text-violet-600" />
            Past Streak Runs History
          </h2>

          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {streaks.past_streaks.map((s, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3 rounded-xl border border-surface-border bg-white text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-lg bg-violet-50 text-violet-700 font-bold flex items-center justify-center shrink-0">
                    #{idx + 1}
                  </span>
                  <div>
                    <span className="font-semibold text-ink">
                      {formatDate(s.start, 'MMM d, yyyy')} to {formatDate(s.end, 'MMM d, yyyy')}
                    </span>
                    <span className="text-[11px] text-ink-muted block">
                      Maintained above streak threshold
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-sm font-bold text-violet-600">{s.length} days</span>
                  <span className="text-[10px] text-ink-muted block">run length</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
