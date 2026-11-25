import { useState, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { SubjectDetailData, ModuleRecord, TopicRecord } from '../types/api'
import {
  ArrowLeft,
  Plus,
  FileText,
  Clock,
  Calendar,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Check,
  RotateCcw,
  Edit2,
  Trash2,
  ArrowUpDown,
  Star,
  ExternalLink,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { Skeleton } from '../components/ui/Skeleton'
import { EmptyState } from '../components/ui/EmptyState'
import { Modal } from '../components/ui/Modal'
import { useToast } from '../components/ui/Toast'
import { BulkAddModal } from '../components/subjects/BulkAddModal'
import { ModuleEditModal } from '../components/subjects/ModuleEditModal'
import { TopicSidePanel } from '../components/subjects/TopicSidePanel'

export default function SubjectDetailPage() {
  const { subjectId } = useParams<{ subjectId: string }>()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [showArchived, setShowArchived] = useState(false)
  const [collapsedModules, setCollapsedModules] = useState<Record<number, boolean>>({})
  const [reorderModulesMode, setReorderModulesMode] = useState(false)

  // Modals & Panels state
  const [moduleModalOpen, setModuleModalOpen] = useState(false)
  const [editingModule, setEditingModule] = useState<ModuleRecord | null>(null)
  const [bulkModalOpen, setBulkModalOpen] = useState(false)
  const [bulkTargetModuleId, setBulkTargetModuleId] = useState<number | null>(null)
  const [selectedTopic, setSelectedTopic] = useState<TopicRecord | null>(null)
  const [archiveTarget, setArchiveTarget] = useState<{ type: 'module' | 'topic'; id: number; title: string } | null>(null)

  // Inline topic inputs state per module: moduleId -> current string
  const [inlineTopicInputs, setInlineTopicInputs] = useState<Record<number, string>>({})
  const inlineInputRefs = useRef<Record<number, HTMLInputElement | null>>({})

  const { data, isLoading, error, refetch } = useQuery<SubjectDetailData>({
    queryKey: ['syllabus-subject', subjectId, showArchived],
    queryFn: () => api.get<SubjectDetailData>(`/syllabus/subjects/${subjectId}?show_archived=${showArchived}`),
    enabled: Boolean(subjectId),
  })

  // ── Mutations ──────────────────────────────────────────────────────────────

  const toggleTopicMutation = useMutation({
    mutationFn: ({ topicId, isDone }: { topicId: number; isDone: boolean }) =>
      api.post<TopicRecord>(`/syllabus/topics/${topicId}/toggle`, { is_done: isDone }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['syllabus-subject', subjectId] })
      queryClient.invalidateQueries({ queryKey: ['syllabus-subjects'] })
      if (updated.is_done) {
        toast(`Completed "${updated.title}"! Revision scheduled for tomorrow.`, 'success')
      }
    },
    onError: (err: unknown) => {
      toast((err as Error).message || 'Failed to update topic', 'error')
    },
  })

  const bulkStatusMutation = useMutation({
    mutationFn: ({ moduleId, isDone }: { moduleId: number; isDone: boolean }) =>
      api.post(`/syllabus/modules/${moduleId}/bulk-status`, { is_done: isDone }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['syllabus-subject', subjectId] })
      queryClient.invalidateQueries({ queryKey: ['syllabus-subjects'] })
      toast(variables.isDone ? 'Marked entire module as completed' : 'Reset module topics', 'info')
    },
    onError: (err: unknown) => {
      toast((err as Error).message || 'Failed to update module', 'error')
    },
  })

  const inlineAddTopicMutation = useMutation({
    mutationFn: ({ moduleId, title }: { moduleId: number; title: string }) =>
      api.post<TopicRecord>(`/syllabus/modules/${moduleId}/topics`, { title: title.trim() }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['syllabus-subject', subjectId] })
      queryClient.invalidateQueries({ queryKey: ['syllabus-subjects'] })
      setInlineTopicInputs((prev) => ({ ...prev, [variables.moduleId]: '' }))
      // Keep focus on input for rapid sequential entry
      inlineInputRefs.current[variables.moduleId]?.focus()
    },
    onError: (err: unknown) => {
      toast((err as Error).message || 'Failed to add topic', 'error')
    },
  })

  const archiveMutation = useMutation({
    mutationFn: ({ type, id }: { type: 'module' | 'topic'; id: number }) =>
      api.delete(type === 'module' ? `/syllabus/modules/${id}` : `/syllabus/topics/${id}`),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['syllabus-subject', subjectId] })
      queryClient.invalidateQueries({ queryKey: ['syllabus-subjects'] })
      toast(`${variables.type === 'module' ? 'Module' : 'Topic'} archived (history preserved)`, 'info')
      setArchiveTarget(null)
    },
    onError: (err: unknown) => {
      toast((err as Error).message || 'Failed to archive item', 'error')
    },
  })

  const reorderModulesMutation = useMutation({
    mutationFn: (newOrderIds: number[]) =>
      api.post(`/syllabus/subjects/${subjectId}/modules/reorder`, { module_ids: newOrderIds }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['syllabus-subject', subjectId] })
      toast('Module order updated', 'success')
    },
    onError: (err: unknown) => {
      toast((err as Error).message || 'Failed to reorder modules', 'error')
    },
  })

  const reorderTopicsMutation = useMutation({
    mutationFn: ({ moduleId, topicIds }: { moduleId: number; topicIds: number[] }) =>
      api.post(`/syllabus/modules/${moduleId}/topics/reorder`, { topic_ids: topicIds }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['syllabus-subject', subjectId] })
      toast('Topic order updated', 'success')
    },
    onError: (err: unknown) => {
      toast((err as Error).message || 'Failed to reorder topics', 'error')
    },
  })

  // ── Handlers ───────────────────────────────────────────────────────────────

  const toggleCollapse = (modId: number) => {
    setCollapsedModules((prev) => ({ ...prev, [modId]: !prev[modId] }))
  }

  const handleInlineKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, moduleId: number) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      const val = inlineTopicInputs[moduleId]?.trim()
      if (val) {
        inlineAddTopicMutation.mutate({ moduleId, title: val })
      }
    }
  }

  const moveModule = (index: number, direction: 'up' | 'down') => {
    if (!data?.modules) return
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= data.modules.length) return

    const newOrder = [...data.modules]
    const temp = newOrder[index]
    newOrder[index] = newOrder[targetIndex]
    newOrder[targetIndex] = temp

    reorderModulesMutation.mutate(newOrder.map((m) => m.id))
  }

  const moveTopic = (module: ModuleRecord, index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= module.topics.length) return

    const newTopics = [...module.topics]
    const temp = newTopics[index]
    newTopics[index] = newTopics[targetIndex]
    newTopics[targetIndex] = temp

    reorderTopicsMutation.mutate({
      moduleId: module.id,
      topicIds: newTopics.map((t) => t.id),
    })
  }

  const handleSaveModule = async (title: string, targetDate: string | null) => {
    if (editingModule) {
      await api.put(`/syllabus/modules/${editingModule.id}`, { title, target_date: targetDate })
      toast('Module updated', 'success')
    } else {
      await api.post(`/syllabus/subjects/${subjectId}/modules`, { title, target_date: targetDate })
      toast('Module created', 'success')
    }
    queryClient.invalidateQueries({ queryKey: ['syllabus-subject', subjectId] })
  }

  const handleBulkSubmit = async (text: string, priority?: 'low' | 'medium' | 'high') => {
    if (bulkTargetModuleId) {
      await api.post(`/syllabus/modules/${bulkTargetModuleId}/topics/bulk`, { text, priority })
      toast('Topics added to module', 'success')
    } else {
      await api.post(`/syllabus/subjects/${subjectId}/modules/bulk`, { text })
      toast('Modules added to subject', 'success')
    }
    queryClient.invalidateQueries({ queryKey: ['syllabus-subject', subjectId] })
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="p-4 md:p-6 space-y-6 max-w-6xl mx-auto">
        <div className="flex items-center gap-3">
          <Skeleton className="w-8 h-8 rounded-lg" />
          <Skeleton className="w-48 h-7 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="p-6 max-w-xl mx-auto text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-ink">Subject Not Found</h2>
        <p className="text-sm text-ink-muted">
          Could not find subject details or the subject might have been archived.
        </p>
        <Link to="/subjects" className="btn btn-primary inline-flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" />
          Back to Subjects
        </Link>
      </div>
    )
  }

  const { subject, modules, progress, total_hours, week_hours, exam_readiness, weakest_topics, progress_timeline } = data

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-6xl mx-auto">
      {/* Breadcrumb & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/subjects"
            className="p-2 rounded-lg border border-surface-border hover:bg-surface-border/40 transition-colors text-ink-muted hover:text-ink"
            title="Back to Subjects"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="flex items-center gap-2.5">
            <span
              className="w-4 h-4 rounded-full shrink-0"
              style={{ backgroundColor: subject.color }}
            />
            <h1 className="text-2xl font-bold text-ink tracking-tight">{subject.name}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {modules.length > 1 && (
            <button
              onClick={() => setReorderModulesMode(!reorderModulesMode)}
              className={`btn ${reorderModulesMode ? 'btn-primary' : 'btn-secondary'} text-xs flex items-center gap-1.5`}
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              {reorderModulesMode ? 'Done Reordering' : 'Reorder Modules'}
            </button>
          )}

          <button
            onClick={() => {
              setBulkTargetModuleId(null)
              setBulkModalOpen(true)
            }}
            className="btn btn-secondary text-xs flex items-center gap-1.5"
            title="Paste multiple module names in one action"
          >
            <FileText className="w-3.5 h-3.5 text-violet-500" />
            Paste Modules
          </button>

          <button
            onClick={() => {
              setEditingModule(null)
              setModuleModalOpen(true)
            }}
            className="btn btn-primary text-xs flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add Module
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-ink-muted font-medium">Syllabus Completion</p>
            <p className="text-2xl font-bold text-ink mt-0.5">{progress.pct}%</p>
            <p className="text-[11px] text-ink-faint">
              {progress.done} of {progress.total} topics completed
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center font-bold text-sm">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-ink-muted font-medium">Study Time</p>
            <p className="text-2xl font-bold text-ink mt-0.5">{total_hours}h</p>
            <p className="text-[11px] text-ink-faint">{week_hours}h logged this week</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-ink-muted font-medium">Curriculum Units</p>
            <p className="text-2xl font-bold text-ink mt-0.5">{modules.length}</p>
            <p className="text-[11px] text-ink-faint">Modules in syllabus</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>
        </div>

        <div className="card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-ink-muted font-medium">Exam Readiness</p>
            <p className="text-sm font-bold text-ink mt-1 flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  exam_readiness.status === 'On track'
                    ? 'bg-emerald-500'
                    : exam_readiness.status === 'Slightly behind'
                    ? 'bg-amber-500'
                    : exam_readiness.status === 'Behind'
                    ? 'bg-rose-500'
                    : 'bg-zinc-400'
                }`}
              />
              {exam_readiness.status}
            </p>
            <p className="text-[11px] text-ink-faint">
              {exam_readiness.daysLeft !== null
                ? `${exam_readiness.daysLeft}d left (${exam_readiness.topicsPerDayNeeded ?? 0}/day needed)`
                : 'No exam linked'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <Calendar className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Progress Over Time & Weakest Topics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Progress Timeline Chart */}
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-violet-600" />
                Syllabus Progress Over Time
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Cumulative topics ticked off over the past 60 days
              </p>
            </div>
            <span className="text-xs font-semibold text-violet-700 bg-violet-50 px-2.5 py-1 rounded-full border border-violet-100">
              {progress.done} Total Mastered
            </span>
          </div>

          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={progress_timeline} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEAF3" />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={{ stroke: '#ECEAF3' }}
                  tick={{ fontSize: 10, fill: '#6B6785' }}
                  tickFormatter={(val: string) => val.slice(5)}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={{ stroke: '#ECEAF3' }}
                  tick={{ fontSize: 10, fill: '#6B6785' }}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const pt = payload[0].payload as { date: string; cumulative_done: number; daily_completed: number }
                    return (
                      <div className="bg-surface-card p-2 rounded-lg border border-surface-border shadow-md text-xs">
                        <p className="font-semibold text-ink">{pt.date}</p>
                        <p className="text-violet-600">{pt.cumulative_done} topics completed</p>
                        {pt.daily_completed > 0 && (
                          <p className="text-ink-muted text-[11px]">+{pt.daily_completed} on this day</p>
                        )}
                      </div>
                    )
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="cumulative_done"
                  stroke={subject.color ?? '#7C3AED'}
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 1 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Weakest Topics (Low Confidence) */}
        <div className="card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-bold text-ink">Priority Topics for Review</h2>
            </div>
            <p className="text-xs text-ink-muted mb-3">
              Topics rated with 1–2 star confidence needing revision
            </p>

            <div className="space-y-2">
              {weakest_topics.slice(0, 4).map((t) => (
                <div
                  key={t.id}
                  onClick={() => setSelectedTopic(t)}
                  className="p-2.5 rounded-lg border border-amber-100 bg-amber-50/40 hover:bg-amber-50 cursor-pointer transition-colors"
                >
                  <p className="text-xs font-semibold text-ink truncate">{t.title}</p>
                  <div className="flex items-center justify-between text-[11px] text-ink-muted mt-1">
                    <span className="truncate">{t.module_title}</span>
                    <div className="flex items-center text-amber-500 shrink-0">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-2.5 h-2.5 ${
                            i < t.confidence ? 'fill-amber-400' : 'text-zinc-200 fill-zinc-200'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              ))}

              {weakest_topics.length === 0 && (
                <p className="text-xs text-ink-muted italic py-6 text-center">
                  Great job! No topics are currently flagged with low confidence.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Options Bar */}
      <div className="flex items-center justify-between text-xs text-ink-muted px-1">
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="rounded border-surface-border text-violet-600 focus:ring-violet-500"
          />
          <span>Show archived modules & topics</span>
        </label>
      </div>

      {/* Modules List */}
      <div className="space-y-4">
        {modules.length === 0 ? (
          <div className="card p-12 text-center">
            <EmptyState
              icon={<BookOpen className="w-8 h-8" />}
              title="No modules in this subject yet"
              description="Add units or chapters, or paste a complete syllabus outline to start ticking off topics."
              action={
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => {
                      setEditingModule(null)
                      setModuleModalOpen(true)
                    }}
                    className="btn btn-primary text-xs"
                  >
                    + Add First Module
                  </button>
                  <button
                    onClick={() => {
                      setBulkTargetModuleId(null)
                      setBulkModalOpen(true)
                    }}
                    className="btn btn-secondary text-xs"
                  >
                    Paste Outline
                  </button>
                </div>
              }
            />
          </div>
        ) : (
          modules.map((m, mIndex) => {
            const isCollapsed = Boolean(collapsedModules[m.id])
            const isArchived = Boolean(m.archived_at)

            return (
              <div
                key={m.id}
                className={`card overflow-hidden transition-all duration-200 border border-surface-border ${
                  isArchived ? 'opacity-60 bg-surface-card/60' : ''
                }`}
              >
                {/* Module Header Bar */}
                <div className="p-4 bg-surface-card flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-surface-border/60">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {reorderModulesMode ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => moveModule(mIndex, 'up')}
                          disabled={mIndex === 0}
                          className="p-1 rounded text-ink-muted hover:text-ink disabled:opacity-30"
                        >
                          <ChevronUp className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => moveModule(mIndex, 'down')}
                          disabled={mIndex === modules.length - 1}
                          className="p-1 rounded text-ink-muted hover:text-ink disabled:opacity-30"
                        >
                          <ChevronDown className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => toggleCollapse(m.id)}
                        className="p-1 text-ink-muted hover:text-ink transition-colors"
                        title={isCollapsed ? 'Expand module' : 'Collapse module'}
                      >
                        {isCollapsed ? (
                          <ChevronDown className="w-5 h-5" />
                        ) : (
                          <ChevronUp className="w-5 h-5" />
                        )}
                      </button>
                    )}

                    <div className="min-w-0 flex-1 cursor-pointer" onClick={() => toggleCollapse(m.id)}>
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-bold text-ink truncate tracking-tight">{m.title}</h2>
                        {isArchived && (
                          <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-medium">
                            Archived
                          </span>
                        )}
                        {m.target_date && (
                          <span className="text-[10px] text-violet-700 bg-violet-50 px-2 py-0.5 rounded-full font-medium inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            Target: {m.target_date}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        {m.progress.done} of {m.progress.total} topics done ({m.progress.pct}%)
                      </p>
                    </div>
                  </div>

                  {/* Progress bar & Quick Actions */}
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="w-28 bg-surface-border/60 rounded-full h-2 overflow-hidden hidden sm:block">
                      <div
                        className="bg-violet-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${m.progress.pct}%` }}
                      />
                    </div>

                    <div className="flex items-center gap-1 text-xs">
                      <button
                        onClick={() => bulkStatusMutation.mutate({ moduleId: m.id, isDone: true })}
                        className="p-1.5 text-ink-muted hover:text-emerald-600 rounded-lg hover:bg-emerald-50 transition-colors"
                        title="Mark entire module completed"
                      >
                        <Check className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => bulkStatusMutation.mutate({ moduleId: m.id, isDone: false })}
                        className="p-1.5 text-ink-muted hover:text-amber-600 rounded-lg hover:bg-amber-50 transition-colors"
                        title="Reset module topics to pending"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => {
                          setBulkTargetModuleId(m.id)
                          setBulkModalOpen(true)
                        }}
                        className="p-1.5 text-ink-muted hover:text-violet-600 rounded-lg hover:bg-violet-50 transition-colors"
                        title="Paste a list of topics into this module"
                      >
                        <FileText className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => {
                          setEditingModule(m)
                          setModuleModalOpen(true)
                        }}
                        className="p-1.5 text-ink-muted hover:text-ink rounded-lg hover:bg-surface-border/40 transition-colors"
                        title="Edit module"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      {!isArchived && (
                        <button
                          onClick={() => setArchiveTarget({ type: 'module', id: m.id, title: m.title })}
                          className="p-1.5 text-ink-muted hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                          title="Archive module"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Topics Container (Collapsible) */}
                <AnimatePresence>
                  {!isCollapsed && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="p-4 space-y-2 bg-surface-card/40">
                        {m.topics.length === 0 ? (
                          <p className="text-xs text-ink-muted italic py-2 text-center">
                            No topics in this module yet. Add one below or paste a list!
                          </p>
                        ) : (
                          m.topics.map((t, tIndex) => {
                            const isTopicArchived = Boolean(t.archived_at)
                            const isDone = t.is_done === 1

                            return (
                              <div
                                key={t.id}
                                className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border transition-all ${
                                  isDone
                                    ? 'bg-violet-50/40 border-violet-100 text-ink-muted'
                                    : 'bg-surface-card border-surface-border text-ink hover:border-violet-200'
                                } ${isTopicArchived ? 'opacity-50' : ''}`}
                              >
                                {/* Checkbox & Title */}
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <motion.button
                                    whileTap={{ scale: 0.85 }}
                                    role="checkbox"
                                    aria-checked={isDone}
                                    aria-label={isDone ? `Mark "${t.title}" as pending` : `Mark "${t.title}" as completed`}
                                    onClick={() => toggleTopicMutation.mutate({ topicId: t.id, isDone: !isDone })}
                                    className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors shrink-0 ${
                                      isDone
                                        ? 'bg-violet-600 border-violet-600 text-white check-pop'
                                        : 'border-surface-border hover:border-violet-400 bg-white'
                                    }`}
                                    title={isDone ? 'Mark topic as pending' : 'Mark topic as completed'}
                                  >
                                    {isDone && <Check className="w-3.5 h-3.5" />}
                                  </motion.button>

                                  <div
                                    className="min-w-0 flex-1 cursor-pointer"
                                    onClick={() => setSelectedTopic(t)}
                                  >
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`text-xs font-medium truncate ${
                                          isDone ? 'line-through text-ink-muted' : 'text-ink'
                                        }`}
                                      >
                                        {t.title}
                                      </span>

                                      {/* Priority Pill */}
                                      <span
                                        className={`text-[10px] px-1.5 py-0.2 rounded font-medium uppercase shrink-0 ${
                                          t.priority === 'high'
                                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                            : t.priority === 'low'
                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                                        }`}
                                      >
                                        {t.priority}
                                      </span>

                                      {(t.resource_count ?? 0) > 0 && (
                                        <span className="text-[10px] text-violet-600 bg-violet-50 px-1.5 py-0.2 rounded font-medium flex items-center gap-0.5">
                                          <ExternalLink className="w-2.5 h-2.5" />
                                          {t.resource_count}
                                        </span>
                                      )}
                                    </div>

                                    {t.notes && (
                                      <p className="text-[11px] text-ink-muted truncate mt-0.5">{t.notes}</p>
                                    )}
                                  </div>
                                </div>

                                {/* Badges & Topic Actions */}
                                <div className="flex items-center gap-2 shrink-0 text-xs">
                                  {/* Star Confidence */}
                                  <div
                                    className="hidden sm:flex items-center gap-0.5 text-amber-400 cursor-pointer"
                                    onClick={() => setSelectedTopic(t)}
                                    title={`Confidence: ${t.confidence}/5 (Click to edit)`}
                                  >
                                    {Array.from({ length: 5 }).map((_, i) => (
                                      <Star
                                        key={i}
                                        className={`w-3 h-3 ${
                                          i < t.confidence ? 'fill-amber-400' : 'text-zinc-200 fill-zinc-200'
                                        }`}
                                      />
                                    ))}
                                  </div>

                                  {/* Revision indicator */}
                                  {t.next_revision_date && isDone && (
                                    <span className="hidden md:inline-flex text-[10px] bg-purple-50 text-purple-700 px-2 py-0.5 rounded-full font-medium">
                                      Revise: {t.next_revision_date}
                                    </span>
                                  )}

                                  {/* Edit Details Button */}
                                  <button
                                    onClick={() => setSelectedTopic(t)}
                                    className="p-1 text-ink-faint hover:text-ink transition-colors"
                                    title="Edit topic details, notes & links"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Reorder controls inside module */}
                                  <div className="flex items-center">
                                    <button
                                      onClick={() => moveTopic(m, tIndex, 'up')}
                                      disabled={tIndex === 0}
                                      className="p-1 text-ink-faint hover:text-ink disabled:opacity-20"
                                      title="Move topic up"
                                    >
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => moveTopic(m, tIndex, 'down')}
                                      disabled={tIndex === m.topics.length - 1}
                                      className="p-1 text-ink-faint hover:text-ink disabled:opacity-20"
                                      title="Move topic down"
                                    >
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    </button>
                                  </div>

                                  {!isTopicArchived && (
                                    <button
                                      onClick={() => setArchiveTarget({ type: 'topic', id: t.id, title: t.title })}
                                      className="p-1 text-ink-faint hover:text-rose-600 transition-colors"
                                      title="Archive topic"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            )
                          })
                        )}

                        {/* Inline Quick-Add Topic Input */}
                        <div className="pt-2 flex items-center gap-2">
                          <input
                            ref={(el) => {
                              inlineInputRefs.current[m.id] = el
                            }}
                            type="text"
                            className="input py-1.5 text-xs flex-1 bg-white"
                            placeholder="Type a topic and press Enter..."
                            aria-label={`Add new topic to ${m.title}`}
                            value={inlineTopicInputs[m.id] ?? ''}
                            onChange={(e) =>
                              setInlineTopicInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                            }
                            onKeyDown={(e) => handleInlineKeyDown(e, m.id)}
                          />
                          <button
                            onClick={() => {
                              const val = inlineTopicInputs[m.id]?.trim()
                              if (val) inlineAddTopicMutation.mutate({ moduleId: m.id, title: val })
                            }}
                            disabled={!inlineTopicInputs[m.id]?.trim()}
                            className="btn btn-primary text-xs py-1.5 px-3 shrink-0"
                            aria-label={`Add topic to ${m.title}`}
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })
        )}
      </div>

      {/* Module Add / Edit Modal */}
      <ModuleEditModal
        open={moduleModalOpen}
        onClose={() => {
          setModuleModalOpen(false)
          setEditingModule(null)
        }}
        module={editingModule}
        onSubmit={handleSaveModule}
      />

      {/* Bulk Paste Modal */}
      <BulkAddModal
        open={bulkModalOpen}
        onClose={() => {
          setBulkModalOpen(false)
          setBulkTargetModuleId(null)
        }}
        mode={bulkTargetModuleId ? 'topics' : 'modules'}
        title={bulkTargetModuleId ? 'Paste List of Topics' : 'Paste List of Modules'}
        subtitle={
          bulkTargetModuleId
            ? 'Paste topics (one per line) to create them instantly in this module.'
            : 'Paste module names (one per line) to create your syllabus structure in one go.'
        }
        onSubmit={handleBulkSubmit}
      />

      {/* Topic Side Panel */}
      <TopicSidePanel
        open={Boolean(selectedTopic)}
        onClose={() => setSelectedTopic(null)}
        topic={selectedTopic}
        onUpdate={() => refetch()}
      />

      {/* Archive Confirmation Modal */}
      <Modal
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title={`Archive ${archiveTarget?.type === 'module' ? 'Module' : 'Topic'}`}
      >
        <div className="space-y-4">
          <p className="text-sm text-ink">
            Are you sure you want to archive <strong>"{archiveTarget?.title}"</strong>?
          </p>

          <div className="p-3 text-xs bg-amber-50 text-amber-800 rounded-xl border border-amber-200">
            <strong>Historical Accuracy Guaranteed:</strong>
            <p className="mt-1">
              Archiving hides this item from your active syllabus, but all past completion records, study hours, and timeline events remain 100% intact.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              className="btn btn-secondary text-xs"
              onClick={() => setArchiveTarget(null)}
              disabled={archiveMutation.isPending}
            >
              Cancel
            </button>
            <button
              className="btn bg-rose-600 hover:bg-rose-700 text-white text-xs"
              onClick={() => archiveTarget && archiveMutation.mutate({ type: archiveTarget.type, id: archiveTarget.id })}
              disabled={archiveMutation.isPending}
            >
              {archiveMutation.isPending ? 'Archiving...' : 'Archive'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
