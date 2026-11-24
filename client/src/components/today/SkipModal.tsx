import { useState, useEffect } from 'react'
import { Modal } from '../ui/Modal'
import { DayItem } from '../../types/api'
import { AlertCircle, Check } from 'lucide-react'

interface SkipModalProps {
  open: boolean
  onClose: () => void
  item: DayItem | null
  onConfirm: (note?: string) => Promise<void>
}

export function SkipModal({ open, onClose, item, onConfirm }: SkipModalProps) {
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (item) setNote(item.note ?? '')
  }, [item, open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await onConfirm(note.trim() || undefined)
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  if (!item) return null

  return (
    <Modal open={open} onClose={onClose} title="Skip Activity">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-3 p-3 rounded-xl bg-amber-50/80 border border-amber-200/80 text-amber-900 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
          <p>
            Skipping is excused and <strong>excluded</strong> from your daily completion percentage.
            It will not harm your streak or consistency.
          </p>
        </div>

        <div>
          <label className="label">Reason / Note (Optional)</label>
          <input
            type="text"
            className="input text-sm"
            placeholder="e.g. Attending guest lecture, feeling unwell"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            autoFocus
          />
          <div className="flex flex-wrap gap-1.5 mt-2">
            {[
              'Feeling unwell',
              'Traveling',
              'Class ran late',
              'Guest seminar',
              'Exam prep focus',
            ].map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => setNote(reason)}
                className="px-2 py-0.5 text-xs rounded-full bg-surface-bg border border-surface-border text-ink-muted hover:border-amber-300 hover:text-amber-800"
              >
                {reason}
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-surface-border">
          <button type="button" onClick={onClose} className="btn-ghost" disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn bg-amber-500 text-white hover:bg-amber-600" disabled={submitting}>
            <Check className="w-4 h-4 mr-1" />
            {submitting ? 'Saving...' : 'Confirm Skip'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
