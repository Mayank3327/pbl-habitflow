import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { Routine, Activity, Subject, TargetType } from '../types/api'
import { getRoutineIcon } from '../lib/icons'
import { RoutineModal } from '../components/routines/RoutineModal'
import { SubjectModal } from '../components/routines/SubjectModal'
import { ActivityDrawer } from '../components/routines/ActivityDrawer'
import { ConfirmModal } from '../components/ui/Modal'
import { SkeletonCard, SkeletonList } from '../components/ui/Skeleton'
import { EmptyState } from '../components/ui/EmptyState'
import { useToast } from '../components/ui/Toast'
import { WEEKDAY_LABELS, maskHasBit, pctStr } from '../lib/utils'
import {
  Plus,
  BookOpen,
  Tag,
  ChevronUp,
  ChevronDown,
  Edit2,
  Trash2,
  CheckCircle2,
  Clock,
  Hash,
  Info,
  Layers,
} from 'lucide-react'

export default function RoutinesPage() {
  const { routineId } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  // State
  const [routineModalOpen, setRoutineModalOpen] = useState(false)
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null)

  const [subjectModalOpen, setSubjectModalOpen] = useState(false)

  const [activityDrawerOpen, setActivityDrawerOpen] = useState(false)
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null)

  const [archiveRoutineId, setArchiveRoutineId] = useState<number | null>(null)
  const [archiveActivityId, setArchiveActivityId] = useState<number | null>(null)

  // 1. Fetch Routines
  const {
    data: routines = [],
    isLoading: loadingRoutines,
  } = useQuery<Routine[]>({
    queryKey: ['routines'],
    queryFn: () => api.get<Routine[]>('/routines'),
  })

  // 2. Fetch Subjects
  const {
    data: subjects = [],
  } = useQuery<Subject[]>({
    queryKey: ['subjects'],
    queryFn: () => api.get<Subject[]>('/subjects'),
  })

  // Selected routine
  const selectedRoutineId = routineId
    ? Number(routineId)
    : routines[0]?.id ?? null

  const selectedRoutine = routines.find((r: Routine) => r.id === selectedRoutineId) ?? routines[0]

  // 3. Fetch Activities for selected routine
  const {
    data: activities = [],
    isLoading: loadingActivities,
  } = useQuery<Activity[]>({
    queryKey: ['activities', selectedRoutine?.id],
    queryFn: () => api.get<Activity[]>(`/activities?routine_id=${selectedRoutine?.id}`),
    enabled: !!selectedRoutine?.id,
  })

  // Mutations
  const createRoutineMut = useMutation<Routine, Error, { name: string; color: string; icon: string }>({
    mutationFn: (data: { name: string; color: string; icon: string }) =>
      api.post<Routine>('/routines', data),
    onSuccess: (newR: Routine) => {
      queryClient.invalidateQueries({ queryKey: ['routines'] })
      toast('Routine created successfully', 'success')
      navigate(`/routines/${newR.id}`)
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  const updateRoutineMut = useMutation({
    mutationFn: ({ id, data }: { id: number; data: { name: string; color: string; icon: string } }) =>
      api.put(`/routines/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routines'] })
      toast('Routine updated successfully', 'success')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  const archiveRoutineMut = useMutation({
    mutationFn: (id: number) => api.delete(`/routines/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routines'] })
      queryClient.invalidateQueries({ queryKey: ['activities'] })
      toast('Routine archived. Historical logs are preserved.', 'info')
      navigate('/routines')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  const reorderRoutinesMut = useMutation({
    mutationFn: (orders: Array<{ id: number; sort_order: number }>) =>
      api.put('/routines/reorder', { orders }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['routines'] }),
  })

  const createActivityMut = useMutation({
    mutationFn: (data: Record<string, unknown>) => api.post('/activities', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activities'] })
      queryClient.invalidateQueries({ queryKey: ['routines'] })
      toast('Activity created starting from today', 'success')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  const updateActivityMut = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Record<string, unknown> }) =>
      api.put(`/activities/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activities'] })
      queryClient.invalidateQueries({ queryKey: ['routines'] })
      toast('Changes saved starting today. Past logs remain untouched.', 'success')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  const toggleActivityMut = useMutation({
    mutationFn: (id: number) => api.patch(`/activities/${id}/toggle`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activities'] })
      queryClient.invalidateQueries({ queryKey: ['routines'] })
      toast('Activity status updated from today', 'info')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  const archiveActivityMut = useMutation({
    mutationFn: (id: number) => api.delete(`/activities/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activities'] })
      queryClient.invalidateQueries({ queryKey: ['routines'] })
      toast('Activity archived. Past records stay in history.', 'info')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  // Subject Mutations
  const createSubjectMut = useMutation({
    mutationFn: (data: { name: string; color: string }) => api.post('/subjects', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subjects'] })
      toast('Subject created', 'success')
    },
  })

  const updateSubjectMut = useMutation({
    mutationFn: ({ id, data }: { id: number; data: { name: string; color: string } }) =>
      api.put(`/subjects/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subjects'] })
      queryClient.invalidateQueries({ queryKey: ['activities'] })
      toast('Subject updated', 'success')
    },
  })

  const deleteSubjectMut = useMutation({
    mutationFn: (id: number) => api.delete(`/subjects/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subjects'] })
      toast('Subject archived', 'info')
    },
  })

  // Reorder helper
  const moveRoutine = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1
    if (targetIdx < 0 || targetIdx >= routines.length) return
    const updated = [...routines]
    const temp = updated[index]
    updated[index] = updated[targetIdx]
    updated[targetIdx] = temp
    const orders = updated.map((r, i) => ({ id: r.id, sort_order: i + 1 }))
    reorderRoutinesMut.mutate(orders)
  }

  const selectedRoutineActivities = activities

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-surface-border">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight">Routines & Activities</h1>
          <p className="text-sm text-ink-muted">
            Configure habits, schedules, and subjects. Changes apply seamlessly from today forward.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubjectModalOpen(true)}
            className="btn-secondary text-xs sm:text-sm"
          >
            <Tag className="w-4 h-4 mr-1.5" />
            Subjects
          </button>
          <button
            onClick={() => {
              setEditingRoutine(null)
              setRoutineModalOpen(true)
            }}
            className="btn-primary text-xs sm:text-sm"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            New Routine
          </button>
        </div>
      </div>

      {/* Historical Accuracy Banner */}
      <div className="flex items-center gap-3 p-3.5 rounded-xl bg-violet-50/70 border border-violet-100 text-xs sm:text-sm text-violet-900 shadow-sm">
        <Info className="w-5 h-5 text-violet-600 shrink-0" />
        <p className="flex-1">
          <strong>Historical Accuracy Guaranteed:</strong> Edits and renames create dated versions starting today.
          Your past completion history, streaks, and heatmaps are never altered.
        </p>
      </div>

      {/* Main Grid: Routines List + Activities Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Routines List (4 cols) */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Your Routines ({routines.length})
            </h2>
          </div>

          {loadingRoutines ? (
            <SkeletonList rows={4} />
          ) : routines.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-8 h-8" />}
              title="No routines yet"
              description="Create your first routine (e.g. Morning, Classes, Night) to get started."
              action={
                <button onClick={() => setRoutineModalOpen(true)} className="btn-primary text-xs">
                  <Plus className="w-3.5 h-3.5 mr-1" /> Create Routine
                </button>
              }
            />
          ) : (
            <div className="space-y-2">
              {routines.map((r: Routine, idx: number) => {
                const IconComp = getRoutineIcon(r.icon)
                const isSelected = selectedRoutine?.id === r.id
                const completionPct = (r as { week_completion_pct?: number | null }).week_completion_pct

                return (
                  <div
                    key={r.id}
                    onClick={() => navigate(`/routines/${r.id}`)}
                    className={`card p-3.5 cursor-pointer transition-all flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'ring-2 ring-violet-500 bg-violet-50/30 shadow-card-hover'
                        : 'hover:border-violet-200'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white shadow-sm"
                        style={{ backgroundColor: r.color }}
                      >
                        <IconComp className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-ink truncate">{r.name}</h3>
                        <div className="flex items-center gap-2 text-xs text-ink-muted mt-0.5">
                          <span>{(r as { activity_count?: number }).activity_count ?? 0} activities</span>
                          <span>•</span>
                          <span className="font-medium text-violet-700">
                            {completionPct != null ? `${pctStr(completionPct)} this week` : 'No logs yet'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                      <div className="flex flex-col">
                        <button
                          onClick={() => moveRoutine(idx, 'up')}
                          disabled={idx === 0}
                          className="p-1 text-ink-faint hover:text-ink disabled:opacity-20"
                          title="Move up"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => moveRoutine(idx, 'down')}
                          disabled={idx === routines.length - 1}
                          className="p-1 text-ink-faint hover:text-ink disabled:opacity-20"
                          title="Move down"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        onClick={() => {
                          setEditingRoutine(r)
                          setRoutineModalOpen(true)
                        }}
                        className="p-1.5 rounded-lg text-ink-muted hover:text-violet-600 hover:bg-violet-50"
                        title="Edit routine"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => setArchiveRoutineId(r.id)}
                        className="p-1.5 rounded-lg text-ink-muted hover:text-rose-600 hover:bg-rose-50"
                        title="Archive routine"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right column: Activities of Selected Routine (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {selectedRoutine ? (
            <div className="card-lg p-5 sm:p-6 space-y-5">
              {/* Routine Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-surface-border">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0"
                    style={{ backgroundColor: selectedRoutine.color }}
                  >
                    {(() => {
                      const Icon = getRoutineIcon(selectedRoutine.icon)
                      return <Icon className="w-5 h-5" />
                    })()}
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-ink">{selectedRoutine.name}</h2>
                    <p className="text-xs text-ink-muted">
                      {selectedRoutineActivities.length} activities configured
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setEditingActivity(null)
                    setActivityDrawerOpen(true)
                  }}
                  className="btn-primary text-xs sm:text-sm self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4 mr-1.5" />
                  Add Activity
                </button>
              </div>

              {/* Activity List */}
              {loadingActivities ? (
                <div className="space-y-3">
                  <SkeletonCard />
                  <SkeletonCard />
                </div>
              ) : selectedRoutineActivities.length === 0 ? (
                <EmptyState
                  icon={<Layers className="w-8 h-8 text-violet-400" />}
                  title="No activities in this routine"
                  description="Add daily checks, study durations, or count targets to build your routine."
                  action={
                    <button
                      onClick={() => {
                        setEditingActivity(null)
                        setActivityDrawerOpen(true)
                      }}
                      className="btn-primary text-xs"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" /> Add First Activity
                    </button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {selectedRoutineActivities.map((act: Activity) => {
                    const isActive = act.is_active

                    return (
                      <div
                        key={act.id}
                        className={`p-4 rounded-xl border transition-all ${
                          isActive
                            ? 'bg-white border-surface-border shadow-card hover:border-violet-200'
                            : 'bg-surface-bg/70 border-dashed border-surface-border opacity-60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-sm font-semibold text-ink">{act.name}</h4>

                              {/* Subject Tag */}
                              {act.subject_name && (
                                <span
                                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium text-white shadow-xs"
                                  style={{ backgroundColor: act.subject_color || '#7C3AED' }}
                                >
                                  {act.subject_name}
                                </span>
                              )}

                              {/* Target Type Badge */}
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-surface-bg text-ink-muted border border-surface-border">
                                {act.target_type === 'check' && (
                                  <>
                                    <CheckCircle2 className="w-3 h-3 text-violet-600" />
                                    Check
                                  </>
                                )}
                                {act.target_type === 'duration' && (
                                  <>
                                    <Clock className="w-3 h-3 text-blue-600" />
                                    {act.target_value ?? 30} {act.target_unit || 'min'}
                                  </>
                                )}
                                {act.target_type === 'count' && (
                                  <>
                                    <Hash className="w-3 h-3 text-emerald-600" />
                                    {act.target_value} {act.target_unit || 'items'}
                                  </>
                                )}
                              </span>

                              {!isActive && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-gray-200 text-gray-700">
                                  Paused
                                </span>
                              )}
                            </div>

                            {act.description && (
                              <p className="text-xs text-ink-muted line-clamp-2">{act.description}</p>
                            )}

                              {/* Scheduled Weekdays & Time */}
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <div className="flex items-center gap-1">
                                  {WEEKDAY_LABELS.map((day: string, dIdx: number) => {
                                    const activeDay = maskHasBit(act.weekdays, dIdx)
                                    return (
                                      <span
                                        key={day}
                                        className={`w-6 h-5 flex items-center justify-center rounded text-[10px] font-semibold transition-colors ${
                                          activeDay
                                            ? 'bg-violet-100 text-violet-700'
                                            : 'bg-surface-bg text-ink-faint'
                                        }`}
                                      >
                                        {day[0]}
                                      </span>
                                    )
                                  })}
                                </div>
                                {act.start_time && act.end_time && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted bg-surface-bg px-2 py-0.5 rounded border border-surface-border">
                                    <Clock className="w-3 h-3 text-violet-500" />
                                    {act.start_time} to {act.end_time}
                                  </span>
                                )}
                              </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="flex items-center gap-1 shrink-0">
                            {/* Active Toggle Switch */}
                            <button
                              onClick={() => toggleActivityMut.mutate(act.id)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                                isActive
                                  ? 'bg-violet-50 text-violet-700 hover:bg-violet-100'
                                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                              }`}
                              title={isActive ? 'Pause activity from today' : 'Resume activity from today'}
                            >
                              {isActive ? 'Active' : 'Paused'}
                            </button>

                            <button
                              onClick={() => {
                                setEditingActivity(act)
                                setActivityDrawerOpen(true)
                              }}
                              className="p-1.5 rounded-lg text-ink-muted hover:text-violet-600 hover:bg-violet-50"
                              title="Edit activity"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => setArchiveActivityId(act.id)}
                              className="p-1.5 rounded-lg text-ink-muted hover:text-rose-600 hover:bg-rose-50"
                              title="Archive activity"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="card p-12 text-center text-ink-muted">
              Select or create a routine to manage its activities.
            </div>
          )}
        </div>
      </div>

      {/* Routine Modal (Add / Edit) */}
      <RoutineModal
        open={routineModalOpen}
        onClose={() => setRoutineModalOpen(false)}
        initialData={editingRoutine}
        onSave={async (data: { name: string; color: string; icon: string }) => {
          if (editingRoutine) {
            await updateRoutineMut.mutateAsync({ id: editingRoutine.id, data })
          } else {
            await createRoutineMut.mutateAsync(data)
          }
        }}
      />

      {/* Subject Modal */}
      <SubjectModal
        open={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        subjects={subjects}
        onCreate={async (data: { name: string; color: string }) => {
          await createSubjectMut.mutateAsync(data)
        }}
        onUpdate={async (id: number, data: { name: string; color: string }) => {
          await updateSubjectMut.mutateAsync({ id, data })
        }}
        onDelete={async (id: number) => {
          await deleteSubjectMut.mutateAsync(id)
        }}
      />

      {/* Activity Drawer (Add / Edit) */}
      <ActivityDrawer
        open={activityDrawerOpen}
        onClose={() => setActivityDrawerOpen(false)}
        routines={routines}
        subjects={subjects}
        initialData={editingActivity}
        defaultRoutineId={selectedRoutine?.id}
        onSave={async (data: {
          routine_id: number
          subject_id?: number | null
          name: string
          description?: string | null
          target_type: TargetType
          target_value?: number | null
          target_unit?: string | null
          weekdays: number
          start_time?: string | null
          end_time?: string | null
        }) => {
          if (editingActivity) {
            await updateActivityMut.mutateAsync({ id: editingActivity.id, data })
          } else {
            await createActivityMut.mutateAsync(data)
          }
        }}
      />

      {/* Archive Routine Confirmation */}
      <ConfirmModal
        open={archiveRoutineId !== null}
        onClose={() => setArchiveRoutineId(null)}
        onConfirm={() => {
          if (archiveRoutineId !== null) {
            archiveRoutineMut.mutate(archiveRoutineId)
          }
        }}
        title="Archive Routine"
        description="Are you sure you want to archive this routine? It will be removed from your active routines list. All past history, streak data, and completed logs will be preserved permanently."
        confirmLabel="Archive Routine"
        variant="danger"
      />

      {/* Archive Activity Confirmation */}
      <ConfirmModal
        open={archiveActivityId !== null}
        onClose={() => setArchiveActivityId(null)}
        onConfirm={() => {
          if (archiveActivityId !== null) {
            archiveActivityMut.mutate(archiveActivityId)
          }
        }}
        title="Archive Activity"
        description="Are you sure you want to archive this activity? It will no longer be scheduled for today or future dates. All your past streak contributions, completion logs, and heatmap records will remain completely intact."
        confirmLabel="Archive Activity"
        variant="danger"
      />
    </div>
  )
}
