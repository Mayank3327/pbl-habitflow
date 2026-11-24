import { format, parseISO } from 'date-fns'

/** Format a YYYY-MM-DD string for display */
export function formatDate(date: string, fmt = 'MMM d, yyyy') {
  return format(parseISO(date), fmt)
}

/** Today as YYYY-MM-DD local */
export function todayStr(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

/** Convert a Date to YYYY-MM-DD local string */
export function toDateStr(d: Date): string {
  return format(d, 'yyyy-MM-dd')
}

/** Weekday bitmask helpers (bit0=Mon, bit6=Sun) */
export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function dateStrToBit(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number)
  const jsDay = new Date(y, m - 1, d).getDay()
  return (jsDay + 6) % 7
}

export function maskHasBit(mask: number, bit: number) {
  return (mask & (1 << bit)) !== 0
}

export function toggleMaskBit(mask: number, bit: number) {
  return mask ^ (1 << bit)
}

export function maskToLabels(mask: number) {
  return WEEKDAY_LABELS.filter((_, i) => maskHasBit(mask, i))
}

/** Clamp a number */
export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

/** Format minutes as "1h 30m" */
export function formatMinutes(m: number): string {
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  const rem = m % 60
  return rem === 0 ? `${h}h` : `${h}h ${rem}m`
}

/** Percentage as "72%" */
export function pctStr(n: number | null): string {
  if (n == null) return '—'
  return `${Math.round(n * 100)}%`
}

/** Heatmap level → Tailwind bg class */
export function hmLevelClass(level: number, isToday = false): string {
  if (isToday) return 'ring-2 ring-violet-500'
  switch (level) {
    case 0: return 'bg-hm-rest'
    case 1: return 'bg-hm-zero'
    case 2: return 'bg-hm-low'
    case 3: return 'bg-hm-mid'
    case 4: return 'bg-hm-high'
    case 5: return 'bg-hm-top'
    default: return 'bg-hm-rest'
  }
}

/** Status colour classes */
export const STATUS_STYLES = {
  completed: { chip: 'chip-completed', dot: 'bg-violet-500', text: 'text-violet-600' },
  skipped:   { chip: 'chip-skipped',   dot: 'bg-amber-500',  text: 'text-amber-600'  },
  missed:    { chip: 'chip-missed',    dot: 'bg-rose-500',   text: 'text-rose-600'   },
  pending:   { chip: 'chip-pending',   dot: 'bg-gray-300',   text: 'text-ink-muted'  },
} as const
