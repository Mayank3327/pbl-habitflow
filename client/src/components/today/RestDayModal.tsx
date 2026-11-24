import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { Coffee, Check } from 'lucide-react'

interface RestDayModalProps {
  open: boolean
  onClose: () => void
  date: string
  isCurrentlyRest: boolean
  currentNote?: string | null
  onToggle: (setAsRest: boolean, note?: string) => Promise<void>
}

export function RestDayModal({
  open,
  onClose,
  date,
  isCurrentlyRest,
  currentNote,
  onToggle,
}: RestDayModalProps) {
  const [note, setNote] = useState(currentNote || '')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await onToggle(!isCurrentlyRest, note.trim() || undefined)
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isCurrentlyRest ? 'Remove Rest Day' : 'Mark as Rest Day'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-3 p-3 rounded-xl bg-violet-50/70 border border-violet-100 text-violet-900 text-xs">
          <Coffee className="w-5 h-5 text-violet-600 shrink-0 mt-0.5" />
          <p>
            {isCurrentlyRest ? (
              <>
                Unmarking will resume tracking for <strong>{date}</strong>. Scheduled habits will be restored.
              </>
            ) : (
              <>
                Declaring a rest day for <strong>{date}</strong> pauses tracking. Rest days skip harmlessly without breaking your streak!
              </>
            )}
          </p>
        </div>

        {!isCurrentlyRest && (
          <div>
            <label className="label">Rest Reason (Optional)</label>
            <input
              type="text"
              className="input text-sm"
              placeholder="e.g. Vacation, recovery, college festival"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              autoFocus
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {['Campus Festival', 'Feeling Sick / Recovery', 'Family Event', 'Weekend Reset', 'Travel'].map(
                (r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setNote(r)}
                    className="px-2 py-0.5 text-xs rounded-full bg-surface-bg border border-surface-border text-ink-muted hover:border-violet-300 hover:text-violet-800"
                  >
                    {r}
                  </button>
                )
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-surface-border">
          <button type="button" onClick={onClose} className="btn-ghost" disabled={submitting}>
            Cancel
          </button>
          <button
            type="submit"
            className={isCurrentlyRest ? 'btn-secondary' : 'btn-primary'}
            disabled={submitting}
          >
            <Check className="w-4 h-4 mr-1" />
            {submitting ? 'Updating...' : isCurrentlyRest ? 'Unmark Rest Day' : 'Confirm Rest Day'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
