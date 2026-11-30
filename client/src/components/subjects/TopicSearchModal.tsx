import { useState, useEffect } from 'react'
import { Modal } from '../ui/Modal'
import { api } from '../../lib/api'
import { TopicRecord, SubjectSyllabusSummary } from '../../types/api'
import {
  Search,
  Star,
  CheckCircle2,
  Calendar,
  AlertCircle,
  Link as LinkIcon,
  Filter,
  Check,
} from 'lucide-react'

interface TopicSearchModalProps {
  open: boolean
  onClose: () => void
  subjects: SubjectSyllabusSummary[]
  onSelectTopic: (topic: TopicRecord) => void
}

export function TopicSearchModal({
  open,
  onClose,
  subjects,
  onSelectTopic,
}: TopicSearchModalProps) {
  const [q, setQ] = useState('')
  const [subjectId, setSubjectId] = useState<number | ''>('')
  const [status, setStatus] = useState<'' | 'done' | 'pending'>('')
  const [priority, setPriority] = useState<'' | 'high' | 'medium' | 'low'>('')
  const [lowConfidence, setLowConfidence] = useState(false)
  const [needsRevision, setNeedsRevision] = useState(false)

  const [results, setResults] = useState<TopicRecord[]>([])
  const [loading, setLoading] = useState(false)

  const fetchResults = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (q.trim()) params.append('q', q.trim())
      if (subjectId) params.append('subject_id', String(subjectId))
      if (status) params.append('status', status)
      if (priority) params.append('priority', priority)
      if (lowConfidence) params.append('low_confidence', 'true')
      if (needsRevision) params.append('needs_revision', 'true')

      const data = await api.get<{ results: TopicRecord[] }>(`/syllabus/search?${params.toString()}`)
      setResults(data.results)
    } catch {
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      fetchResults()
    }
  }, [open, q, subjectId, status, priority, lowConfidence, needsRevision])

  return (
    <Modal open={open} onClose={onClose} title="Search & Filter Syllabus Topics">
      <div className="space-y-4">
        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            className="input pl-9 text-xs"
            placeholder="Search topics by keywords, formulas, or notes..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
          />
        </div>

        {/* Filter Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div>
            <label className="label mb-1">Subject</label>
            <select
              className="input py-1.5 text-xs"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label mb-1">Status</label>
            <select
              className="input py-1.5 text-xs"
              value={status}
              onChange={(e) => setStatus(e.target.value as '' | 'done' | 'pending')}
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="done">Completed</option>
            </select>
          </div>

          <div>
            <label className="label mb-1">Priority</label>
            <select
              className="input py-1.5 text-xs"
              value={priority}
              onChange={(e) => setPriority(e.target.value as '' | 'high' | 'medium' | 'low')}
            >
              <option value="">All Priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>

        {/* Quick Toggles */}
        <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={lowConfidence}
              onChange={(e) => setLowConfidence(e.target.checked)}
              className="rounded border-surface-border text-amber-600 focus:ring-amber-500"
            />
            <span className="text-amber-800 font-medium">Low Confidence (1-2 Stars)</span>
          </label>

          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={needsRevision}
              onChange={(e) => setNeedsRevision(e.target.checked)}
              className="rounded border-surface-border text-purple-600 focus:ring-purple-500"
            />
            <span className="text-purple-800 font-medium">Needs Revision Today</span>
          </label>
        </div>

        {/* Results Counter */}
        <div className="text-xs text-ink-muted border-t border-surface-border pt-2 flex items-center justify-between">
          <span>{results.length} topics matching criteria</span>
          {loading && <span className="text-violet-600">Searching...</span>}
        </div>

        {/* Results List */}
        <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
          {results.map((t) => (
            <div
              key={t.id}
              onClick={() => {
                onSelectTopic(t)
                onClose()
              }}
              className="p-3 rounded-xl border border-surface-border bg-surface-card hover:border-violet-300 hover:shadow-sm cursor-pointer transition-all space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: t.subject_color ?? '#7C3AED' }}
                  />
                  <span className="text-[11px] font-semibold text-ink-muted truncate">
                    {t.subject_name} &bull; {t.module_title}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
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
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <p
                  className={`text-xs font-medium truncate ${
                    t.is_done === 1 ? 'text-ink-muted line-through' : 'text-ink'
                  }`}
                >
                  {t.title}
                </p>

                <div className="flex items-center gap-2 shrink-0 text-xs">
                  {/* Star Rating */}
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3 h-3 ${
                          i < t.confidence ? 'fill-amber-400' : 'text-zinc-200 fill-zinc-200'
                        }`}
                      />
                    ))}
                  </div>

                  {t.is_done === 1 && (
                    <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded font-medium inline-flex items-center gap-0.5">
                      <Check className="w-2.5 h-2.5" /> Done
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}

          {!loading && results.length === 0 && (
            <p className="text-xs text-ink-muted italic text-center py-8">
              No topics matched your search and filter criteria.
            </p>
          )}
        </div>
      </div>
    </Modal>
  )
}
