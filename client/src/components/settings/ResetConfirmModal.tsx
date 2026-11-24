import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { AlertTriangle, RotateCcw } from 'lucide-react'

interface ResetConfirmModalProps {
  open: boolean
  onClose: () => void
  onConfirm: () => Promise<void>
}

export function ResetConfirmModal({ open, onClose, onConfirm }: ResetConfirmModalProps) {
  const [typed, setTyped] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const isConfirmed = typed === 'RESET'

  const handleReset = async () => {
    if (!isConfirmed) return
    setSubmitting(true)
    try {
      await onConfirm()
      setTyped('')
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Reset to Demo Data">
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Destructive Action</p>
            <p className="mt-0.5">
              This will wipe all current habits, logs, and custom routines, and re-seed the full 90-day college student demo dataset.
            </p>
          </div>
        </div>

        <div>
          <label className="label text-xs">
            Type <span className="font-bold text-rose-600">RESET</span> to confirm:
          </label>
          <input
            type="text"
            className="input font-mono text-sm tracking-wider uppercase"
            placeholder="Type RESET"
            value={typed}
            onChange={(e) => setTyped(e.target.value.toUpperCase())}
            autoFocus
          />
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-surface-border">
          <button type="button" onClick={onClose} className="btn-ghost" disabled={submitting}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={!isConfirmed || submitting}
            className="btn-danger"
          >
            <RotateCcw className="w-4 h-4 mr-1" />
            {submitting ? 'Resetting...' : 'Confirm Demo Reset'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
