import { useState, useEffect } from 'react'
import { Modal } from '../ui/Modal'
import { DayItem } from '../../types/api'
import { Clock, Check } from 'lucide-react'

interface DurationModalProps {
  open: boolean
  onClose: () => void
  item: DayItem | null
  onConfirm: (minutes: number, note?: string) => Promise<void>
}

export function DurationModal({ open, onClose, item, onConfirm }: DurationModalProps) {
  const [minutes, setMinutes] = useState<number>(30)
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (item) {
      setMinutes(item.minutes_actual ?? item.target_value ?? 30)
      setNote(item.note ?? '')
    }
  }, [item, open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!item) return
    setSubmitting(true)
    try {
      await onConfirm(minutes, note.trim() || undefined)
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  if (!item) return null

  return (
    <Modal open={open} onClose={onClose} title="Confirm Study Time">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-3 p-3 rounded-xl bg-violet-50/70 border border-violet-100">
          <div className="w-10 h-10 rounded-lg bg-violet-500 flex items-center justify-center text-white shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-ink">{item.name}</h4>
            <p className="text-xs text-ink-muted">
              Scheduled target: {item.target_value ?? 30} minutes
            </p>
          </div>
        </div>

        <div>
          <label className="label">Actual Minutes Studied</label>
          <div className="flex items-center gap-3">
            <input
              type="number"
              min="1"
              max="600"
              className="input text-base font-semibold text-center w-28"
              value={minutes}
              onChange={(e) => setMinutes(Math.max(1, Number(e.target.value)))}
              autoFocus
            />
            <span className="text-sm text-ink-muted">minutes</span>
          </div>
          <div className="flex gap-2 mt-2">
            {[15, 30, 45, 60, 90, 120].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMinutes(m)}
                className={`px-2 py-1 text-xs rounded-md border transition-colors ${
                  minutes === m
                    ? 'border-violet-500 bg-violet-50 text-violet-700 font-semibold'
                    : 'border-surface-border bg-white text-ink-muted hover:bg-surface-bg'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="label">Quick Note (Optional)</label>
          <input
            type="text"
            className="input text-sm"
            placeholder="e.g. Covered Binary Trees, completed 4 practice proofs"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-surface-border">
          <button type="button" onClick={onClose} className="btn-ghost" disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            <Check className="w-4 h-4 mr-1" />
            {submitting ? 'Saving...' : 'Mark Completed'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
