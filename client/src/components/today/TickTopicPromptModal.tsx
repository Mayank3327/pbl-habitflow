import { useState, useEffect } from 'react'
import { Modal } from '../ui/Modal'
import { api } from '../../lib/api'
import { TopicRecord } from '../../types/api'
import { useToast } from '../ui/Toast'
import { CheckCircle2, Check, BookOpen, Star, Sparkles } from 'lucide-react'
import { motion } from 'framer-motion'

interface TickTopicPromptModalProps {
  open: boolean
  onClose: () => void
  subjectId: number | null
  subjectName: string | null
  activityName: string
}

export function TickTopicPromptModal({
  open,
  onClose,
  subjectId,
  subjectName,
  activityName,
}: TickTopicPromptModalProps) {
  const { toast } = useToast()
  const [topics, setTopics] = useState<TopicRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [tickedIds, setTickedIds] = useState<Set<number>>(new Set())

  useEffect(() => {
    if (open && subjectId) {
      setLoading(true)
      setTickedIds(new Set())
      api.get<{ results: TopicRecord[] }>(`/syllabus/search?subject_id=${subjectId}&status=pending`)
        .then((data) => {
          setTopics(data.results.slice(0, 8)) // Show first 8 pending topics
        })
        .catch(() => setTopics([]))
        .finally(() => setLoading(false))
    }
  }, [open, subjectId])

  if (!subjectId || !subjectName) return null

  const handleToggleTopic = async (topic: TopicRecord) => {
    const isCurrentlyTicked = tickedIds.has(topic.id)
    try {
      await api.post(`/syllabus/topics/${topic.id}/toggle`, { is_done: !isCurrentlyTicked })
      setTickedIds((prev) => {
        const next = new Set(prev)
        if (isCurrentlyTicked) next.delete(topic.id)
        else next.add(topic.id)
        return next
      })
      if (!isCurrentlyTicked) {
        toast(`Ticked off "${topic.title}"! Revision scheduled for tomorrow.`, 'success')
      }
    } catch (err: unknown) {
      toast((err as Error).message || 'Failed to update topic', 'error')
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Syllabus Progress Prompt">
      <div className="space-y-4">
        {/* Congratulatory Banner */}
        <div className="p-3.5 bg-violet-50 rounded-xl border border-violet-100 flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-violet-600 text-white flex items-center justify-center shrink-0 mt-0.5">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">Nice study session!</h3>
            <p className="text-xs text-ink-muted mt-0.5">
              You completed <strong>{activityName}</strong> for <strong>{subjectName}</strong>.
              Did you finish any of these topics today?
            </p>
          </div>
        </div>

        {/* Pending Topics List */}
        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {loading && (
            <p className="text-xs text-ink-muted text-center py-4">Loading syllabus topics...</p>
          )}

          {!loading && topics.length === 0 && (
            <p className="text-xs text-ink-muted italic text-center py-4">
              All topics in {subjectName} are currently completed!
            </p>
          )}

          {!loading &&
            topics.map((t) => {
              const isTicked = tickedIds.has(t.id)

              return (
                <div
                  key={t.id}
                  onClick={() => handleToggleTopic(t)}
                  className={`p-2.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-2.5 ${
                    isTicked
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-surface-card border-surface-border text-ink hover:border-violet-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <motion.div
                      whileTap={{ scale: 0.85 }}
                      className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors shrink-0 ${
                        isTicked
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-surface-border bg-white'
                      }`}
                    >
                      {isTicked && <Check className="w-3.5 h-3.5" />}
                    </motion.div>

                    <div className="min-w-0 flex-1">
                      <p className={`text-xs font-semibold truncate ${isTicked ? 'line-through opacity-80' : ''}`}>
                        {t.title}
                      </p>
                      <p className="text-[10px] text-ink-muted truncate">{t.module_title}</p>
                    </div>
                  </div>

                  <span
                    className={`text-[9px] px-1.5 py-0.2 rounded font-medium uppercase shrink-0 ${
                      t.priority === 'high'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : t.priority === 'low'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {t.priority}
                  </span>
                </div>
              )
            })}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-surface-border">
          <button type="button" className="btn btn-primary text-xs" onClick={onClose}>
            {tickedIds.size > 0 ? 'Save & Continue' : 'No topics today, continue'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
