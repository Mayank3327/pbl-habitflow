import { useState, useEffect } from 'react'
import { Modal } from '../ui/Modal'
import { PRESET_SUBJECT_COLORS } from '../../lib/icons'
import { api } from '../../lib/api'
import { useToast } from '../ui/Toast'
import { ExamPeriod, SubjectSyllabusSummary } from '../../types/api'

const COLOR_NAMES: Record<string, string> = {
  '#7C3AED': 'Violet',
  '#3B82F6': 'Blue',
  '#10B981': 'Emerald',
  '#F59E0B': 'Amber',
  '#EC4899': 'Pink',
  '#06B6D4': 'Cyan',
  '#8B5CF6': 'Purple',
  '#F97316': 'Orange',
}

interface SubjectEditModalProps {
  open: boolean
  onClose: () => void
  subject?: SubjectSyllabusSummary | null
  onSuccess: () => void
}

export function SubjectEditModal({
  open,
  onClose,
  subject,
  onSuccess,
}: SubjectEditModalProps) {
  const [name, setName] = useState('')
  const [color, setColor] = useState(PRESET_SUBJECT_COLORS[0])
  const [examId, setExamId] = useState<number | null>(null)
  const [examPeriods, setExamPeriods] = useState<ExamPeriod[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { toast } = useToast()

  useEffect(() => {
    if (open) {
      if (subject) {
        setName(subject.name)
        setColor(subject.color)
        setExamId(subject.exam_readiness?.examLinked ? null : null)
      } else {
        setName('')
        setColor(PRESET_SUBJECT_COLORS[Math.floor(Math.random() * PRESET_SUBJECT_COLORS.length)])
        setExamId(null)
      }
      setError(null)

      // Fetch active exam periods for linking
      api.get<ExamPeriod[]>('/exam-periods')
        .then((periods) => {
          setExamPeriods(periods.filter((p) => !p.archived_at))
        })
        .catch(() => {})
    }
  }, [open, subject])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    setLoading(true)
    setError(null)

    try {
      if (subject) {
        await api.put(`/subjects/${subject.id}`, {
          name: name.trim(),
          color,
          exam_id: examId,
        })
        toast('Subject updated successfully', 'success')
      } else {
        await api.post('/subjects', {
          name: name.trim(),
          color,
          exam_id: examId,
        })
        toast('Subject created successfully', 'success')
      }
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to save subject')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={subject ? 'Edit Subject' : 'Add New Subject'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-2.5 text-xs bg-rose-50 text-rose-600 rounded-lg border border-rose-100">
            {error}
          </div>
        )}

        <div>
          <label className="label">Subject Name *</label>
          <input
            type="text"
            className="input"
            placeholder="e.g. Data Structures & Algorithms, Physics II"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="label mb-0">Badge Color</label>
            <span className="text-xs font-semibold text-ink flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: color }}
              />
              {COLOR_NAMES[color] || color}
            </span>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {PRESET_SUBJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Select color ${COLOR_NAMES[c] || c}`}
                className={`w-7 h-7 rounded-full transition-transform ${
                  color === c ? 'scale-125 ring-2 ring-offset-2 ring-violet-500' : 'hover:scale-110'
                }`}
                style={{ backgroundColor: c }}
                title={COLOR_NAMES[c] || c}
              />
            ))}
          </div>
        </div>

        <div>
          <label className="label">Link to Exam Period (Optional)</label>
          <p className="text-xs text-ink-muted mb-1.5">
            Linking an exam calculates countdown days and daily topic readiness velocity.
          </p>
          <select
            className="input"
            value={examId ?? ''}
            onChange={(e) => setExamId(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">None (No exam linked)</option>
            {examPeriods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.start_date} to {p.end_date})
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-surface-border">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || !name.trim()}
          >
            {loading ? 'Saving...' : subject ? 'Save Changes' : 'Create Subject'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
