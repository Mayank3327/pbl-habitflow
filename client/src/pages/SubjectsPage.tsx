import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { SubjectSyllabusSummary, TopicRecord } from '../types/api'
import {
  Plus,
  Search,
  BookOpen,
  Clock,
  Calendar,
  CheckCircle2,
  Edit2,
  Trash2,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  Archive,
  RefreshCw,
  Filter,
  Sparkles,
  Check,
  Star,
  Repeat,
} from 'lucide-react'
import { Skeleton } from '../components/ui/Skeleton'
import { EmptyState } from '../components/ui/EmptyState'
import { Modal } from '../components/ui/Modal'
import { useToast } from '../components/ui/Toast'
import { SubjectEditModal } from '../components/subjects/SubjectEditModal'
import { TopicSearchModal } from '../components/subjects/TopicSearchModal'
import { TopicSidePanel } from '../components/subjects/TopicSidePanel'

export default function SubjectsPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [activeTab, setActiveTab] = useState<'subjects' | 'revise'>('subjects')
  const [search, setSearch] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [reorderMode, setReorderMode] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [searchModalOpen, setSearchModalOpen] = useState(false)
  const [selectedTopic, setSelectedTopic] = useState<TopicRecord | null>(null)
  const [editingSubject, setEditingSubject] = useState<SubjectSyllabusSummary | null>(null)
  const [archiveTarget, setArchiveTarget] = useState<SubjectSyllabusSummary | null>(null)

  // 1. Fetch Subjects
  const { data, isLoading, refetch } = useQuery<{ subjects: SubjectSyllabusSummary[] }>({
    queryKey: ['syllabus-subjects', showArchived],
    queryFn: () => api.get<{ subjects: SubjectSyllabusSummary[] }>(`/syllabus/subjects?show_archived=${showArchived}`),
  })

  // 2. Fetch Revision Queue
  const { data: revisionData, refetch: refetchRevision } = useQuery<{ queue: TopicRecord[]; count: number }>({
    queryKey: ['syllabus-revision-queue'],
    queryFn: () => api.get<{ queue: TopicRecord[]; count: number }>('/syllabus/revision-queue'),
  })

  const subjects = data?.subjects ?? []
  const revisionQueue = revisionData?.queue ?? []

  // Filter subjects by search
  const filteredSubjects = subjects.filter((s) =>
    s.name.toLowerCase().includes(search.toLowerCase().trim())
  )

  // Reorder mutation
  const reorderMutation = useMutation({
    mutationFn: (newOrderIds: number[]) => api.post('/subjects/reorder', { subject_ids: newOrderIds }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['syllabus-subjects'] })
      toast('Subject order updated', 'success')
    },
    onError: (err: unknown) => {
      toast((err as Error).message || 'Failed to reorder subjects', 'error')
    },
  })

  // Archive mutation
  const archiveMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/subjects/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['syllabus-subjects'] })
      toast('Subject archived (historical records preserved)', 'success')
      setArchiveTarget(null)
    },
    onError: (err: unknown) => {
      toast((err as Error).message || 'Failed to archive subject', 'error')
    },
  })

  // Mark revised mutation
  const markRevisedMutation = useMutation({
    mutationFn: (topicId: number) => api.post<TopicRecord>(`/syllabus/topics/${topicId}/revised`, {}),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['syllabus-revision-queue'] })
      queryClient.invalidateQueries({ queryKey: ['syllabus-subjects'] })
      if (updated.next_revision_date) {
        toast(`Marked revised! Next review scheduled for ${updated.next_revision_date}`, 'success')
      } else {
        toast('All 4 spaced revision cycles completed! Topic mastered.', 'success')
      }
    },
    onError: (err: unknown) => {
      toast((err as Error).message || 'Failed to mark revised', 'error')
    },
  })

  // Starter syllabus mutation
  const starterMutation = useMutation({
    mutationFn: () => api.post('/syllabus/starter', {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['syllabus-subjects'] })
      queryClient.invalidateQueries({ queryKey: ['syllabus-revision-queue'] })
      toast('Created starter Data Structures & Algorithms syllabus!', 'success')
    },
    onError: (err: unknown) => {
      toast((err as Error).message || 'Failed to create starter syllabus', 'error')
    },
  })

  const moveSubject = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= subjects.length) return

    const newItems = [...subjects]
    const temp = newItems[index]
    newItems[index] = newItems[targetIndex]
    newItems[targetIndex] = temp

    reorderMutation.mutate(newItems.map((s) => s.id))
  }

  const getReadinessBadge = (readiness: SubjectSyllabusSummary['exam_readiness']) => {
    switch (readiness.status) {
      case 'On track':
        return {
          bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          dot: 'bg-emerald-500',
          label: 'On Track',
        }
      case 'Slightly behind':
        return {
          bg: 'bg-amber-50 text-amber-700 border-amber-200',
          dot: 'bg-amber-500',
          label: 'Slightly Behind',
        }
      case 'Behind':
        return {
          bg: 'bg-rose-50 text-rose-700 border-rose-200',
          dot: 'bg-rose-500',
          label: 'Behind',
        }
      default:
        return {
          bg: 'bg-slate-50 text-slate-600 border-slate-200',
          dot: 'bg-slate-400',
          label: 'No Exam Linked',
        }
    }
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight">Subjects & Syllabus</h1>
          <p className="text-xs md:text-sm text-ink-muted mt-0.5">
            Track syllabus modules, topic completion, study time, and spaced revision
          </p>
        </div>

        <div className="flex items-center gap-2">
          {subjects.length > 1 && activeTab === 'subjects' && (
            <button
              onClick={() => setReorderMode(!reorderMode)}
              className={`btn ${reorderMode ? 'btn-primary' : 'btn-secondary'} flex items-center gap-1.5 text-xs`}
              title="Toggle reordering mode"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              {reorderMode ? 'Done Reordering' : 'Reorder'}
            </button>
          )}

          <button
            onClick={() => {
              setEditingSubject(null)
              setModalOpen(true)
            }}
            className="btn btn-primary flex items-center gap-1.5 text-xs shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add Subject
          </button>
        </div>
      </div>

      {/* Navigation Tabs (All Subjects vs Revise Today) */}
      <div className="flex items-center gap-2 border-b border-surface-border">
        <button
          onClick={() => setActiveTab('subjects')}
          className={`pb-2.5 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors ${
            activeTab === 'subjects'
              ? 'border-violet-600 text-violet-700'
              : 'border-transparent text-ink-muted hover:text-ink'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          All Subjects ({subjects.length})
        </button>

        <button
          onClick={() => setActiveTab('revise')}
          className={`pb-2.5 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors ${
            activeTab === 'revise'
              ? 'border-violet-600 text-violet-700'
              : 'border-transparent text-ink-muted hover:text-ink'
          }`}
        >
          <Repeat className="w-4 h-4" />
          Revise Today
          {revisionQueue.length > 0 && (
            <span className="ml-1 px-1.5 py-0.2 bg-purple-100 text-purple-700 rounded-full text-[10px] font-bold">
              {revisionQueue.length}
            </span>
          )}
        </button>
      </div>

      {/* ── TAB 1: ALL SUBJECTS VIEW ────────────────────────────────────────── */}
      {activeTab === 'subjects' && (
        <div className="space-y-4">
          {/* Search and Filters Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-card p-3 rounded-xl border border-surface-border">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                className="input pl-9 py-1.5 text-xs"
                placeholder="Search subjects by name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-3 text-xs text-ink-muted">
              <button
                onClick={() => setSearchModalOpen(true)}
                className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
                title="Search and filter topics across all subjects"
              >
                <Filter className="w-3.5 h-3.5 text-violet-500" />
                Search All Topics
              </button>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                  className="rounded border-surface-border text-violet-600 focus:ring-violet-500"
                />
                <span>Show archived</span>
              </label>

              <button
                onClick={() => {
                  refetch()
                  refetchRevision()
                }}
                className="p-1.5 rounded-lg border border-surface-border hover:bg-surface-border/40 transition-colors text-ink-muted hover:text-ink"
                title="Refresh subjects"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Loading Skeleton */}
          {isLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-56 rounded-2xl" />
              ))}
            </div>
          )}

          {/* Empty State */}
          {!isLoading && filteredSubjects.length === 0 && (
            <div className="py-12">
              {search ? (
                <EmptyState
                  icon={<BookOpen className="w-8 h-8" />}
                  title="No subjects found"
                  description={`No subjects matched your search for "${search}".`}
                />
              ) : (
                <EmptyState
                  icon={<BookOpen className="w-8 h-8" />}
                  title="No subjects added yet"
                  description="Add your first college course or subject, or create our curated starter syllabus to get started immediately."
                  action={
                    <div className="flex items-center justify-center gap-3">
                      <button
                        onClick={() => {
                          setEditingSubject(null)
                          setModalOpen(true)
                        }}
                        className="btn btn-primary text-xs"
                      >
                        + Add Subject
                      </button>
                      <button
                        onClick={() => starterMutation.mutate()}
                        disabled={starterMutation.isPending}
                        className="btn btn-secondary text-xs flex items-center gap-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-violet-500" />
                        {starterMutation.isPending ? 'Generating...' : 'Student Starter Syllabus'}
                      </button>
                    </div>
                  }
                />
              )}
            </div>
          )}

          {/* Subject Cards Grid */}
          {!isLoading && filteredSubjects.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSubjects.map((sub, index) => {
                const badge = getReadinessBadge(sub.exam_readiness)
                const isArchived = Boolean(sub.archived_at)

                return (
                  <div
                    key={sub.id}
                    className={`card relative flex flex-col justify-between overflow-hidden transition-all duration-200 hover:shadow-md ${
                      isArchived ? 'opacity-70 bg-surface-card/60' : ''
                    }`}
                  >
                    {/* Top colored accent line */}
                    <div
                      className="h-1.5 w-full shrink-0"
                      style={{ backgroundColor: sub.color }}
                    />

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-white font-bold text-xs"
                            style={{ backgroundColor: sub.color }}
                          >
                            {sub.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <h2 className="text-base font-bold text-ink truncate tracking-tight">
                              {sub.name}
                            </h2>
                            {isArchived && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded font-medium mt-0.5">
                                <Archive className="w-3 h-3" />
                                Archived
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Quick action buttons */}
                        <div className="flex items-center gap-1 shrink-0">
                          {reorderMode ? (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => moveSubject(index, 'up')}
                                disabled={index === 0}
                                className="p-1 rounded text-ink-muted hover:text-ink disabled:opacity-30"
                                title="Move up"
                              >
                                <ChevronUp className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => moveSubject(index, 'down')}
                                disabled={index === subjects.length - 1}
                                className="p-1 rounded text-ink-muted hover:text-ink disabled:opacity-30"
                                title="Move down"
                              >
                                <ChevronDown className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                onClick={() => {
                                  setEditingSubject(sub)
                                  setModalOpen(true)
                                }}
                                className="p-1.5 text-ink-muted hover:text-ink rounded-lg hover:bg-surface-border/40 transition-colors"
                                title="Edit subject"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              {!isArchived && (
                                <button
                                  onClick={() => setArchiveTarget(sub)}
                                  className="p-1.5 text-ink-muted hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                                  title="Archive subject"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Exam Readiness Status Banner */}
                      <div
                        className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${badge.bg}`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${badge.dot}`} />
                          <span className="font-semibold">{badge.label}</span>
                        </div>

                        <div className="text-[11px] text-right truncate">
                          {sub.exam_readiness.examLinked && sub.exam_readiness.daysLeft !== null ? (
                            <span>
                              {sub.exam_readiness.daysLeft}d left{' '}
                              <span className="opacity-75">
                                ({sub.exam_readiness.topicsPerDayNeeded}/day)
                              </span>
                            </span>
                          ) : (
                            <span className="opacity-75">No exam linked</span>
                          )}
                        </div>
                      </div>

                      {/* Syllabus Progress Bar */}
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="text-ink-muted font-medium flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-violet-500" />
                            Syllabus Progress
                          </span>
                          <span className="font-bold text-ink">
                            {sub.progress_pct}%
                            <span className="text-ink-faint font-normal text-[11px] ml-1">
                              ({sub.done_topics}/{sub.total_topics})
                            </span>
                          </span>
                        </div>

                        <div className="w-full bg-surface-border/60 rounded-full h-2.5 overflow-hidden">
                          <div
                            className="h-2.5 rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.min(100, sub.progress_pct)}%`,
                              backgroundColor: sub.color,
                            }}
                          />
                        </div>
                      </div>

                      {/* Study Time Metric */}
                      <div className="flex items-center justify-between text-xs pt-1 border-t border-surface-border/60 text-ink-muted">
                        <div className="flex items-center gap-1.5" title="Total study hours logged against this subject">
                          <Clock className="w-3.5 h-3.5 text-blue-500" />
                          <span>{sub.total_hours} hrs total</span>
                        </div>
                        <div className="text-[11px] text-ink-faint">
                          {sub.week_hours} hrs this week
                        </div>
                      </div>

                      {/* Card Action */}
                      <div className="pt-2">
                        <Link
                          to={`/subjects/${sub.id}`}
                          className="w-full btn btn-secondary text-xs flex items-center justify-center gap-1.5 py-2 hover:border-violet-300 hover:text-violet-700 transition-colors"
                        >
                          <span>View Syllabus & Modules</span>
                          <span>&rarr;</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: REVISE TODAY QUEUE ───────────────────────────────────────── */}
      {activeTab === 'revise' && (
        <div className="space-y-4">
          <div className="card p-5 bg-gradient-to-r from-purple-50/50 to-violet-50/50 border-purple-100">
            <h2 className="text-sm font-bold text-ink flex items-center gap-2">
              <Repeat className="w-4 h-4 text-purple-600" />
              Spaced Repetition Review Queue
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Topics scheduled for review at 1, 3, 7, and 21-day retention intervals. Low-confidence topics appear first to protect your recall.
            </p>
          </div>

          <div className="space-y-2">
            {revisionQueue.map((t) => (
              <div
                key={t.id}
                className="card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-purple-200 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className="w-3 h-3 rounded-full mt-1 shrink-0"
                    style={{ backgroundColor: t.subject_color ?? '#7C3AED' }}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-ink-muted uppercase tracking-wider">
                        {t.subject_name} &bull; {t.module_title}
                      </span>
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded font-medium uppercase ${
                          t.priority === 'high'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : t.priority === 'low'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {t.priority}
                      </span>
                      <span className="text-[10px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full font-medium">
                        Step {t.revision_step} of 4
                      </span>
                    </div>

                    <h3
                      className="text-sm font-bold text-ink mt-0.5 truncate cursor-pointer hover:text-violet-600"
                      onClick={() => setSelectedTopic(t)}
                    >
                      {t.title}
                    </h3>

                    {t.notes && <p className="text-xs text-ink-muted mt-0.5 truncate">{t.notes}</p>}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  {/* Confidence Stars */}
                  <div className="flex items-center gap-0.5 text-amber-400" title={`Confidence: ${t.confidence}/5`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3 h-3 ${
                          i < t.confidence ? 'fill-amber-400' : 'text-zinc-200 fill-zinc-200'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    onClick={() => markRevisedMutation.mutate(t.id)}
                    disabled={markRevisedMutation.isPending}
                    className="btn btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Mark Revised
                  </button>
                </div>
              </div>
            ))}

            {revisionQueue.length === 0 && (
              <div className="card p-12 text-center">
                <EmptyState
                  icon={<Sparkles className="w-8 h-8 text-purple-500" />}
                  title="All caught up on revisions!"
                  description="You have no topics due for spaced review today. Great work staying consistent and retaining your syllabus concepts."
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      <SubjectEditModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditingSubject(null)
        }}
        subject={editingSubject}
        onSuccess={() => refetch()}
      />

      {/* Search & Filter Modal */}
      <TopicSearchModal
        open={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        subjects={subjects}
        onSelectTopic={(t) => setSelectedTopic(t)}
      />

      {/* Topic Side Panel */}
      <TopicSidePanel
        open={Boolean(selectedTopic)}
        onClose={() => setSelectedTopic(null)}
        topic={selectedTopic}
        onUpdate={() => {
          refetch()
          refetchRevision()
        }}
      />

      {/* Archive Confirmation Modal */}
      <Modal
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="Archive Subject"
      >
        <div className="space-y-4">
          <p className="text-sm text-ink">
            Are you sure you want to archive <strong>{archiveTarget?.name}</strong>?
          </p>

          <div className="p-3 text-xs bg-amber-50 text-amber-800 rounded-xl border border-amber-200">
            <strong>Historical Accuracy Guaranteed:</strong>
            <p className="mt-1">
              Archiving hides this subject from your active checklist, but all past study records, topic completions, streaks, and analytics remain 100% intact in your history. You can view it anytime by toggling "Show archived subjects".
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              className="btn btn-secondary"
              onClick={() => setArchiveTarget(null)}
              disabled={archiveMutation.isPending}
            >
              Cancel
            </button>
            <button
              className="btn bg-rose-600 hover:bg-rose-700 text-white"
              onClick={() => archiveTarget && archiveMutation.mutate(archiveTarget.id)}
              disabled={archiveMutation.isPending}
            >
              {archiveMutation.isPending ? 'Archiving...' : 'Archive Subject'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
