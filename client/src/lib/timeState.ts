export interface TimeStateInput {
  now: Date | string
  rowDate: string
  startTime?: string | null
  endTime?: string | null
  status: string
  today?: string
}

export interface TimeStateResult {
  phase: 'none' | 'upcoming' | 'in_progress' | 'ended' | 'overdue' | 'completed'
  progress: number // 0..1
  label: string
}

function getLocalDateString(d: Date): string {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseTimeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/**
 * Pure time-state function for scheduled activity indicators.
 * Deterministic and free of DB calls or side-effects.
 */
export function getTimeState({
  now,
  rowDate,
  startTime,
  endTime,
  status,
  today: passedToday,
}: TimeStateInput): TimeStateResult {
  // a) No start/end times: phase 'none'. Row keeps existing appearance exactly.
  if (!startTime || !endTime) {
    return { phase: 'none', progress: 0, label: '' }
  }

  const normStatus = (status || '').toLowerCase()

  // b) If the row's status is Completed: phase 'completed', progress 1
  if (normStatus === 'completed') {
    return { phase: 'completed', progress: 1, label: 'Completed' }
  }

  // c) If the row's status is Skipped or Missed: indicator muted and fixed, progress 0
  if (normStatus === 'skipped') {
    return { phase: 'ended', progress: 0, label: 'Skipped' }
  }
  if (normStatus === 'missed') {
    return { phase: 'ended', progress: 0, label: 'Missed' }
  }

  const today = passedToday ?? (now instanceof Date ? getLocalDateString(now) : getLocalDateString(new Date()))

  // d) Past dates (rowDate before today): static final state with time range label
  if (rowDate < today) {
    return { phase: 'ended', progress: 1, label: `${startTime} to ${endTime}` }
  }

  // e) Future dates: indicator grey at 0, label "Upcoming" with time range
  if (rowDate > today) {
    return { phase: 'upcoming', progress: 0, label: `Upcoming • ${startTime} to ${endTime}` }
  }

  // f) Today and status Pending:
  let currentMinutes: number
  if (typeof now === 'string') {
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(now)) {
      currentMinutes = parseTimeToMinutes(now)
    } else {
      const d = new Date(now)
      currentMinutes = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60
    }
  } else {
    currentMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60
  }

  const startMinutes = parseTimeToMinutes(startTime)
  const endMinutes = parseTimeToMinutes(endTime)

  // - now before start: 'upcoming', progress 0, grey indicator
  if (currentMinutes < startMinutes) {
    const diff = Math.max(1, Math.round(startMinutes - currentMinutes))
    const label = diff <= 180 ? `Starts in ${diff} min` : `Starts at ${startTime}`
    return { phase: 'upcoming', progress: 0, label }
  }

  // - now between start and end: 'in_progress', progress = (now - start) / (end - start)
  if (currentMinutes <= endMinutes) {
    const totalDuration = endMinutes - startMinutes
    const elapsed = currentMinutes - startMinutes
    const progress = totalDuration > 0 ? Math.max(0, Math.min(1, elapsed / totalDuration)) : 1
    const minLeft = Math.max(1, Math.ceil(endMinutes - currentMinutes))
    return {
      phase: 'in_progress',
      progress,
      label: `In progress • ${minLeft} min left`,
    }
  }

  // - now after end and still Pending: 'overdue', progress 1
  return {
    phase: 'overdue',
    progress: 1,
    label: 'Overdue',
  }
}
