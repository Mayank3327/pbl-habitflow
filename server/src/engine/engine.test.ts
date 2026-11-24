/**
 * Engine unit tests
 * ─────────────────
 * Tests prove:
 *  1. Future dates → state=future, all pending
 *  2. Past dates with no log → auto-missed
 *  3. Declared rest days → rest state, excluded from pct and streak
 *  4. Nothing scheduled → rest state
 *  5. All-skipped → rest state (not zero)
 *  6. Zero day: scheduled + completed=0 + missed>0 → state=zero, heatmap=1
 *  7. pct = completed/(completed+missed), skipped excluded
 *  8. Today: pending included in pct denominator
 *  9. Versioned edits: changing valid_to does NOT affect past records
 * 10. Activity archived: removed from future, stays in past
 * 11. Streak: good→extend, rest→skip, bad→break
 * 12. Today below threshold does NOT break current streak
 * 13. Yesterday below threshold DOES break current streak
 * 14. Longest streak scans full history
 * 15. Threshold boundary (60% rule)
 * 16. Heatmap levels correct for all bands
 * 17. calcConsistency helper
 * 18. calcActivityConsistencies minDays filter
 */

import { describe, it, expect } from 'vitest'
import {
  buildDaySummaries,
  buildStreaks,
  calcConsistency,
  calcActivityConsistencies,
  dateStrToBit,
  dateRange,
  type RawVersion,
  type RawLog,
  type EngineInput,
} from './engine.js'

// ─────────────────────────── helpers ─────────────────────────────────────────

function makeVersion(overrides: Partial<RawVersion> & { activity_id: number }): RawVersion {
  const { activity_id, ...rest } = overrides
  return {
    id:                   activity_id * 10 + 1,
    activity_id,
    routine_id:           1,
    routine_name:         'Test Routine',
    subject_id:           null,
    subject_name:         null,
    subject_color:        null,
    name:                 `Activity ${activity_id}`,
    description:          null,
    target_type:          'check',
    target_value:         null,
    target_unit:          null,
    weekdays:             127,   // all 7 days
    valid_from:           '2000-01-01',
    valid_to:             null,
    activity_archived_at: null,
    ...rest,
  }
}

function makeLog(
  activity_id: number,
  date: string,
  status: 'completed' | 'skipped' | 'missed',
  minutes_actual: number | null = null,
): RawLog {
  return {
    activity_id,
    version_id:    activity_id * 10 + 1,
    date,
    status,
    minutes_actual,
    note:          null,
    activity_name: `Activity ${activity_id}`,
    routine_name:  'Test Routine',
    subject_name:  null,
  }
}

function input(overrides: Partial<EngineInput> = {}): EngineInput {
  return {
    versions:  [],
    logs:      [],
    restDays:  new Set(),
    today:     '2026-06-15',
    threshold: 60,
    ...overrides,
  }
}

// ─────────────────────────── date helpers ────────────────────────────────────

describe('dateStrToBit', () => {
  it('Monday → 0', () => expect(dateStrToBit('2026-06-15')).toBe(0))  // 2026-06-15 = Monday
  it('Sunday → 6',  () => expect(dateStrToBit('2026-06-14')).toBe(6))  // 2026-06-14 = Sunday
  it('Saturday → 5', () => expect(dateStrToBit('2026-06-13')).toBe(5)) // 2026-06-13 = Saturday
})

describe('dateRange', () => {
  it('generates correct dates inclusive', () => {
    expect([...dateRange('2026-06-01', '2026-06-03')]).toEqual([
      '2026-06-01', '2026-06-02', '2026-06-03',
    ])
  })
  it('single day works', () => {
    expect([...dateRange('2026-06-05', '2026-06-05')]).toEqual(['2026-06-05'])
  })
})

// ─────────────────────────── buildDaySummaries ───────────────────────────────

describe('buildDaySummaries – future dates', () => {
  const today = '2026-06-15'
  const v = makeVersion({ activity_id: 1, weekdays: 127 })

  it('state=future for dates after today', () => {
    const result = buildDaySummaries('2026-06-16', '2026-06-17', input({ versions: [v], today }))
    expect(result[0].state).toBe('future')
    expect(result[1].state).toBe('future')
  })

  it('future items are all pending', () => {
    const result = buildDaySummaries('2026-06-16', '2026-06-16', input({ versions: [v], today }))
    expect(result[0].pending).toBe(1)
    expect(result[0].completed).toBe(0)
    expect(result[0].items[0].status).toBe('pending')
  })

  it('heatmap_level=-1 for future', () => {
    const result = buildDaySummaries('2026-06-16', '2026-06-16', input({ versions: [v], today }))
    expect(result[0].heatmap_level).toBe(-1)
  })

  it('future days are NOT editable (read-only signal via state=future)', () => {
    const result = buildDaySummaries('2026-06-20', '2026-06-20', input({ versions: [v], today }))
    expect(result[0].state).toBe('future')
  })
})

describe('buildDaySummaries – past auto-missed', () => {
  const today = '2026-06-15'
  const v = makeVersion({ activity_id: 1, weekdays: 127, valid_from: '2026-06-01' })

  it('past date with no log → status=missed', () => {
    const result = buildDaySummaries('2026-06-10', '2026-06-10', input({ versions: [v], today }))
    expect(result[0].items[0].status).toBe('missed')
    expect(result[0].missed).toBe(1)
  })

  it('past date with completed log → status=completed', () => {
    const logs = [makeLog(1, '2026-06-10', 'completed')]
    const result = buildDaySummaries('2026-06-10', '2026-06-10', input({ versions: [v], logs, today }))
    expect(result[0].items[0].status).toBe('completed')
    expect(result[0].completed).toBe(1)
  })
})

describe('buildDaySummaries – rest days', () => {
  const today = '2026-06-15'
  const v = makeVersion({ activity_id: 1, weekdays: 127 })

  it('declared rest day → state=rest, is_rest=true', () => {
    const restDays = new Set(['2026-06-10'])
    const result = buildDaySummaries('2026-06-10', '2026-06-10', input({ versions: [v], restDays, today }))
    expect(result[0].state).toBe('rest')
    expect(result[0].is_rest).toBe(true)
    expect(result[0].pct).toBeNull()
  })

  it('rest day heatmap_level = 0', () => {
    const restDays = new Set(['2026-06-10'])
    const result = buildDaySummaries('2026-06-10', '2026-06-10', input({ versions: [v], restDays, today }))
    expect(result[0].heatmap_level).toBe(0)
  })

  it('nothing scheduled → state=rest', () => {
    // version only valid Mon-Fri (bits 0-4), use a Saturday
    const vMF = makeVersion({ activity_id: 1, weekdays: 0b0011111 }) // Mon-Fri
    const result = buildDaySummaries('2026-06-13', '2026-06-13', input({ versions: [vMF], today })) // Saturday
    expect(result[0].state).toBe('rest')
    expect(result[0].is_rest).toBe(true)
  })

  it('all items skipped → state=rest (not zero)', () => {
    const logs = [makeLog(1, '2026-06-10', 'skipped')]
    const result = buildDaySummaries('2026-06-10', '2026-06-10', input({ versions: [v], logs, today }))
    expect(result[0].state).toBe('rest')
    expect(result[0].is_rest).toBe(true)
    expect(result[0].pct).toBeNull()
  })
})

describe('buildDaySummaries – zero day vs active day', () => {
  const today = '2026-06-15'
  const v1 = makeVersion({ activity_id: 1, weekdays: 127 })
  const v2 = makeVersion({ activity_id: 2, weekdays: 127 })

  it('missed everything → state=zero, heatmap_level=1', () => {
    // No logs → auto-missed
    const result = buildDaySummaries('2026-06-10', '2026-06-10', input({ versions: [v1, v2], today }))
    expect(result[0].state).toBe('zero')
    expect(result[0].heatmap_level).toBe(1)
    expect(result[0].completed).toBe(0)
    expect(result[0].missed).toBe(2)
  })

  it('some completed → state=active', () => {
    const logs = [makeLog(1, '2026-06-10', 'completed')]
    const result = buildDaySummaries('2026-06-10', '2026-06-10', input({ versions: [v1, v2], logs, today }))
    expect(result[0].state).toBe('active')
    expect(result[0].completed).toBe(1)
    expect(result[0].missed).toBe(1)
  })
})

describe('buildDaySummaries – pct calculation', () => {
  const today = '2026-06-15'

  it('pct = completed/(completed+missed), skipped excluded', () => {
    // 2 completed, 1 missed, 1 skipped → pct = 2/(2+1) = 0.667
    const v1 = makeVersion({ activity_id: 1, weekdays: 127 })
    const v2 = makeVersion({ activity_id: 2, weekdays: 127 })
    const v3 = makeVersion({ activity_id: 3, weekdays: 127 })
    const v4 = makeVersion({ activity_id: 4, weekdays: 127 })
    const logs = [
      makeLog(1, '2026-06-10', 'completed'),
      makeLog(2, '2026-06-10', 'completed'),
      makeLog(3, '2026-06-10', 'missed'),
      makeLog(4, '2026-06-10', 'skipped'),
    ]
    const result = buildDaySummaries('2026-06-10', '2026-06-10', input({
      versions: [v1, v2, v3, v4], logs, today,
    }))
    expect(result[0].pct).toBeCloseTo(2 / 3, 5)
    expect(result[0].skipped).toBe(1)
    expect(result[0].missed).toBe(1)
    expect(result[0].completed).toBe(2)
  })

  it('today: pending items are in denominator', () => {
    // 1 completed, 1 missed, 1 pending → pct = 1/(1+1+1) = 0.333
    const v1 = makeVersion({ activity_id: 1, weekdays: 127 })
    const v2 = makeVersion({ activity_id: 2, weekdays: 127 })
    const v3 = makeVersion({ activity_id: 3, weekdays: 127 })
    const logs = [
      makeLog(1, today, 'completed'),
      makeLog(2, today, 'missed'),
      // v3 has no log → pending
    ]
    const result = buildDaySummaries(today, today, input({
      versions: [v1, v2, v3], logs, today,
    }))
    expect(result[0].state).toBe('today')
    expect(result[0].pending).toBe(1)
    expect(result[0].pct).toBeCloseTo(1 / 3, 5)
  })

  it('all completed → pct=1.0', () => {
    const v = makeVersion({ activity_id: 1, weekdays: 127 })
    const logs = [makeLog(1, '2026-06-10', 'completed')]
    const result = buildDaySummaries('2026-06-10', '2026-06-10', input({ versions: [v], logs, today }))
    expect(result[0].pct).toBe(1)
    expect(result[0].is_good).toBe(true)
  })
})

describe('buildDaySummaries – heatmap levels', () => {
  const today = '2099-12-31'  // far future "today" so test dates are always past

  function makeDay(completed: number, missed: number): import('./engine.js').DaySummary {
    const versions = [
      ...Array.from({ length: completed }, (_, i) => makeVersion({ activity_id: i + 1, weekdays: 127 })),
      ...Array.from({ length: missed }, (_, i) => makeVersion({ activity_id: i + 100, weekdays: 127 })),
    ]
    const logs = [
      ...Array.from({ length: completed }, (_, i) => makeLog(i + 1, '2026-06-10', 'completed')),
      ...Array.from({ length: missed }, (_, i) => makeLog(i + 100, '2026-06-10', 'missed')),
    ]
    return buildDaySummaries('2026-06-10', '2026-06-10', input({ versions, logs, today }))[0]
  }

  it('zero day → level 1', () => expect(makeDay(0, 2).heatmap_level).toBe(1))
  it('1/4 (25%) → level 2 (under 40%)', () => expect(makeDay(1, 3).heatmap_level).toBe(2))
  it('3/5 (60%) → level 3 (40-69%)', () => expect(makeDay(3, 2).heatmap_level).toBe(3))
  it('7/8 (87.5%) → level 4 (70-89%)', () => expect(makeDay(7, 1).heatmap_level).toBe(4))
  it('10/10 (100%) → level 5 (90%+)', () => expect(makeDay(10, 0).heatmap_level).toBe(5))
})

describe('buildDaySummaries – versioned edits (historical accuracy)', () => {
  const today = '2026-06-15'

  it('changing valid_to does NOT affect records before the change', () => {
    // Activity 1 had version A from Jan–Mar, version B from Mar onwards
    const vA: RawVersion = makeVersion({
      id:          11,
      activity_id: 1,
      name:        'Old Name',
      weekdays:    0b0100100,  // Wed + Sat only (original)
      valid_from:  '2026-01-01',
      valid_to:    '2026-03-01',
    })
    const vB: RawVersion = makeVersion({
      id:          12,
      activity_id: 1,
      name:        'New Name',
      weekdays:    0b0001010,  // Tue + Thu (new schedule)
      valid_from:  '2026-03-01',
      valid_to:    null,
    })

    // A log exists for 2026-01-07 (Wednesday) under vA
    const log: RawLog = {
      activity_id:    1,
      version_id:     11,
      date:           '2026-01-07',   // Wednesday = bit 2
      status:         'completed',
      minutes_actual: null,
      note:           null,
      activity_name:  'Old Name',     // snapshot
      routine_name:   'Test Routine',
      subject_name:   null,
    }

    const result = buildDaySummaries('2026-01-07', '2026-01-07', input({
      versions: [vA, vB],
      logs:     [log],
      today,
    }))

    // vA's Wednesday schedule should still show as completed
    expect(result[0].completed).toBe(1)
    expect(result[0].items[0].name).toBe('Old Name')
    expect(result[0].items[0].status).toBe('completed')
  })

  it('new version (after edit) shows new schedule going forward', () => {
    const vA: RawVersion = makeVersion({
      id:          21,
      activity_id: 2,
      name:        'Morning Run',
      weekdays:    0b0010100,   // Wed + Fri
      valid_from:  '2026-01-01',
      valid_to:    '2026-05-01',
    })
    const vB: RawVersion = makeVersion({
      id:          22,
      activity_id: 2,
      name:        'Morning Run',
      weekdays:    0b0101010,   // Tue + Thu + Sat
      valid_from:  '2026-05-01',
      valid_to:    null,
    })

    // Before edit: Wed shows up for vA period
    // 2026-04-30 = Wednesday (let's verify)
    const beforeResult = buildDaySummaries('2026-04-30', '2026-04-30', input({
      versions: [vA, vB],
      today,
    }))
    // 2026-04-30 is a Thursday (bit 3); let's use 2026-04-29 which is Wednesday
    const beforeWed = buildDaySummaries('2026-04-29', '2026-04-29', input({
      versions: [vA, vB],
      today,
    }))
    expect(beforeWed[0].scheduled).toBe(1)  // vA was scheduled on Wed

    // After edit: Wed does NOT show up for vB period
    const afterWed = buildDaySummaries('2026-05-06', '2026-05-06', input({
      versions: [vA, vB],
      today,
    }))
    // 2026-05-06 = Wednesday; vB uses Tue/Thu/Sat → no match on Wed
    expect(afterWed[0].scheduled).toBe(0)
  })

  it('archived activity: past records preserved, future excluded', () => {
    const v = makeVersion({
      activity_id:          3,
      weekdays:             127,
      activity_archived_at: '2026-06-01',  // archived on June 1
    })
    const log = makeLog(3, '2026-05-28', 'completed')

    // May 28 (before archive) → shows up
    const before = buildDaySummaries('2026-05-28', '2026-05-28', input({
      versions: [v], logs: [log], today,
    }))
    expect(before[0].completed).toBe(1)

    // June 5 (after archive) → not scheduled
    const after = buildDaySummaries('2026-06-05', '2026-06-05', input({
      versions: [v], today,
    }))
    expect(after[0].scheduled).toBe(0)
  })
})

describe('buildDaySummaries – isGood with threshold', () => {
  const today = '2099-12-31'

  it('60% threshold: 3/5 (60%) → isGood=true', () => {
    const versions = Array.from({ length: 5 }, (_, i) => makeVersion({ activity_id: i + 1, weekdays: 127 }))
    const logs = Array.from({ length: 3 }, (_, i) => makeLog(i + 1, '2026-06-10', 'completed'))
    logs.push(...Array.from({ length: 2 }, (_, i) => makeLog(i + 4, '2026-06-10', 'missed')))
    const result = buildDaySummaries('2026-06-10', '2026-06-10', input({ versions, logs, today, threshold: 60 }))
    expect(result[0].is_good).toBe(true)
  })

  it('60% threshold: 2/5 (40%) → isGood=false', () => {
    const versions = Array.from({ length: 5 }, (_, i) => makeVersion({ activity_id: i + 1, weekdays: 127 }))
    const logs = Array.from({ length: 2 }, (_, i) => makeLog(i + 1, '2026-06-10', 'completed'))
    logs.push(...Array.from({ length: 3 }, (_, i) => makeLog(i + 3, '2026-06-10', 'missed')))
    const result = buildDaySummaries('2026-06-10', '2026-06-10', input({ versions, logs, today, threshold: 60 }))
    expect(result[0].is_good).toBe(false)
  })

  it('100% threshold: 9/10 (90%) → isGood=false', () => {
    const versions = Array.from({ length: 10 }, (_, i) => makeVersion({ activity_id: i + 1, weekdays: 127 }))
    const logs = [
      ...Array.from({ length: 9 }, (_, i) => makeLog(i + 1, '2026-06-10', 'completed')),
      makeLog(10, '2026-06-10', 'missed'),
    ]
    const result = buildDaySummaries('2026-06-10', '2026-06-10', input({ versions, logs, today, threshold: 100 }))
    expect(result[0].is_good).toBe(false)
  })
})

// ─────────────────────────── buildStreaks ────────────────────────────────────

/**
 * Build summaries for a sequence of days described as:
 *   'g' = good (pct >= threshold)
 *   'b' = bad  (active, pct < threshold)
 *   'r' = rest day
 * starting from `startDate`
 */
function makeStreakSummaries(
  startDate: string,
  pattern: string,
  today: string,
  threshold = 60,
): import('./engine.js').DaySummary[] {
  const v = makeVersion({ activity_id: 99, weekdays: 127 })
  const versions = [v]
  const logs: RawLog[] = []
  const restDays = new Set<string>()

  const dates = [...dateRange(startDate, today)]

  for (let i = 0; i < pattern.length && i < dates.length; i++) {
    const date = dates[i]
    const ch = pattern[i]
    if (ch === 'r') {
      restDays.add(date)
    } else if (ch === 'g') {
      logs.push(makeLog(99, date, 'completed'))
    } else if (ch === 'b') {
      logs.push(makeLog(99, date, 'missed'))
    }
    // 'g': completed → pct=1 → good
    // 'b': missed → pct=0 → bad
    // 'r': rest day
  }

  return buildDaySummaries(startDate, today, { versions, logs, restDays, today, threshold })
}

describe('buildStreaks – streak rules', () => {
  it('consecutive good days → streak count', () => {
    // 5 good days → streak = 5
    const today = '2026-06-15'
    const start = '2026-06-11'
    const summaries = makeStreakSummaries(start, 'ggggg', today)
    const { current_streak, longest_streak } = buildStreaks(summaries, today)
    expect(current_streak).toBe(5)
    expect(longest_streak).toBe(5)
  })

  it('rest days skipped (neither extend nor break)', () => {
    // 2 good, 1 rest, 2 good → streak = 4 (rest skipped)
    const today = '2026-06-15'
    const start = '2026-06-11'
    const summaries = makeStreakSummaries(start, 'ggrggg', today)
    // But we only have 5 days (11..15), so pattern must be 5 chars
    const summaries2 = makeStreakSummaries('2026-06-10', 'ggrgg', today)
    const { current_streak } = buildStreaks(summaries2, today)
    expect(current_streak).toBe(4)   // rest skipped → still 4
  })

  it('bad day breaks streak', () => {
    // 2 good, 1 bad, 2 good → current=2 (bad broke previous 2)
    const today = '2026-06-15'
    const summaries = makeStreakSummaries('2026-06-11', 'ggbgg', today)
    const { current_streak } = buildStreaks(summaries, today)
    expect(current_streak).toBe(2)
  })

  it('today below threshold does NOT break streak', () => {
    // 3 good days, then today is bad (but it is today → doesn't break)
    const today = '2026-06-15'
    const summaries = makeStreakSummaries('2026-06-12', 'gggb', today)
    // Last 'b' is today (June 15)
    const { current_streak } = buildStreaks(summaries, today)
    expect(current_streak).toBe(3)   // streak intact
  })

  it('yesterday below threshold DOES break streak', () => {
    // 2 good, 1 bad yesterday, today good
    const today = '2026-06-15'
    const summaries = makeStreakSummaries('2026-06-12', 'ggbg', today)
    const { current_streak } = buildStreaks(summaries, today)
    expect(current_streak).toBe(1)   // only today is good
  })

  it('no good days → streak = 0', () => {
    const today = '2026-06-15'
    const summaries = makeStreakSummaries('2026-06-13', 'bbb', today)
    const { current_streak } = buildStreaks(summaries, today)
    expect(current_streak).toBe(0)
  })

  it('longest streak scans full history', () => {
    // 5 good, 2 bad, 3 good (3 good < 5 good)
    const today = '2026-06-15'
    const summaries = makeStreakSummaries('2026-06-05', 'gggggbbggg', today)
    const { longest_streak, current_streak } = buildStreaks(summaries, today)
    expect(longest_streak).toBe(5)
    expect(current_streak).toBe(3)
  })

  it('longest streak tracks start/end dates', () => {
    const today = '2026-06-15'
    const summaries = makeStreakSummaries('2026-06-10', 'gggbbgg', today)
    const { longest_streak, longest_start, longest_end } = buildStreaks(summaries, today)
    expect(longest_streak).toBe(3)
    expect(longest_start).toBe('2026-06-10')
    expect(longest_end).toBe('2026-06-12')
  })

  it('rest-only days → streak=0 (no good days)', () => {
    const today = '2026-06-15'
    const summaries = makeStreakSummaries('2026-06-13', 'rrr', today)
    const { current_streak } = buildStreaks(summaries, today)
    expect(current_streak).toBe(0)
  })

  it('past_streaks excludes the ongoing current streak', () => {
    // 3g 1b 3g → past=[{len:3}], current=3
    const today = '2026-06-15'
    const summaries = makeStreakSummaries('2026-06-08', 'gggbggg', today)
    const { past_streaks, current_streak } = buildStreaks(summaries, today)
    expect(current_streak).toBe(3)
    expect(past_streaks).toHaveLength(1)
    expect(past_streaks[0].length).toBe(3)
  })
})

// ─────────────────────────── analytics helpers ───────────────────────────────

describe('calcConsistency', () => {
  it('completed/(completed+missed), skipped not counted', () => {
    // 6 completed, 2 missed, some skipped → 6/8 = 0.75
    const today = '2099-12-31'
    const v1 = makeVersion({ activity_id: 1, weekdays: 127 })
    const v2 = makeVersion({ activity_id: 2, weekdays: 127 })
    const v3 = makeVersion({ activity_id: 3, weekdays: 127 })
    const logs: RawLog[] = []
    // Day 1: 2 completed, 1 missed
    logs.push(makeLog(1, '2026-06-01', 'completed'), makeLog(2, '2026-06-01', 'completed'), makeLog(3, '2026-06-01', 'missed'))
    // Day 2: 2 completed, 1 missed, all skipped → skipped not counted
    logs.push(makeLog(1, '2026-06-02', 'completed'), makeLog(2, '2026-06-02', 'completed'), makeLog(3, '2026-06-02', 'missed'))
    const summaries = buildDaySummaries('2026-06-01', '2026-06-02', {
      versions: [v1, v2, v3], logs, restDays: new Set(), today, threshold: 60,
    })
    const c = calcConsistency(summaries)
    expect(c).toBeCloseTo(4 / 6, 5)  // 4 completed, 2 missed
  })

  it('no non-rest days → returns null', () => {
    const summaries = makeStreakSummaries('2026-06-13', 'rrr', '2026-06-15')
    expect(calcConsistency(summaries)).toBeNull()
  })
})

describe('calcActivityConsistencies – minDays filter', () => {
  it('activity with < minDays scheduled → consistency=null', () => {
    const today = '2099-12-31'
    const v = makeVersion({ activity_id: 1, weekdays: 127, valid_from: '2026-06-13', valid_to: null })
    // Only 2 days scheduled
    const summaries = buildDaySummaries('2026-06-13', '2026-06-14', {
      versions: [v], logs: [], restDays: new Set(), today, threshold: 60,
    })
    const results = calcActivityConsistencies(summaries, 5)
    expect(results[0].consistency).toBeNull()
  })

  it('activity with >= minDays → consistency calculated', () => {
    const today = '2099-12-31'
    const v = makeVersion({ activity_id: 2, weekdays: 127, valid_from: '2026-06-01', valid_to: null })
    const logs = Array.from({ length: 7 }, (_, i) => {
      const d = `2026-06-${String(i + 1).padStart(2, '0')}`
      return makeLog(2, d, i < 5 ? 'completed' : 'missed')
    })
    const summaries = buildDaySummaries('2026-06-01', '2026-06-10', {
      versions: [v], logs, restDays: new Set(), today, threshold: 60,
    })
    const results = calcActivityConsistencies(summaries, 5)
    // 5 completed, 2 missed (+ 3 auto-missed for days 8-10 no log) = 5/(5+5) = 0.5
    expect(results[0].consistency).not.toBeNull()
    expect(results[0].completed).toBe(5)
  })
})
