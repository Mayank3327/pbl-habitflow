import { useState, useEffect } from 'react'
import { Drawer } from '../ui/Drawer'
import { api } from '../../lib/api'
import { TopicRecord, TopicResource } from '../../types/api'
import { useToast } from '../ui/Toast'
import {
  Star,
  ExternalLink,
  Plus,
  Trash2,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Link as LinkIcon,
  BookOpen,
} from 'lucide-react'

interface TopicSidePanelProps {
  open: boolean
  onClose: () => void
  topic: TopicRecord | null
  onUpdate: () => void
}

export function TopicSidePanel({
  open,
  onClose,
  topic,
  onUpdate,
}: TopicSidePanelProps) {
  const { toast } = useToast()

  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium')
  const [confidence, setConfidence] = useState(3)
  const [resources, setResources] = useState<TopicResource[]>([])

  // New resource input state
  const [resTitle, setResTitle] = useState('')
  const [resUrl, setResUrl] = useState('')
  const [addingRes, setAddingRes] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open && topic) {
      setTitle(topic.title)
      setNotes(topic.notes ?? '')
      setPriority(topic.priority)
      setConfidence(topic.confidence)
      setResTitle('')
      setResUrl('')

      // Fetch resources
      api.get<{ resources: TopicResource[] }>(`/syllabus/topics/${topic.id}/resources`)
        .then((data) => setResources(data.resources))
        .catch(() => {})
    }
  }, [open, topic])

  if (!topic) return null

  const handleSaveDetails = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!title.trim()) return

    setSaving(true)
    try {
      await api.put(`/syllabus/topics/${topic.id}`, {
        title: title.trim(),
        notes: notes.trim() ? notes.trim() : null,
        priority,
        confidence,
      })
      toast('Topic details saved', 'success')
      onUpdate()
      onClose()
    } catch (err: unknown) {
      toast((err as Error).message || 'Failed to update topic', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resTitle.trim() || !resUrl.trim()) return

    // Ensure URL has protocol
    let formattedUrl = resUrl.trim()
    if (!/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = 'https://' + formattedUrl
    }

    setAddingRes(true)
    try {
      const created = await api.post<TopicResource>(`/syllabus/topics/${topic.id}/resources`, {
        title: resTitle.trim(),
        url: formattedUrl,
      })
      setResources((prev) => [...prev, created])
      setResTitle('')
      setResUrl('')
      toast('Resource link added', 'success')
      onUpdate()
    } catch (err: unknown) {
      toast((err as Error).message || 'Failed to add resource link', 'error')
    } finally {
      setAddingRes(false)
    }
  }

  const handleDeleteResource = async (resId: number) => {
    try {
      await api.delete(`/syllabus/resources/${resId}`)
      setResources((prev) => prev.filter((r) => r.id !== resId))
      toast('Resource link removed', 'info')
      onUpdate()
    } catch (err: unknown) {
      toast((err as Error).message || 'Failed to delete resource', 'error')
    }
  }

  const confidenceLabels: Record<number, string> = {
    1: '1/5 - Very low (Needs full review)',
    2: '2/5 - Shaky (Need practice problems)',
    3: '3/5 - Moderate (Core concept clear)',
    4: '4/5 - Good (Confident solving questions)',
    5: '5/5 - Mastered (Ready for exams)',
  }

  return (
    <Drawer open={open} onClose={onClose} title="Topic Details" size="md">
      <div className="space-y-6">
        {/* Status & Revision Schedule Banner */}
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs ${
            topic.is_done === 1
              ? 'bg-violet-50/70 border-violet-200 text-violet-800'
              : 'bg-surface-border/30 border-surface-border text-ink-muted'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2
              className={`w-4 h-4 ${topic.is_done === 1 ? 'text-violet-600' : 'text-zinc-300'}`}
            />
            <div>
              <p className="font-semibold">
                {topic.is_done === 1 ? 'Topic Completed' : 'Topic Pending'}
              </p>
              {topic.done_at && (
                <p className="text-[11px] opacity-75">Completed on {topic.done_at}</p>
              )}
            </div>
          </div>

          {topic.next_revision_date && (
            <div className="text-right">
              <span className="inline-flex items-center gap-1 font-semibold text-violet-700 bg-white/80 px-2 py-0.5 rounded-full border border-violet-200">
                <Calendar className="w-3 h-3" />
                Revise: {topic.next_revision_date}
              </span>
              <p className="text-[10px] opacity-75 mt-0.5">
                Spaced interval step {topic.revision_step} of 4
              </p>
            </div>
          )}
        </div>

        {/* Title Input */}
        <div>
          <label className="label">Topic Title *</label>
          <input
            type="text"
            className="input text-xs"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        {/* Priority Selector */}
        <div>
          <label className="label">Topic Priority</label>
          <div className="grid grid-cols-3 gap-2">
            {(['low', 'medium', 'high'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                className={`py-1.5 px-3 rounded-lg border text-xs font-semibold capitalize transition-all ${
                  priority === p
                    ? p === 'high'
                      ? 'bg-rose-50 border-rose-300 text-rose-700 shadow-sm'
                      : p === 'medium'
                      ? 'bg-amber-50 border-amber-300 text-amber-700 shadow-sm'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-700 shadow-sm'
                    : 'border-surface-border text-ink-muted hover:border-surface-border/80'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-ink-faint mt-1">
            In weighted mode, high-priority topics count double toward syllabus progress.
          </p>
        </div>

        {/* Confidence Rating (1 to 5 Stars) */}
        <div>
          <label className="label">Confidence Rating</label>
          <div className="flex items-center gap-1.5 pt-1">
            {[1, 2, 3, 4, 5].map((starVal) => (
              <button
                key={starVal}
                type="button"
                onClick={() => setConfidence(starVal)}
                aria-label={`Set confidence to ${starVal} star${starVal > 1 ? 's' : ''}`}
                className="p-1 hover:scale-125 transition-transform"
                title={`${starVal} Star${starVal > 1 ? 's' : ''}`}
              >
                <Star
                  className={`w-6 h-6 ${
                    starVal <= confidence
                      ? 'fill-amber-400 text-amber-400'
                      : 'fill-zinc-100 text-zinc-300'
                  }`}
                />
              </button>
            ))}
          </div>
          <p className="text-xs font-medium text-amber-700 mt-1.5">
            {confidenceLabels[confidence]}
          </p>
        </div>

        {/* Personal Study Notes */}
        <div>
          <label className="label">Study Notes & Edge Cases</label>
          <textarea
            className="input min-h-[90px] text-xs leading-relaxed"
            placeholder="Key formulas, algorithmic invariants, or common exam traps..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {/* Resource Links Section */}
        <div className="space-y-3 pt-2 border-t border-surface-border">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-1.5">
              <LinkIcon className="w-3.5 h-3.5 text-violet-500" />
              Resource Links ({resources.length})
            </h3>
          </div>

          {/* Existing links */}
          <div className="space-y-2">
            {resources.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-surface-border bg-surface-card hover:border-violet-200 transition-colors text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink truncate">{r.title}</p>
                  <p className="text-[11px] text-ink-muted truncate font-mono">{r.url}</p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 text-violet-600 hover:text-violet-700 rounded-lg hover:bg-violet-50 transition-colors"
                    title="Open link in new tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  <button
                    onClick={() => handleDeleteResource(r.id)}
                    className="p-1.5 text-ink-muted hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                    title="Delete link"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {resources.length === 0 && (
              <p className="text-xs text-ink-faint italic py-1">
                No resources added yet. Attach YouTube lectures, PDFs, or docs below.
              </p>
            )}
          </div>

          {/* Add Resource Form */}
          <form onSubmit={handleAddResource} className="p-3 bg-surface-border/20 rounded-xl space-y-2 text-xs">
            <p className="font-semibold text-ink text-[11px]">Add Study Resource</p>
            <input
              type="text"
              className="input py-1 text-xs"
              placeholder="Title (e.g. MIT OCW Lecture 4)"
              value={resTitle}
              onChange={(e) => setResTitle(e.target.value)}
            />
            <input
              type="url"
              className="input py-1 text-xs"
              placeholder="URL (e.g. https://youtube.com/watch?...)"
              value={resUrl}
              onChange={(e) => setResUrl(e.target.value)}
            />
            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={addingRes || !resTitle.trim() || !resUrl.trim()}
                className="btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                {addingRes ? 'Adding...' : 'Attach Link'}
              </button>
            </div>
          </form>
        </div>

        {/* Drawer Action Buttons */}
        <div className="flex justify-end gap-2 pt-4 border-t border-surface-border">
          <button
            type="button"
            className="btn btn-secondary text-xs"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary text-xs"
            onClick={() => handleSaveDetails()}
            disabled={saving || !title.trim()}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </Drawer>
  )
}
