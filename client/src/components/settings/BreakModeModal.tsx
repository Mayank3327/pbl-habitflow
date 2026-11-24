import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { Coffee, Check } from 'lucide-react'

interface BreakModeModalProps {
  open: boolean
  onClose: () => void
  onApply: (data: { start_date: string; end_date: string; note: string }) => Promise<void>
}

export function BreakModeModal({ open, onClose, onApply }: BreakModeModalProps) {
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!startDate || !endDate) {
      setError('Please select both start and end dates')
      return
    }
    if (startDate > endDate) {
      setError('Start date must be before or equal to end date')
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      await onApply({ start_date: startDate, end_date: endDate, note: note.trim() || 'Break Mode' })
      onClose()
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to activate break mode')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Activate Break Mode">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-3 p-3 rounded-xl bg-violet-50/70 border border-violet-100 text-violet-900 text-xs">
          <Coffee className="w-5 h-5 text-violet-600 shrink-0 mt-0.5" />
          <p>
            Going on vacation, attending a college festival, or recovering from an illness?
            Break mode marks the selected date range as <strong>Rest Days</strong> in one action.
            Your current streak will be safely protected and won't be broken!
          </p>
        </div>

        {error && (
          <div className="p-3 text-xs bg-rose-50 text-rose-600 rounded-lg border border-rose-100">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Start Date</label>
            <input
              type="date"
              className="input text-xs"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label">End Date</label>
            <input
              type="date"
              className="input text-xs"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <label className="label">Reason / Vacation Note</label>
          <input
            type="text"
            className="input text-sm"
            placeholder="e.g. Winter Break, Campus Fest, Recovery"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex flex-wrap gap-1.5 mt-2">
            {['Campus Festival', 'Winter Break', 'Feeling Unwell / Rest', 'Family Trip'].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setNote(r)}
                className="px-2 py-0.5 text-xs rounded-full bg-surface-bg border border-surface-border text-ink-muted hover:border-violet-300 hover:text-violet-800"
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-surface-border">
          <button type="button" onClick={onClose} className="btn-ghost" disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            <Check className="w-4 h-4 mr-1" />
            {submitting ? 'Applying...' : 'Apply Break Days'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
