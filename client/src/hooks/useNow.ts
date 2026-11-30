import { useState, useEffect, useCallback } from 'react'
import { todayStr } from '../lib/utils'

export interface UseNowResult {
  now: Date
  systemToday: string
  mockTime: string | null
}

/**
 * Shared live time hook for Today page.
 * - Single timer ticking every 30s aligned to boundary
 * - Pauses on tab hidden and recalculates immediately on tab visible
 * - Detects midnight date rollover
 * - Supports ?mockTime=HH:mm query parameter for preview testing
 */
export function useNow(onMidnight?: (newToday: string) => void): UseNowResult {
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date())
  const [systemToday, setSystemToday] = useState<string>(() => todayStr())

  // Check for ?mockTime=HH:mm in URL
  const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
  const mockTimeParam = searchParams?.get('mockTime')
  const isValidMock = Boolean(mockTimeParam && /^([01]\d|2[0-3]):[0-5]\d$/.test(mockTimeParam))
  const mockTime: string | null = isValidMock && mockTimeParam ? mockTimeParam : null

  const tick = useCallback(() => {
    const d = new Date()
    setCurrentDate(d)

    const today = todayStr()
    setSystemToday(prev => {
      if (prev !== today) {
        onMidnight?.(today)
        return today
      }
      return prev
    })
  }, [onMidnight])

  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | null = null
    let intervalId: ReturnType<typeof setInterval> | null = null

    const scheduleTimer = () => {
      if (timerId) clearTimeout(timerId)
      if (intervalId) clearInterval(intervalId)

      const now = new Date()
      const msUntilBoundary = (30 - (now.getSeconds() % 30)) * 1000 - now.getMilliseconds()

      timerId = setTimeout(() => {
        tick()
        intervalId = setInterval(tick, 30_000)
      }, Math.max(50, msUntilBoundary))
    }

    const handleVisibility = () => {
      if (document.hidden) {
        if (timerId) clearTimeout(timerId)
        if (intervalId) clearInterval(intervalId)
        timerId = null
        intervalId = null
      } else {
        tick()
        scheduleTimer()
      }
    }

    scheduleTimer()
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      if (timerId) clearTimeout(timerId)
      if (intervalId) clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [tick])

  let effectiveNow = currentDate
  if (mockTime) {
    const [h, m] = mockTime.split(':').map(Number)
    const mockDate = new Date(currentDate)
    mockDate.setHours(h, m, 0, 0)
    effectiveNow = mockDate
  }

  return {
    now: effectiveNow,
    systemToday,
    mockTime,
  }
}
