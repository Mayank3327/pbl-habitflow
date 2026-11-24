import { useState, useEffect } from 'react'
import { Modal } from '../ui/Modal'
import { ExamPeriod } from '../../types/api'
import { GraduationCap, Check } from 'lucide-react'

interface ExamPeriodModalProps {
  open: boolean
  onClose: () => void
  initialData?: ExamPeriod | null
  onSave: (data: { name: string; start_date: string; end_date: string }) => Promise<void>
}

export function ExamPeriodModal({ open, onClose, initialData, onSave }: ExamPeriodModalProps) {
  const [name, setName] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (initialData) {
      setName(initialData.name)
      setStartDate(initialData.start_date)
      setEndDate(initialData.end_date)
    } else {
      setName('')
      setStartDate('')
      setEndDate('')
    }
    setError(null)
  }, [initialData, open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Please enter an exam name')
      return
    }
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
      await onSave({ name: name.trim(), start_date: startDate, end_date: endDate })
      onClose()
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to save exam period')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={initialData ? 'Edit Exam Period' : 'Add Exam Period'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 text-xs bg-rose-50 text-rose-600 rounded-lg border border-rose-100">
            {error}
          </div>
        )}

        <div>
          <label className="label">Exam Period Name</label>
          <input
            type="text"
            className="input"
            placeholder="e.g. Mid-Semester Examinations, Finals Week"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Start Date</label>
            <input
              type="date"
              className="input text-xs"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <label className="label">End Date</label>
            <input
              type="date"
              className="input text-xs"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>

        <p className="text-xs text-ink-muted">
          Exam periods are highlighted on your heatmap and used to compare academic workload vs normal weeks.
        </p>

        <div className="flex justify-end gap-2 pt-3 border-t border-surface-border">
          <button type="button" onClick={onClose} className="btn-ghost" disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            <Check className="w-4 h-4 mr-1" />
            {submitting ? 'Saving...' : initialData ? 'Update Exam Period' : 'Save Exam Period'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
