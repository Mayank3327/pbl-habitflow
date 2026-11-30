import { useState, useMemo, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { DaySummary, DayItem, Routine } from '../types/api'
import { formatDate, pctStr, STATUS_STYLES } from '../lib/utils'
import { getRoutineIcon } from '../lib/icons'
import { useNow } from '../hooks/useNow'
import { getTimeState } from '../lib/timeState'
import { DurationModal } from '../components/today/DurationModal'
import { SkipModal } from '../components/today/SkipModal'
import { RestDayModal } from '../components/today/RestDayModal'
import { TickTopicPromptModal } from '../components/today/TickTopicPromptModal'
import { SkeletonCard, SkeletonList } from '../components/ui/Skeleton'
import { EmptyState } from '../components/ui/EmptyState'
import { useToast } from '../components/ui/Toast'
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  CheckCircle2,
  Clock,
  Hash,
  AlertCircle,
  XCircle,
  RotateCcw,
  Coffee,
  Sparkles,
  Info,
} from 'lucide-react'

interface DayApiResponse {
  date: string
  today: string
  summary: DaySummary
  is_rest: boolean
  is_zero: boolean
  is_future: boolean
  is_today: boolean
  rest_note: string | null
  threshold: number
}

// Local helper for date stepping
function stepDate(currentDateStr: string, deltaDays: number): string {
  const [y, m, d] = currentDateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + deltaDays)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
}

function getTodayString(): string {
  const dt = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
}

export default function TodayPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayString())

  const handleMidnight = useCallback((newToday: string) => {
    setSelectedDate((prev) => (prev === getTodayString() ? newToday : prev))
    queryClient.invalidateQueries({ queryKey: ['day-log'] })
  }, [queryClient])

  const { now, systemToday, mockTime } = useNow(handleMidnight)

  // Modals state
  const [durationItem, setDurationItem] = useState<DayItem | null>(null)
  const [skipItem, setSkipItem] = useState<DayItem | null>(null)
  const [restModalOpen, setRestModalOpen] = useState(false)
  const [topicPromptItem, setTopicPromptItem] = useState<DayItem | null>(null)

  // 1. Fetch Day Data
  const {
    data: dayData,
    isLoading,
  } = useQuery<DayApiResponse>({
    queryKey: ['day-log', selectedDate],
    queryFn: () => api.get<DayApiResponse>(`/logs/day/${selectedDate}`),
  })

  // 2. Fetch Active Routines (for icon & color lookups)
  const { data: routines = [] } = useQuery<Routine[]>({
    queryKey: ['routines'],
    queryFn: () => api.get<Routine[]>('/routines'),
  })

  const routineMap = useMemo(() => {
    const map = new Map<number, Routine>()
    routines.forEach((r) => map.set(r.id, r))
    return map
  }, [routines])

  // Log Mutations
  const setLogMut = useMutation({
    mutationFn: (data: {
      activity_id: number
      date: string
      status: 'completed' | 'skipped' | 'missed'
      minutes_actual?: number | null
      note?: string | null
    }) => api.post('/logs', data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['day-log', variables.date] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['heatmap'] })
      queryClient.invalidateQueries({ queryKey: ['streaks'] })
      toast(`Marked as ${variables.status}`, 'success')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  const resetLogMut = useMutation({
    mutationFn: ({ activityId, date }: { activityId: number; date: string }) =>
      api.delete(`/logs/${activityId}/${date}`),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['day-log', variables.date] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['heatmap'] })
      queryClient.invalidateQueries({ queryKey: ['streaks'] })
      toast('Activity status reset', 'info')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  const toggleRestMut = useMutation({
    mutationFn: ({ setAsRest, note }: { setAsRest: boolean; note?: string }) => {
      if (setAsRest) {
        return api.post('/rest-days', { date: selectedDate, note })
      } else {
        return api.delete(`/rest-days/${selectedDate}`)
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['day-log', selectedDate] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['heatmap'] })
      queryClient.invalidateQueries({ queryKey: ['streaks'] })
      toast(variables.setAsRest ? 'Marked day as Rest Day' : 'Unmarked Rest Day', 'info')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  // Group items by routine
  const groupedItems = useMemo(() => {
    if (!dayData?.summary?.items) return []
    const groups = new Map<number, { routineId: number; routineName: string; items: DayItem[] }>()

    dayData.summary.items.forEach((item) => {
      let group = groups.get(item.routine_id)
      if (!group) {
        group = { routineId: item.routine_id, routineName: item.routine_name, items: [] }
        groups.set(item.routine_id, group)
      }
      group.items.push(item)
    })

    return [...groups.values()]
  }, [dayData])

  const isFuture = selectedDate > systemToday
  const isToday = selectedDate === systemToday

  const handleComplete = async (item: DayItem) => {
    if (isFuture) return
    if (item.target_type === 'duration') {
      setDurationItem(item)
    } else {
      await setLogMut.mutateAsync({
        activity_id: item.activity_id,
        date: selectedDate,
        status: 'completed',
      })
      if (item.subject_id) {
        setTopicPromptItem(item)
      }
    }
  }

  const handleSkip = (item: DayItem) => {
    if (isFuture) return
    setSkipItem(item)
  }

  const handleMiss = (item: DayItem) => {
    if (isFuture) return
    setLogMut.mutate({
      activity_id: item.activity_id,
      date: selectedDate,
      status: 'missed',
    })
  }

  const handleReset = (item: DayItem) => {
    if (isFuture) return
    resetLogMut.mutate({
      activityId: item.activity_id,
      date: selectedDate,
    })
  }

  const summary = dayData?.summary
  const isRest = dayData?.is_rest
  const isZero = dayData?.is_zero
  const isGood = summary?.is_good

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-6">
      {/* ── Date Navigation Strip ── */}
      <div className="card p-3 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-card">
        {/* Prev / Next & Date Picker */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
          <button
            onClick={() => setSelectedDate((prev) => stepDate(prev, -1))}
            className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-bg border border-surface-border transition-colors"
            title="Previous day"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-violet-600 shrink-0" />
            <input
              type="date"
              className="text-sm font-semibold text-ink bg-transparent focus:outline-none cursor-pointer"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value)
              }}
            />
          </div>

          <button
            onClick={() => setSelectedDate((prev) => stepDate(prev, 1))}
            className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-bg border border-surface-border transition-colors"
            title="Next day"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Selected Date Header & Quick Jump */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <span className="text-sm font-semibold text-ink hidden md:inline">
            {formatDate(selectedDate, 'EEEE, MMMM d, yyyy')}
          </span>

          {!isToday && (
            <button
              onClick={() => setSelectedDate(systemToday)}
              className="btn-secondary text-xs py-1.5 px-3"
            >
              Jump to Today
            </button>
          )}

          <button
            onClick={() => setRestModalOpen(true)}
            className={`btn text-xs py-1.5 px-3 ${
              isRest
                ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                : 'btn-ghost border border-surface-border'
            }`}
          >
            <Coffee className="w-3.5 h-3.5 mr-1" />
            {isRest ? 'Rest Day Active' : 'Mark as Rest Day'}
          </button>
        </div>
      </div>

      {/* ── Status Banner (Future / Rest / Zero) ── */}
      {isFuture && (
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/70 text-blue-900 text-xs sm:text-sm">
          <Info className="w-4 h-4 shrink-0 text-blue-600" />
          <p>
            <strong>Future Date (Read-Only):</strong> Activities scheduled for this date are shown for planning. You can complete them once the day arrives.
          </p>
        </div>
      )}

      {isRest && (
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-gray-100 border border-gray-200 text-gray-800 text-xs sm:text-sm">
          <Coffee className="w-4 h-4 shrink-0 text-gray-600" />
          <div>
            <strong>Rest Day:</strong> Tracking is paused for today. This day skips harmlessly without affecting your streak.
            {dayData?.rest_note && (
              <span className="ml-1 text-ink-muted italic">("{dayData.rest_note}")</span>
            )}
          </div>
        </div>
      )}

      {isZero && !isRest && (
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm">
          <XCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <p>
            <strong>Zero Day:</strong> Habits were scheduled, but nothing was completed.
          </p>
        </div>
      )}

      {/* ── Mock Time Preview Banner (if active) ── */}
      {mockTime && (
        <div className="flex items-center justify-between p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              <strong>Preview time active:</strong> {mockTime} (simulated local time)
            </span>
          </div>
          <button
            onClick={() => {
              const url = new URL(window.location.href)
              url.searchParams.delete('mockTime')
              window.history.replaceState({}, '', url.toString())
              window.location.reload()
            }}
            className="text-amber-900 underline hover:no-underline font-medium ml-2"
          >
            Reset to real time
          </button>
        </div>
      )}

      {/* ── Grouped Activities List ── */}
      {isLoading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonList rows={4} />
        </div>
      ) : groupedItems.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="w-8 h-8 text-violet-400" />}
          title="No habits scheduled for this date"
          description={
            isRest
              ? 'Enjoy your rest day! Come back refreshed tomorrow.'
              : 'You have no active habits scheduled for this day.'
          }
        />
      ) : (
        <div className="space-y-5">
          {groupedItems.map((group) => {
            const routineConfig = routineMap.get(group.routineId)
            const RoutineIcon = getRoutineIcon(routineConfig?.icon || 'BookOpen')
            const routineColor = routineConfig?.color || '#7C3AED'

            return (
              <div key={group.routineId} className="card-lg p-4 sm:p-5 space-y-3 shadow-card">
                {/* Routine Group Header */}
                <div className="flex items-center gap-2.5 pb-2 border-b border-surface-border">
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs shrink-0"
                    style={{ backgroundColor: routineColor }}
                  >
                    <RoutineIcon className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-ink">{group.routineName}</h3>
                  <span className="text-xs text-ink-muted ml-auto">
                    {group.items.filter((i) => i.status === 'completed').length} / {group.items.length} done
                  </span>
                </div>

                {/* Routine Items */}
                <div className="space-y-2">
                  {group.items.map((item) => {
                    const status = item.status
                    const isCompleted = status === 'completed'
                    const isSkipped = status === 'skipped'
                    const isMissed = status === 'missed'
                    const isPending = status === 'pending'

                    const timeState = getTimeState({
                      now,
                      rowDate: selectedDate,
                      startTime: item.start_time,
                      endTime: item.end_time,
                      status: item.status,
                      today: systemToday,
                    })
                    const isTimed = timeState.phase !== 'none'

                    return (
                      <div
                        key={item.activity_id}
                        className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isTimed ? 'relative pl-5 sm:pl-5' : ''
                        } ${
                          isCompleted
                            ? 'bg-violet-50/40 border-violet-200'
                            : isSkipped
                            ? 'bg-amber-50/40 border-amber-200'
                            : isMissed
                            ? 'bg-rose-50/30 border-rose-200'
                            : 'bg-white border-surface-border'
                        }`}
                      >
                        {/* Slim 4px Vertical Progress Bar (Timed activities only) */}
                        {isTimed && (
                          <div
                            role="progressbar"
                            aria-valuenow={Math.round(timeState.progress * 100)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`Time elapsed for ${item.name}, ${Math.round(timeState.progress * 100)} percent`}
                            className="absolute left-2 top-[15%] bottom-[15%] w-[4px] rounded-full bg-[#ECEAF3] overflow-hidden pointer-events-none"
                          >
                            <div
                              className={`absolute left-0 right-0 bottom-0 rounded-full transition-all duration-500 ease-out motion-reduce:transition-none ${
                                timeState.phase === 'overdue'
                                  ? 'bg-amber-500'
                                  : timeState.phase === 'completed'
                                  ? 'bg-violet-600'
                                  : timeState.phase === 'ended'
                                  ? 'bg-gray-300'
                                  : 'bg-violet-600'
                              }`}
                              style={{ height: `${Math.round(timeState.progress * 100)}%` }}
                            />
                            {timeState.phase === 'in_progress' && timeState.progress > 0 && timeState.progress < 1 && (
                              <div
                                className="absolute left-0 right-0 h-[2px] bg-violet-300 rounded-full animate-pulse motion-reduce:animate-none"
                                style={{ bottom: `calc(${Math.round(timeState.progress * 100)}% - 1px)` }}
                              />
                            )}
                          </div>
                        )}
                        {/* Activity details */}
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-ink truncate">{item.name}</span>

                            {/* Subject tag */}
                            {item.subject_name && (
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium text-white shadow-xs"
                                style={{ backgroundColor: item.subject_color || '#7C3AED' }}
                              >
                                {item.subject_name}
                              </span>
                            )}

                            {/* Target badge */}
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-surface-bg text-ink-muted border border-surface-border">
                              {item.target_type === 'check' && (
                                <>
                                  <CheckCircle2 className="w-3 h-3 text-violet-600" />
                                  Check
                                </>
                              )}
                              {item.target_type === 'duration' && (
                                <>
                                  <Clock className="w-3 h-3 text-blue-600" />
                                  {item.target_value ?? 30} {item.target_unit || 'min'}
                                  {isCompleted && item.minutes_actual && (
                                    <span className="text-violet-700 font-bold ml-1">
                                      ({item.minutes_actual}m logged)
                                    </span>
                                  )}
                                </>
                              )}
                              {item.target_type === 'count' && (
                                <>
                                  <Hash className="w-3 h-3 text-emerald-600" />
                                  {item.target_value} {item.target_unit || 'items'}
                                </>
                              )}
                            </span>

                            {/* Time Window & Quiet Live State Label */}
                            {isTimed && (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium bg-surface-bg text-ink-muted border border-surface-border">
                                <Clock className="w-3 h-3 text-ink-muted shrink-0" />
                                <span>{item.start_time} to {item.end_time}</span>
                                {timeState.label && (
                                  <>
                                    <span className="text-ink-faint">•</span>
                                    <span
                                      className={`inline-flex items-center gap-1 ${
                                        timeState.phase === 'overdue'
                                          ? 'text-amber-700 font-semibold'
                                          : timeState.phase === 'in_progress'
                                          ? 'text-violet-700 font-semibold'
                                          : timeState.phase === 'completed'
                                          ? 'text-violet-600 font-medium'
                                          : 'text-ink-muted'
                                      }`}
                                    >
                                      {timeState.phase === 'in_progress' && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-violet-500 animate-ping motion-reduce:animate-none" />
                                      )}
                                      {timeState.label}
                                    </span>
                                  </>
                                )}
                              </span>
                            )}

                            {/* Status Chip */}
                            <span
                              className={`chip capitalize text-[10px] ${
                                STATUS_STYLES[status as keyof typeof STATUS_STYLES]?.chip || 'chip-pending'
                              }`}
                            >
                              {status}
                            </span>
                          </div>

                          {item.note && (
                            <p className="text-xs text-ink-muted italic">"{item.note}"</p>
                          )}
                        </div>

                        {/* Action buttons (Disabled on future dates) */}
                        <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
                          <button
                            onClick={() => handleComplete(item)}
                            disabled={isFuture}
                            className={`btn py-1.5 px-3 text-xs transition-all ${
                              isCompleted
                                ? 'bg-violet-600 text-white shadow-sm ring-2 ring-violet-300'
                                : 'bg-violet-50 text-violet-700 hover:bg-violet-100 disabled:opacity-40'
                            }`}
                            title="Complete activity"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                            {isCompleted ? 'Done' : 'Complete'}
                          </button>

                          <button
                            onClick={() => handleSkip(item)}
                            disabled={isFuture}
                            className={`btn py-1.5 px-2.5 text-xs transition-all ${
                              isSkipped
                                ? 'bg-amber-600 text-white shadow-sm'
                                : 'bg-amber-50 text-amber-700 hover:bg-amber-100 disabled:opacity-40'
                            }`}
                            title="Skip activity (excused)"
                          >
                            <AlertCircle className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleMiss(item)}
                            disabled={isFuture}
                            className={`btn py-1.5 px-2.5 text-xs transition-all ${
                              isMissed
                                ? 'bg-rose-600 text-white shadow-sm'
                                : 'bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-40'
                            }`}
                            title="Mark missed"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>

                          {!isPending && (
                            <button
                              onClick={() => handleReset(item)}
                              disabled={isFuture}
                              className="btn-ghost p-1.5 rounded-lg text-ink-faint hover:text-ink disabled:opacity-40"
                              title="Reset status"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ── Sticky Day Progress Footer ── */}
      {summary && (
        <div className="card-lg p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 bg-white/95 backdrop-blur-md border border-surface-border shadow-lg sticky bottom-4 z-20">
          <div className="flex items-center gap-4 w-full sm:w-auto">
            {/* Completion Percentage Ring */}
            <div className="flex items-center gap-3">
              <div className="relative w-12 h-12 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-surface-border"
                    strokeWidth="3.5"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <path
                    className={isGood ? 'text-violet-500' : 'text-amber-500'}
                    strokeDasharray={`${Math.round((summary.pct ?? 0) * 100)}, 100`}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <span className="absolute text-xs font-bold text-ink">
                  {summary.pct != null ? `${Math.round(summary.pct * 100)}%` : '—'}
                </span>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-ink">
                    {summary.pct != null ? `${pctStr(summary.pct)} Completed` : 'Rest Day'}
                  </span>
                  {isGood && (
                    <span className="chip chip-completed text-[10px]">Good Day</span>
                  )}
                  {isZero && !isRest && (
                    <span className="chip chip-missed text-[10px]">Zero Day</span>
                  )}
                  {isRest && (
                    <span className="chip chip-pending text-[10px]">Rest Day</span>
                  )}
                </div>
                <p className="text-xs text-ink-muted">
                  Streak threshold is {dayData?.threshold ?? 60}%
                </p>
              </div>
            </div>
          </div>

          {/* Counts Summary */}
          <div className="flex items-center gap-3 text-xs w-full sm:w-auto justify-around sm:justify-end">
            <div className="text-center sm:text-right">
              <span className="font-bold text-violet-600 block">{summary.completed}</span>
              <span className="text-ink-muted text-[10px]">Completed</span>
            </div>
            <div className="w-px h-6 bg-surface-border" />
            <div className="text-center sm:text-right">
              <span className="font-bold text-amber-600 block">{summary.skipped}</span>
              <span className="text-ink-muted text-[10px]">Skipped</span>
            </div>
            <div className="w-px h-6 bg-surface-border" />
            <div className="text-center sm:text-right">
              <span className="font-bold text-rose-600 block">{summary.missed}</span>
              <span className="text-ink-muted text-[10px]">Missed</span>
            </div>
            <div className="w-px h-6 bg-surface-border" />
            <div className="text-center sm:text-right">
              <span className="font-bold text-ink-muted block">{summary.pending}</span>
              <span className="text-ink-muted text-[10px]">Pending</span>
            </div>
          </div>
        </div>
      )}

      {/* Duration Confirmation Modal */}
      <DurationModal
        open={durationItem !== null}
        onClose={() => setDurationItem(null)}
        item={durationItem}
        onConfirm={async (minutes, note) => {
          if (!durationItem) return
          const item = durationItem
          await setLogMut.mutateAsync({
            activity_id: item.activity_id,
            date: selectedDate,
            status: 'completed',
            minutes_actual: minutes,
            note,
          })
          if (item.subject_id) {
            setTopicPromptItem(item)
          }
        }}
      />

      {/* Tick off Syllabus Topic Prompt Modal */}
      <TickTopicPromptModal
        open={topicPromptItem !== null}
        onClose={() => setTopicPromptItem(null)}
        subjectId={topicPromptItem?.subject_id ?? null}
        subjectName={topicPromptItem?.subject_name ?? null}
        activityName={topicPromptItem?.name ?? ''}
      />

      {/* Skip Modal */}
      <SkipModal
        open={skipItem !== null}
        onClose={() => setSkipItem(null)}
        item={skipItem}
        onConfirm={async (note) => {
          if (!skipItem) return
          await setLogMut.mutateAsync({
            activity_id: skipItem.activity_id,
            date: selectedDate,
            status: 'skipped',
            note,
          })
        }}
      />

      {/* Rest Day Modal */}
      <RestDayModal
        open={restModalOpen}
        onClose={() => setRestModalOpen(false)}
        date={selectedDate}
        isCurrentlyRest={!!isRest}
        currentNote={dayData?.rest_note}
        onToggle={async (setAsRest, note) => {
          await toggleRestMut.mutateAsync({ setAsRest, note })
        }}
      />
    </div>
  )
}
