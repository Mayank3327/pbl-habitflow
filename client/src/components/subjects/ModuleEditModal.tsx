import { useState, useEffect } from 'react'
import { Modal } from '../ui/Modal'
import { ModuleRecord } from '../../types/api'

interface ModuleEditModalProps {
  open: boolean
  onClose: () => void
  module?: ModuleRecord | null
  onSubmit: (title: string, targetDate: string | null) => Promise<void>
}

export function ModuleEditModal({
  open,
  onClose,
  module,
  onSubmit,
}: ModuleEditModalProps) {
  const [title, setTitle] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      if (module) {
        setTitle(module.title)
        setTargetDate(module.target_date ?? '')
      } else {
        setTitle('')
        setTargetDate('')
      }
      setError(null)
    }
  }, [open, module])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return

    setLoading(true)
    setError(null)

    try {
      await onSubmit(title.trim(), targetDate.trim() ? targetDate : null)
      onClose()
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to save module')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={module ? 'Edit Module' : 'Add New Module'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-2.5 text-xs bg-rose-50 text-rose-600 rounded-lg border border-rose-100">
            {error}
          </div>
        )}

        <div>
          <label className="label">Module Title *</label>
          <input
            type="text"
            className="input"
            placeholder="e.g. Module 3: Binary Search Trees & AVL"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            autoFocus
          />
        </div>

        <div>
          <label className="label">Target Completion Date (Optional)</label>
          <input
            type="date"
            className="input"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
          />
          <p className="text-[11px] text-ink-faint mt-1">
            Setting a target date helps you pace topics ahead of upcoming quizzes or exams.
          </p>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-surface-border">
          <button
            type="button"
            className="btn btn-secondary text-xs"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary text-xs"
            disabled={loading || !title.trim()}
          >
            {loading ? 'Saving...' : module ? 'Save Changes' : 'Create Module'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
