import { useState, useEffect } from 'react'
import { Modal } from '../ui/Modal'

interface BulkAddModalProps {
  open: boolean
  onClose: () => void
  mode: 'modules' | 'topics'
  title: string
  subtitle?: string
  onSubmit: (text: string, priority?: 'low' | 'medium' | 'high') => Promise<void>
}

export function BulkAddModal({
  open,
  onClose,
  mode,
  title,
  subtitle,
  onSubmit,
}: BulkAddModalProps) {
  const [text, setText] = useState('')
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setText('')
      setPriority('medium')
      setError(null)
    }
  }, [open])

  const lineCount = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean).length

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim() || lineCount === 0) return

    setLoading(true)
    setError(null)

    try {
      await onSubmit(text.trim(), mode === 'topics' ? priority : undefined)
      onClose()
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to bulk create items')
    } finally {
      setLoading(false)
    }
  }

  const placeholder =
    mode === 'modules'
      ? `Module 1: Foundations & Architecture\nModule 2: Memory Models & Pointers\nModule 3: Advanced Tree Structures\nModule 4: Dynamic Programming & Graphs`
      : `Binary Tree Traversals (In-order, Pre-order, Post-order)\nBST Insert, Search, and Delete Operations\nAVL Tree Balance Factor & Rotations\nRed-Black Tree Properties & Invariants`

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {subtitle && <p className="text-xs text-ink-muted">{subtitle}</p>}

        {error && (
          <div className="p-2.5 text-xs bg-rose-50 text-rose-600 rounded-lg border border-rose-100">
            {error}
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="label mb-0">Paste List (one per line) *</label>
            <span className="text-xs text-violet-600 font-semibold">
              {lineCount} {mode === 'modules' ? 'module' : 'topic'}
              {lineCount === 1 ? '' : 's'} detected
            </span>
          </div>

          <textarea
            className="input min-h-[160px] font-mono text-xs leading-relaxed"
            placeholder={placeholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
            required
            autoFocus
          />
          <p className="text-[11px] text-ink-faint mt-1">
            Tip: You can copy and paste bullet points directly from your lecture slides, syllabus PDF, or course website. Empty lines are ignored.
          </p>
        </div>

        {mode === 'topics' && (
          <div>
            <label className="label">Default Priority for These Topics</label>
            <div className="grid grid-cols-3 gap-2">
              {(['low', 'medium', 'high'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`py-1.5 px-3 rounded-lg border text-xs font-medium capitalize transition-all ${
                    priority === p
                      ? p === 'high'
                        ? 'bg-rose-50 border-rose-300 text-rose-700 shadow-sm'
                        : p === 'medium'
                        ? 'bg-amber-50 border-amber-300 text-amber-700 shadow-sm'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-700 shadow-sm'
                      : 'border-surface-border text-ink-muted hover:border-surface-border/80'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}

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
            disabled={loading || lineCount === 0}
          >
            {loading ? 'Creating...' : `Create ${lineCount} ${mode === 'modules' ? 'Modules' : 'Topics'}`}
          </button>
        </div>
      </form>
    </Modal>
  )
}
