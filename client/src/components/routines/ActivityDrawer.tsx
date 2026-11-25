import { useState, useEffect } from 'react'
import { Drawer } from '../ui/Drawer'
import { Routine, Subject, Activity, TargetType } from '../../types/api'
import { WEEKDAY_LABELS, maskHasBit, toggleMaskBit } from '../../lib/utils'
import { Info, Check, Clock, Hash } from 'lucide-react'

interface ActivityDrawerProps {
  open: boolean
  onClose: () => void
  routines: Routine[]
  subjects: Subject[]
  initialData?: Activity | null
  defaultRoutineId?: number | null
  onSave: (data: {
    routine_id: number
    subject_id?: number | null
    name: string
    description?: string | null
    target_type: TargetType
    target_value?: number | null
    target_unit?: string | null
    weekdays: number
    start_time?: string | null
    end_time?: string | null
  }) => Promise<void>
}

export function ActivityDrawer({
  open,
  onClose,
  routines,
  subjects,
  initialData,
  defaultRoutineId,
  onSave,
}: ActivityDrawerProps) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [routineId, setRoutineId] = useState<number>(defaultRoutineId || (routines[0]?.id ?? 1))
  const [subjectId, setSubjectId] = useState<number | null>(null)
  const [targetType, setTargetType] = useState<TargetType>('check')
  const [targetValue, setTargetValue] = useState<number | ''>('')
  const [targetUnit, setTargetUnit] = useState('')
  const [weekdays, setWeekdays] = useState<number>(127) // All 7 days default
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (initialData) {
      setName(initialData.name)
      setDescription(initialData.description || '')
      setRoutineId(initialData.routine_id)
      setSubjectId(initialData.subject_id)
      setTargetType(initialData.target_type)
      setTargetValue(initialData.target_value ?? '')
      setTargetUnit(initialData.target_unit ?? '')
      setWeekdays(initialData.weekdays)
      setStartTime(initialData.start_time || '')
      setEndTime(initialData.end_time || '')
    } else {
      setName('')
      setDescription('')
      setRoutineId(defaultRoutineId || (routines[0]?.id ?? 1))
      setSubjectId(null)
      setTargetType('check')
      setTargetValue('')
      setTargetUnit('')
      setWeekdays(127)
      setStartTime('')
      setEndTime('')
    }
    setError(null)
  }, [initialData, defaultRoutineId, routines, open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Please provide an activity name')
      return
    }
    if (weekdays === 0) {
      setError('Please select at least one scheduled day')
      return
    }
    if ((targetType === 'count' || targetType === 'duration') && !targetValue) {
      setError(`Please specify a target value for ${targetType}`)
      return
    }

    const hasStart = !!startTime.trim()
    const hasEnd = !!endTime.trim()
    if ((hasStart && !hasEnd) || (!hasStart && hasEnd)) {
      setError('Please provide both start and end times, or leave both empty')
      return
    }
    if (hasStart && hasEnd && endTime <= startTime) {
      setError('End time must be after start time')
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      await onSave({
        routine_id: routineId,
        subject_id: subjectId,
        name: name.trim(),
        description: description.trim() || null,
        target_type: targetType,
        target_value: targetValue === '' ? null : Number(targetValue),
        target_unit: targetType === 'duration' ? (targetUnit.trim() || 'min') : (targetUnit.trim() || null),
        weekdays,
        start_time: hasStart ? startTime.trim() : null,
        end_time: hasEnd ? endTime.trim() : null,
      })
      onClose()
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to save activity')
    } finally {
      setSubmitting(false)
    }
  }

  const handleWeekdayToggle = (bit: number) => {
    setWeekdays(prev => toggleMaskBit(prev, bit))
  }

  const selectEveryday = () => setWeekdays(127)
  const selectWeekdaysOnly = () => setWeekdays(31) // Mon-Fri
  const selectWeekendsOnly = () => setWeekdays(96) // Sat-Sun

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={initialData ? 'Edit Activity' : 'Add Activity'}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-3 text-xs bg-rose-50 text-rose-600 rounded-lg border border-rose-100">
            {error}
          </div>
        )}

        {/* Routine Selector */}
        <div>
          <label className="label">Routine</label>
          <select
            className="input"
            value={routineId}
            onChange={(e) => setRoutineId(Number(e.target.value))}
          >
            {routines.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        {/* Activity Name */}
        <div>
          <label className="label">Activity Name</label>
          <input
            type="text"
            className="input"
            placeholder="e.g. DSA Lecture & Practice, Drink 2.5L Water"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>

        {/* Description */}
        <div>
          <label className="label">Description (Optional)</label>
          <textarea
            className="input min-h-[64px] resize-none"
            placeholder="Helpful notes or links for this activity..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {/* Subject Tag */}
        <div>
          <label className="label">Subject Tag (Optional)</label>
          <select
            className="input"
            value={subjectId === null ? '' : subjectId}
            onChange={(e) => setSubjectId(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">No subject (General habit)</option>
            {subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>

        {/* Target Type */}
        <div>
          <label className="label">Target Type</label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              className={`flex flex-col items-center justify-center p-2.5 rounded-lg border text-xs font-medium transition-all ${
                targetType === 'check'
                  ? 'border-violet-500 bg-violet-50 text-violet-700 shadow-sm'
                  : 'border-surface-border bg-white text-ink-muted hover:bg-surface-bg'
              }`}
              onClick={() => {
                setTargetType('check')
                setTargetValue('')
                setTargetUnit('')
              }}
            >
              <Check className="w-4 h-4 mb-1" />
              <span>Simple Check</span>
            </button>

            <button
              type="button"
              className={`flex flex-col items-center justify-center p-2.5 rounded-lg border text-xs font-medium transition-all ${
                targetType === 'duration'
                  ? 'border-violet-500 bg-violet-50 text-violet-700 shadow-sm'
                  : 'border-surface-border bg-white text-ink-muted hover:bg-surface-bg'
              }`}
              onClick={() => {
                setTargetType('duration')
                if (!targetValue) setTargetValue(45)
                if (!targetUnit) setTargetUnit('min')
              }}
            >
              <Clock className="w-4 h-4 mb-1" />
              <span>Duration</span>
            </button>

            <button
              type="button"
              className={`flex flex-col items-center justify-center p-2.5 rounded-lg border text-xs font-medium transition-all ${
                targetType === 'count'
                  ? 'border-violet-500 bg-violet-50 text-violet-700 shadow-sm'
                  : 'border-surface-border bg-white text-ink-muted hover:bg-surface-bg'
              }`}
              onClick={() => {
                setTargetType('count')
                if (!targetValue) setTargetValue(5)
                if (!targetUnit) setTargetUnit('items')
              }}
            >
              <Hash className="w-4 h-4 mb-1" />
              <span>Count</span>
            </button>
          </div>
        </div>

        {/* Target Details (if count or duration) */}
        {targetType !== 'check' && (
          <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-surface-bg border border-surface-border">
            <div>
              <label className="text-xs font-medium text-ink-muted mb-1 block">
                {targetType === 'duration' ? 'Target Minutes' : 'Target Count'}
              </label>
              <input
                type="number"
                min="1"
                className="input py-1.5 text-sm"
                placeholder={targetType === 'duration' ? 'e.g. 45' : 'e.g. 5'}
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-ink-muted mb-1 block">Unit</label>
              <input
                type="text"
                className="input py-1.5 text-sm"
                placeholder={targetType === 'duration' ? 'min' : 'pages, cards, etc.'}
                value={targetUnit}
                onChange={(e) => setTargetUnit(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* Weekday Selector */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="label mb-0">Scheduled Days</label>
            <div className="flex gap-2 text-[11px] text-violet-600">
              <button type="button" onClick={selectEveryday} className="hover:underline">
                Everyday
              </button>
              <span>•</span>
              <button type="button" onClick={selectWeekdaysOnly} className="hover:underline">
                Mon-Fri
              </button>
              <span>•</span>
              <button type="button" onClick={selectWeekendsOnly} className="hover:underline">
                Weekends
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {WEEKDAY_LABELS.map((day, idx) => {
              const active = maskHasBit(weekdays, idx)
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleWeekdayToggle(idx)}
                  className={`py-2 text-xs font-semibold rounded-lg border transition-all ${
                    active
                      ? 'border-violet-500 bg-violet-500 text-white shadow-sm'
                      : 'border-surface-border bg-white text-ink-muted hover:bg-surface-bg'
                  }`}
                >
                  {day}
                </button>
              )
            })}
          </div>
        </div>

        {/* Scheduled Time Window */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="label mb-0 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-ink-muted" />
              Scheduled Time Window
            </label>
            {(startTime || endTime) && (
              <button
                type="button"
                onClick={() => {
                  setStartTime('')
                  setEndTime('')
                  setError(null)
                }}
                className="text-xs text-violet-600 hover:text-violet-700 hover:underline font-medium"
              >
                Clear times
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-ink-muted mb-1 block">Start time</label>
              <input
                type="time"
                className="input py-1.5 text-sm"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value)
                  setError(null)
                }}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-ink-muted mb-1 block">End time</label>
              <input
                type="time"
                className="input py-1.5 text-sm"
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value)
                  setError(null)
                }}
              />
            </div>
          </div>
          <p className="text-[11px] text-ink-muted mt-1.5">
            Optional. Shows a live progress bar on the Today page. Changes apply from today.
          </p>
        </div>

        {/* Historical Accuracy Notice */}
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-violet-50/70 border border-violet-100 text-xs text-violet-800">
          <Info className="w-4 h-4 shrink-0 text-violet-600 mt-0.5" />
          <p>
            <strong>Changes apply from today.</strong> Past records, streaks, and analytics are not changed.
          </p>
        </div>

        {/* Submit Actions */}
        <div className="flex justify-end gap-2 pt-4 border-t border-surface-border">
          <button type="button" onClick={onClose} className="btn-ghost" disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : initialData ? 'Save Changes' : 'Create Activity'}
          </button>
        </div>
      </form>
    </Drawer>
  )
}
