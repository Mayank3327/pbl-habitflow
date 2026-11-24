import { useState, useEffect } from 'react'
import { Modal } from '../ui/Modal'
import { AVAILABLE_ROUTINE_ICONS, PRESET_ROUTINE_COLORS } from '../../lib/icons'
import { Routine } from '../../types/api'

interface RoutineModalProps {
  open: boolean
  onClose: () => void
  onSave: (data: { name: string; color: string; icon: string }) => Promise<void>
  initialData?: Routine | null
}

export function RoutineModal({ open, onClose, onSave, initialData }: RoutineModalProps) {
  const [name, setName] = useState('')
  const [color, setColor] = useState(PRESET_ROUTINE_COLORS[0])
  const [icon, setIcon] = useState('Sun')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (initialData) {
      setName(initialData.name)
      setColor(initialData.color)
      setIcon(initialData.icon)
    } else {
      setName('')
      setColor(PRESET_ROUTINE_COLORS[0])
      setIcon('Sun')
    }
    setError(null)
  }, [initialData, open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Please enter a routine name')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await onSave({ name: name.trim(), color, icon })
      onClose()
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to save routine')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={initialData ? 'Edit Routine' : 'New Routine'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 text-xs bg-rose-50 text-rose-600 rounded-lg border border-rose-100">
            {error}
          </div>
        )}

        <div>
          <label className="label">Routine Name</label>
          <input
            type="text"
            className="input"
            placeholder="e.g. Morning, Classes & Self-study"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>

        <div>
          <label className="label">Color Accent</label>
          <div className="flex flex-wrap gap-2 pt-1">
            {PRESET_ROUTINE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`w-7 h-7 rounded-full transition-transform ${
                  color === c ? 'scale-125 ring-2 ring-offset-2 ring-violet-500' : 'hover:scale-110'
                }`}
                style={{ backgroundColor: c }}
                onClick={() => setColor(c)}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
        </div>

        <div>
          <label className="label">Icon</label>
          <div className="grid grid-cols-5 gap-2 pt-1 max-h-40 overflow-y-auto p-1 border border-surface-border rounded-lg bg-surface-bg/50">
            {Object.entries(AVAILABLE_ROUTINE_ICONS).map(([iconName, IconComp]) => {
              const isSelected = icon === iconName
              return (
                <button
                  key={iconName}
                  type="button"
                  className={`flex flex-col items-center justify-center p-2 rounded-lg border text-xs transition-all ${
                    isSelected
                      ? 'border-violet-500 bg-violet-50 text-violet-700 shadow-sm'
                      : 'border-surface-border bg-white text-ink-muted hover:bg-violet-50/50'
                  }`}
                  onClick={() => setIcon(iconName)}
                >
                  <IconComp className="w-5 h-5 mb-1" />
                  <span className="truncate w-full text-center text-[10px]">{iconName}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t border-surface-border">
          <button type="button" onClick={onClose} className="btn-ghost" disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : initialData ? 'Update Routine' : 'Create Routine'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
