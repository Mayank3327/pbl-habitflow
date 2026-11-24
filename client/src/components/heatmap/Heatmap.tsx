import { useState, useMemo } from 'react'
import { formatDate, dateStrToBit } from '../../lib/utils'
import { ExamPeriod } from '../../types/api'

export interface HeatmapDayData {
  date: string
  heatmap_level: number
  state: string
  pct: number | null
  is_rest: boolean
  completed: number
  missed: number
  skipped: number
  scheduled: number
}

interface HeatmapProps {
  days: HeatmapDayData[]
  year: number
  from: string
  to: string
  examPeriods?: ExamPeriod[]
  today: string
  selectedDate?: string | null
  onSelectDate?: (date: string) => void
}

export function Heatmap({
  days,
  year,
  from,
  to,
  examPeriods = [],
  today,
  selectedDate,
  onSelectDate,
}: HeatmapProps) {
  const [hoveredDay, setHoveredDay] = useState<{
    day: HeatmapDayData
    x: number
    y: number
    examName?: string
  } | null>(null)

  // Fast map lookup by YYYY-MM-DD
  const dayMap = useMemo(() => {
    const map = new Map<string, HeatmapDayData>()
    days.forEach((d) => map.set(d.date, d))
    return map
  }, [days])

  // Map dates falling inside exam periods
  const examDateMap = useMemo(() => {
    const map = new Map<string, string>()
    examPeriods.forEach((ep) => {
      // Find all dates within ep.start_date and ep.end_date
      const [sy, sm, sd] = ep.start_date.split('-').map(Number)
      const [ey, em, ed] = ep.end_date.split('-').map(Number)
      const cur = new Date(sy, sm - 1, sd)
      const end = new Date(ey, em - 1, ed)
      const pad = (n: number) => String(n).padStart(2, '0')
      while (cur <= end) {
        const dStr = `${cur.getFullYear()}-${pad(cur.getMonth() + 1)}-${pad(cur.getDate())}`
        map.set(dStr, ep.name)
        cur.setDate(cur.getDate() + 1)
      }
    })
    return map
  }, [examPeriods])

  // Build grid matrix
  const { weeks, monthLabels } = useMemo(() => {
    const [fy, fm, fd] = from.split('-').map(Number)
    const [ty, tm, td] = to.split('-').map(Number)
    const startDate = new Date(fy, fm - 1, fd)
    const endDate = new Date(ty, tm - 1, td)

    // Align start to the Monday of that week
    const startBit = dateStrToBit(from)
    startDate.setDate(startDate.getDate() - startBit)

    const pad = (n: number) => String(n).padStart(2, '0')
    const toStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

    const weeksList: Array<Array<{ date: string; isInRange: boolean }>> = []
    const mLabels: Array<{ col: number; label: string }> = []
    let currentWeek: Array<{ date: string; isInRange: boolean }> = []
    let lastMonth = -1

    const cursor = new Date(startDate)
    let colIndex = 0

    while (cursor <= endDate || currentWeek.length > 0) {
      const dStr = toStr(cursor)
      const inRange = dStr >= from && dStr <= to
      const month = cursor.getMonth()

      // Track first week where a new month begins
      if (month !== lastMonth && inRange && cursor.getDate() <= 14) {
        mLabels.push({
          col: colIndex,
          label: cursor.toLocaleString('default', { month: 'short' }),
        })
        lastMonth = month
      }

      currentWeek.push({ date: dStr, isInRange: inRange })

      if (currentWeek.length === 7) {
        weeksList.push(currentWeek)
        currentWeek = []
        colIndex++
      }

      cursor.setDate(cursor.getDate() + 1)
      if (cursor > endDate && currentWeek.length === 0) break
    }

    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        const dStr = toStr(cursor)
        currentWeek.push({ date: dStr, isInRange: false })
        cursor.setDate(cursor.getDate() + 1)
      }
      weeksList.push(currentWeek)
    }

    return { weeks: weeksList, monthLabels: mLabels }
  }, [from, to])

  const getCellColor = (data?: HeatmapDayData, isFuture?: boolean) => {
    if (!data || isFuture) return 'bg-gray-100/70 border border-gray-200/50'
    if (data.is_rest) return 'bg-[#E5E7EB]' // Neutral Grey (Rest Day)
    if (data.heatmap_level === 1) return 'bg-[#FFE4E6] border border-rose-300' // Soft Rose (Zero Day)
    if (data.heatmap_level === 2) return 'bg-[#DDD6FE]' // Light Violet (<40%)
    if (data.heatmap_level === 3) return 'bg-[#A78BFA]' // Mid Violet (40-69%)
    if (data.heatmap_level === 4) return 'bg-[#7C3AED]' // High Violet (70-89%)
    if (data.heatmap_level === 5) return 'bg-[#5B21B6]' // Top Violet (90%+)
    return 'bg-[#E5E7EB]'
  }

  const rowLabels = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun']

  return (
    <div className="relative overflow-x-auto pb-2 select-none">
      <div className="inline-block min-w-full">
        {/* Month labels header */}
        <div className="flex text-[11px] font-medium text-ink-muted mb-1 pl-8 relative h-4">
          {monthLabels.map((m, i) => (
            <span
              key={i}
              className="absolute truncate"
              style={{ left: `${m.col * 14 + 32}px` }}
            >
              {m.label}
            </span>
          ))}
        </div>

        {/* Heatmap Grid */}
        <div className="flex gap-1 items-start">
          {/* Day of Week labels */}
          <div className="grid grid-rows-7 gap-1 pr-1 text-[10px] font-semibold text-ink-faint w-7 shrink-0 text-right">
            {rowLabels.map((l, i) => (
              <div key={i} className="h-3 flex items-center justify-end">
                {l}
              </div>
            ))}
          </div>

          {/* Week Columns */}
          <div className="flex gap-1">
            {weeks.map((week, wIdx) => (
              <div key={wIdx} className="grid grid-rows-7 gap-1 shrink-0">
                {week.map((daySlot) => {
                  const date = daySlot.date
                  const isToday = date === today
                  const isSelected = selectedDate === date
                  const isFuture = date > today
                  const data = dayMap.get(date)
                  const examName = examDateMap.get(date)

                  if (!daySlot.isInRange) {
                    return <div key={date} className="w-3 h-3 rounded-xs opacity-0" />
                  }

                  const colorClass = getCellColor(data, isFuture)

                  return (
                    <div
                      key={date}
                      onClick={() => onSelectDate?.(date)}
                      onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect()
                        setHoveredDay({
                          day: data ?? {
                            date,
                            heatmap_level: isFuture ? -1 : 0,
                            state: isFuture ? 'future' : 'rest',
                            pct: null,
                            is_rest: false,
                            completed: 0,
                            missed: 0,
                            skipped: 0,
                            scheduled: 0,
                          },
                          x: rect.left + rect.width / 2,
                          y: rect.top,
                          examName,
                        })
                      }}
                      onMouseLeave={() => setHoveredDay(null)}
                      className={`relative w-3 h-3 rounded-xs cursor-pointer transition-transform hover:scale-125 hover:z-10 ${colorClass} ${
                        isToday ? 'ring-2 ring-violet-500 ring-offset-1 z-5' : ''
                      } ${isSelected ? 'ring-2 ring-ink ring-offset-1 z-5' : ''}`}
                    >
                      {/* Exam marker (subtle top dot) */}
                      {examName && (
                        <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-amber-500 border border-white" />
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-muted mt-4 pt-3 border-t border-surface-border">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#E5E7EB]" /> Rest Day
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#FFE4E6] border border-rose-300" /> Zero Day
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] ml-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 rounded-full" /> Exam Period
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <span>Less</span>
            <span className="w-2.5 h-2.5 rounded-xs bg-[#DDD6FE]" title="< 40%" />
            <span className="w-2.5 h-2.5 rounded-xs bg-[#A78BFA]" title="40-69%" />
            <span className="w-2.5 h-2.5 rounded-xs bg-[#7C3AED]" title="70-89%" />
            <span className="w-2.5 h-2.5 rounded-xs bg-[#5B21B6]" title="90%+" />
            <span>More</span>
          </div>
        </div>
      </div>

      {/* Floating Hover Tooltip */}
      {hoveredDay && (
        <div
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-full mb-2 bg-ink text-white text-xs px-2.5 py-1.5 rounded-lg shadow-xl space-y-0.5 whitespace-nowrap"
          style={{
            left: `${hoveredDay.x}px`,
            top: `${hoveredDay.y - 6}px`,
          }}
        >
          <div className="font-semibold text-white">
            {formatDate(hoveredDay.day.date, 'EEEE, MMM d, yyyy')}
          </div>

          {hoveredDay.examName && (
            <div className="text-amber-300 font-medium text-[11px]">
              📝 {hoveredDay.examName}
            </div>
          )}

          <div className="text-gray-300 text-[11px]">
            {hoveredDay.day.state === 'future' ? (
              'Future date'
            ) : hoveredDay.day.is_rest ? (
              'Rest Day'
            ) : hoveredDay.day.state === 'zero' ? (
              <span className="text-rose-300">Zero Day (0 completed, {hoveredDay.day.missed} missed)</span>
            ) : (
              <span>
                {Math.round((hoveredDay.day.pct ?? 0) * 100)}% ({hoveredDay.day.completed}/{hoveredDay.day.scheduled} completed)
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
