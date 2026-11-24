import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { PRESET_SUBJECT_COLORS } from '../../lib/icons'
import { Subject } from '../../types/api'
import { Plus, Trash2, Edit2, Check, X } from 'lucide-react'

interface SubjectModalProps {
  open: boolean
  onClose: () => void
  subjects: Subject[]
  onCreate: (data: { name: string; color: string }) => Promise<void>
  onUpdate: (id: number, data: { name: string; color: string }) => Promise<void>
  onDelete: (id: number) => Promise<void>
}

export function SubjectModal({
  open,
  onClose,
  subjects,
  onCreate,
  onUpdate,
  onDelete,
}: SubjectModalProps) {
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editName, setEditName] = useState('')
  const [editColor, setEditColor] = useState(PRESET_SUBJECT_COLORS[0])

  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState(PRESET_SUBJECT_COLORS[0])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    setError(null)
    setLoading(true)
    try {
      await onCreate({ name: newName.trim(), color: newColor })
      setNewName('')
      setNewColor(PRESET_SUBJECT_COLORS[(subjects.length + 1) % PRESET_SUBJECT_COLORS.length])
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to create subject')
    } finally {
      setLoading(false)
    }
  }

  const startEdit = (s: Subject) => {
    setEditingId(s.id)
    setEditName(s.name)
    setEditColor(s.color)
  }

  const saveEdit = async (id: number) => {
    if (!editName.trim()) return
    setError(null)
    setLoading(true)
    try {
      await onUpdate(id, { name: editName.trim(), color: editColor })
      setEditingId(null)
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to update subject')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Manage Subject Tags">
      <div className="space-y-4">
        <p className="text-xs text-ink-muted">
          Attach subject tags (e.g. DSA, Maths, Physics) to your study habits to track subject-wise hours in Analytics.
        </p>

        {error && (
          <div className="p-2.5 text-xs bg-rose-50 text-rose-600 rounded-lg border border-rose-100">
            {error}
          </div>
        )}

        {/* Existing Subjects List */}
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {subjects.map((sub) => {
            const isEditing = editingId === sub.id

            if (isEditing) {
              return (
                <div
                  key={sub.id}
                  className="flex items-center gap-2 p-2 rounded-lg border border-violet-200 bg-violet-50/50"
                >
                  <input
                    type="text"
                    className="input py-1 text-xs flex-1"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    autoFocus
                  />
                  <div className="flex gap-1">
                    {PRESET_SUBJECT_COLORS.slice(0, 4).map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`w-4 h-4 rounded-full ${editColor === c ? 'ring-2 ring-violet-500' : ''}`}
                        style={{ backgroundColor: c }}
                        onClick={() => setEditColor(c)}
                      />
                    ))}
                  </div>
                  <button
                    onClick={() => saveEdit(sub.id)}
                    className="p-1 rounded text-violet-600 hover:bg-violet-100"
                    title="Save"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setEditingId(null)}
                    className="p-1 rounded text-ink-muted hover:bg-surface-border"
                    title="Cancel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )
            }

            return (
              <div
                key={sub.id}
                className="flex items-center justify-between p-2.5 rounded-lg border border-surface-border bg-white text-sm"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0 shadow-sm"
                    style={{ backgroundColor: sub.color }}
                  />
                  <span className="font-medium text-ink">{sub.name}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => startEdit(sub)}
                    className="p-1.5 rounded-lg text-ink-muted hover:text-violet-600 hover:bg-violet-50"
                    title="Edit subject"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onDelete(sub.id)}
                    className="p-1.5 rounded-lg text-ink-muted hover:text-rose-600 hover:bg-rose-50"
                    title="Archive subject"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {/* Add New Subject */}
        <form onSubmit={handleCreate} className="pt-3 border-t border-surface-border space-y-2">
          <label className="text-xs font-semibold text-ink-muted uppercase">Add New Subject</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="e.g. Operating Systems"
              className="input flex-1 py-1.5 text-sm"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button
              type="submit"
              disabled={loading || !newName.trim()}
              className="btn-primary py-1.5 px-3 text-xs"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              Add
            </button>
          </div>
          <div className="flex items-center gap-1.5 pt-1">
            <span className="text-xs text-ink-muted mr-1">Color:</span>
            {PRESET_SUBJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`w-5 h-5 rounded-full transition-transform ${
                  newColor === c ? 'scale-125 ring-2 ring-violet-500' : 'hover:scale-110'
                }`}
                style={{ backgroundColor: c }}
                onClick={() => setNewColor(c)}
              />
            ))}
          </div>
        </form>

        <div className="flex justify-end pt-2">
          <button onClick={onClose} className="btn-secondary text-xs">
            Done
          </button>
        </div>
      </div>
    </Modal>
  )
}
