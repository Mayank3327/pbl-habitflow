/**
 * HabitFlow Seed Script
 * ─────────────────────
 * Generates realistic, deterministic demo data for a 3rd-semester college student
 * covering 90 days ending yesterday.
 * Uses Mulberry32 PRNG so resets are 100% reproducible.
 */

import Database from 'better-sqlite3'
import { todayLocal, dateStrToBit } from '../engine/engine.js'
import { runMigrations } from './migrations.js'

export function offsetDate(baseDate: string, daysOffset: number): string {
  const [y, m, d] = baseDate.split('-').map(Number)
  const dt = new Date(y, m - 1, d + daysOffset)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
}

export function createRng(seed = 987654321) {
  let s = seed >>> 0
  return function next(): number {
    s = (s + 0x6D2B79F5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface SeedOptions {
  today?: string
  seed?: number
}

interface ActivityDef {
  code: string
  name: string
  description?: string
  routineIndex: number
  subjectIndex?: number
  target_type: 'check' | 'count' | 'duration'
  target_value?: number
  target_unit?: string
  weekdays: number
  baseConsistency: number // 0.0 - 1.0
  category: 'habit' | 'study' | 'fitness' | 'night'
}

export function seedDatabase(db: Database.Database, options: SeedOptions = {}) {
  runMigrations(db)
  const today = options.today ?? todayLocal()
  const rng = createRng(options.seed ?? 987654321)

  // Clear existing tables in safe order
  db.pragma('foreign_keys = OFF')
  db.exec(`
    DELETE FROM logs;
    DELETE FROM activity_versions;
    DELETE FROM activities;
    DELETE FROM routines;
    DELETE FROM subjects;
    DELETE FROM exam_periods;
    DELETE FROM rest_days;
    DELETE FROM settings;
  `)
  db.pragma('foreign_keys = ON')

  // 1. Settings
  const semesterStart = offsetDate(today, -90)
  const semesterEnd = offsetDate(today, 35)
  const insertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)')
  db.transaction(() => {
    insertSetting.run('display_name', 'Alex Chen')
    insertSetting.run('streak_threshold', '60')
    insertSetting.run('week_start', '1') // Monday
    insertSetting.run('weekly_goal_hours', '15')
    insertSetting.run('semester_start', semesterStart)
    insertSetting.run('semester_end', semesterEnd)
  })()

  // 2. Subjects (5 subjects)
  // DSA, Maths, Physics, Database Systems, English
  const subjectsData = [
    { name: 'DSA', color: '#7C3AED' }, // Violet
    { name: 'Maths', color: '#3B82F6' }, // Blue
    { name: 'Physics', color: '#10B981' }, // Emerald
    { name: 'Database Systems', color: '#F59E0B' }, // Amber
    { name: 'English', color: '#EC4899' }, // Pink
  ]
  const insertSubject = db.prepare('INSERT INTO subjects (name, color) VALUES (?, ?)')
  const subjectIds: number[] = []
  db.transaction(() => {
    for (const sub of subjectsData) {
      const res = insertSubject.run(sub.name, sub.color)
      subjectIds.push(Number(res.lastInsertRowid))
    }
  })()

  // 3. Routines (5 active + 1 archived)
  // 1) Morning Routine
  // 2) Classes & Self-study
  // 3) Assignments & Revision
  // 4) Fitness & Health
  // 5) Night Routine
  // 6) Summer Capstone Prep (archived 65 days ago, created 90 days ago -> 25 days history)
  const routinesData = [
    { name: 'Morning Routine', color: '#F59E0B', icon: 'Sun', sort_order: 1, archived_at: null },
    { name: 'Classes & Self-study', color: '#3B82F6', icon: 'GraduationCap', sort_order: 2, archived_at: null },
    { name: 'Assignments & Revision', color: '#7C3AED', icon: 'BookOpen', sort_order: 3, archived_at: null },
    { name: 'Fitness & Health', color: '#10B981', icon: 'Activity', sort_order: 4, archived_at: null },
    { name: 'Night Routine', color: '#6366F1', icon: 'Moon', sort_order: 5, archived_at: null },
    { name: 'Summer Capstone Prep', color: '#64748B', icon: 'Archive', sort_order: 6, archived_at: offsetDate(today, -65) },
  ]

  const insertRoutine = db.prepare(`
    INSERT INTO routines (name, color, icon, sort_order, archived_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  const routineIds: number[] = []
  db.transaction(() => {
    for (const r of routinesData) {
      const res = insertRoutine.run(
        r.name,
        r.color,
        r.icon,
        r.sort_order,
        r.archived_at,
        r.archived_at ? offsetDate(today, -90) : offsetDate(today, -90)
      )
      routineIds.push(Number(res.lastInsertRowid))
    }
  })()

  // 4. Exam periods
  // Past: Mid-semester exam (day -55 to day -49)
  // Upcoming: End-semester exam (day +18 to day +28)
  const insertExam = db.prepare('INSERT INTO exam_periods (name, start_date, end_date) VALUES (?, ?, ?)')
  db.transaction(() => {
    insertExam.run('Mid-Semester Examinations', offsetDate(today, -55), offsetDate(today, -49))
    insertExam.run('End-Semester Final Exams', offsetDate(today, 18), offsetDate(today, 28))
  })()

  // 5. Rest Days
  // 4-day festival break: day -45 to day -42
  const insertRestDay = db.prepare('INSERT INTO rest_days (date, note) VALUES (?, ?)')
  const festivalNotes = [
    'Autumn Campus Fest - Opening Day',
    'Autumn Campus Fest - Cultural Night',
    'Autumn Campus Fest - Sports Meet',
    'Autumn Campus Fest - Closing & Rest',
  ]
  const restDaySet = new Set<string>()
  db.transaction(() => {
    for (let i = 0; i < 4; i++) {
      const d = offsetDate(today, -45 + i)
      insertRestDay.run(d, festivalNotes[i])
      restDaySet.add(d)
    }
    // Also add one random declared rest day early on (day -82)
    const singleRest = offsetDate(today, -82)
    insertRestDay.run(singleRest, 'Family Visit & Travel Day')
    restDaySet.add(singleRest)
  })()

  // 6. Activities & Versions
  const insertActivity = db.prepare('INSERT INTO activities (archived_at, created_at) VALUES (?, ?)')
  const insertVersion = db.prepare(`
    INSERT INTO activity_versions (
      activity_id, routine_id, subject_id, name, description,
      target_type, target_value, target_unit, weekdays, valid_from, valid_to, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  // Activity definition list (approx 30 activities)
  // Weekday masks: 127 = all days, 31 = Mon-Fri (0b0011111), 21 = Mon,Wed,Fri (0b0010101), 42 = Tue,Thu,Sat (0b0101010)
  const activityDefs: ActivityDef[] = [
    // Morning Routine (0)
    { code: 'wake_up', name: 'Wake up by 7:00 AM', routineIndex: 0, target_type: 'check', weekdays: 127, baseConsistency: 0.90, category: 'habit' },
    { code: 'water_morning', name: 'Morning hydration & lemon water', routineIndex: 0, target_type: 'check', weekdays: 127, baseConsistency: 0.92, category: 'habit' },
    { code: 'review_plan', name: 'Review daily lecture schedule', routineIndex: 0, target_type: 'check', weekdays: 31, baseConsistency: 0.78, category: 'habit' },
    { code: 'healthy_breakfast', name: 'Wholesome breakfast', routineIndex: 0, target_type: 'check', weekdays: 127, baseConsistency: 0.82, category: 'habit' },
    { code: 'mindfulness', name: '10-minute mindfulness meditation', routineIndex: 0, target_type: 'duration', target_value: 10, target_unit: 'min', weekdays: 127, baseConsistency: 0.54, category: 'habit' },

    // Classes & Self-study (1)
    { code: 'dsa_study', name: 'DSA Theory & Algorithms', routineIndex: 1, subjectIndex: 0, target_type: 'duration', target_value: 90, target_unit: 'min', weekdays: 21, baseConsistency: 0.88, category: 'study' }, // Mon, Wed, Fri
    { code: 'db_study', name: 'Database Systems Architecture', routineIndex: 1, subjectIndex: 3, target_type: 'duration', target_value: 60, target_unit: 'min', weekdays: 10, baseConsistency: 0.76, category: 'study' }, // Tue, Thu (0b0001010 = 10)
    { code: 'math_study', name: 'Engineering Maths Problem Set', routineIndex: 1, subjectIndex: 1, target_type: 'duration', target_value: 60, target_unit: 'min', weekdays: 21, baseConsistency: 0.62, category: 'study' }, // Mon, Wed, Fri
    { code: 'physics_prep', name: 'Physics Mechanics & Lab Prep', routineIndex: 1, subjectIndex: 2, target_type: 'duration', target_value: 45, target_unit: 'min', weekdays: 8, baseConsistency: 0.68, category: 'study' }, // Thu (0b0001000 = 8)
    { code: 'tech_read', name: 'Technical Articles & Research', routineIndex: 1, target_type: 'duration', target_value: 45, target_unit: 'min', weekdays: 62, baseConsistency: 0.48, category: 'study' }, // Tue-Sat
    { code: 'eng_writing', name: 'Technical English & Report Writing', routineIndex: 1, subjectIndex: 4, target_type: 'duration', target_value: 30, target_unit: 'min', weekdays: 2, baseConsistency: 0.32, category: 'study' }, // Tue (0b0000010 = 2)

    // Assignments & Revision (2)
    { code: 'anki_cards', name: 'Active Recall Flashcards (Anki)', routineIndex: 2, target_type: 'count', target_value: 30, target_unit: 'cards', weekdays: 127, baseConsistency: 0.86, category: 'study' },
    { code: 'leetcode', name: 'LeetCode / Competitive Programming', routineIndex: 2, subjectIndex: 0, target_type: 'count', target_value: 2, target_unit: 'problems', weekdays: 127, baseConsistency: 0.76, category: 'study' },
    { code: 'math_formulas', name: 'Maths Formulas & Proofs Revision', routineIndex: 2, subjectIndex: 1, target_type: 'check', weekdays: 32, baseConsistency: 0.52, category: 'study' }, // Sat (0b0100000 = 32)
    { code: 'physics_solve', name: 'Physics Numerical Assignments', routineIndex: 2, subjectIndex: 2, target_type: 'duration', target_value: 60, target_unit: 'min', weekdays: 16, baseConsistency: 0.55, category: 'study' }, // Wed (0b0010000 = 16)
    { code: 'sql_practice', name: 'SQL Query & Schema Tuning Practice', routineIndex: 2, subjectIndex: 3, target_type: 'duration', target_value: 45, target_unit: 'min', weekdays: 2, baseConsistency: 0.34, category: 'study' }, // Tue
    { code: 'weekly_review', name: 'Weekly Assignment Synthesis & Inbox Zero', routineIndex: 2, target_type: 'check', weekdays: 16, baseConsistency: 0.74, category: 'habit' }, // Fri

    // Fitness & Health (3)
    { code: 'gym_workout', name: 'Weightlifting & Gym Workout', routineIndex: 3, target_type: 'duration', target_value: 50, target_unit: 'min', weekdays: 21, baseConsistency: 0.72, category: 'fitness' }, // Mon, Wed, Fri
    { code: 'hydration_goal', name: 'Drink 2.5L Water Daily', routineIndex: 3, target_type: 'count', target_value: 8, target_unit: 'glasses', weekdays: 127, baseConsistency: 0.91, category: 'fitness' },
    { code: 'daily_steps', name: '10,000 Daily Steps Target', routineIndex: 3, target_type: 'count', target_value: 10000, target_unit: 'steps', weekdays: 127, baseConsistency: 0.77, category: 'fitness' },
    { code: 'evening_walk', name: 'Sunset walk & fresh air break', routineIndex: 3, target_type: 'duration', target_value: 30, target_unit: 'min', weekdays: 127, baseConsistency: 0.58, category: 'fitness' },

    // Night Routine (4)
    { code: 'screens_off', name: 'Turn off screens 30m before sleep', routineIndex: 4, target_type: 'check', weekdays: 127, baseConsistency: 0.32, category: 'night' }, // weak
    { code: 'pack_bag', name: 'Pack backpack & set out tomorrow clothes', routineIndex: 4, target_type: 'check', weekdays: 63, baseConsistency: 0.74, category: 'night' },
    { code: 'read_fiction', name: 'Read non-academic book', routineIndex: 4, target_type: 'duration', target_value: 20, target_unit: 'min', weekdays: 127, baseConsistency: 0.44, category: 'night' },
    { code: 'sleep_hours', name: 'Sleep 7.5+ Hours', routineIndex: 4, target_type: 'duration', target_value: 450, target_unit: 'min', weekdays: 127, baseConsistency: 0.64, category: 'night' },
    { code: 'gratitude_journal', name: 'Daily reflection & 3 gratitudes', routineIndex: 4, target_type: 'check', weekdays: 127, baseConsistency: 0.87, category: 'night' },
  ]

  interface CreatedActivity {
    id: number
    code: string
    routineId: number
    routineName: string
    subjectId: number | null
    subjectName: string | null
    name: string
    category: 'habit' | 'study' | 'fitness' | 'night'
    baseConsistency: number
    target_type: 'check' | 'count' | 'duration'
    target_value: number | null
    versions: Array<{
      id: number
      weekdays: number
      valid_from: string
      valid_to: string | null
      is_active: number
      name: string
      target_value: number | null
    }>
  }

  const createdActivities: CreatedActivity[] = []

  db.transaction(() => {
    // A. Regular standard activities
    for (const def of activityDefs) {
      const actRes = insertActivity.run(null, offsetDate(today, -90))
      const actId = Number(actRes.lastInsertRowid)
      const routineId = routineIds[def.routineIndex]
      const routineName = routinesData[def.routineIndex].name
      const subjectId = def.subjectIndex !== undefined ? subjectIds[def.subjectIndex] : null
      const subjectName = def.subjectIndex !== undefined ? subjectsData[def.subjectIndex].name : null

      const verRes = insertVersion.run(
        actId,
        routineId,
        subjectId,
        def.name,
        def.description ?? null,
        def.target_type,
        def.target_value ?? null,
        def.target_unit ?? null,
        def.weekdays,
        offsetDate(today, -90),
        null,
        1
      )

      createdActivities.push({
        id: actId,
        code: def.code,
        routineId,
        routineName,
        subjectId,
        subjectName,
        name: def.name,
        category: def.category,
        baseConsistency: def.baseConsistency,
        target_type: def.target_type,
        target_value: def.target_value ?? null,
        versions: [
          {
            id: Number(verRes.lastInsertRowid),
            weekdays: def.weekdays,
            valid_from: offsetDate(today, -90),
            valid_to: null,
            is_active: 1,
            name: def.name,
            target_value: def.target_value ?? null,
          },
        ],
      })
    }

    // B. Special History Demo 1: "Run 30 min" changed from Mon/Wed/Fri (21) to Tue/Thu/Sat (42) ~40 days ago
    {
      const actRes = insertActivity.run(null, offsetDate(today, -90))
      const actId = Number(actRes.lastInsertRowid)
      const routineId = routineIds[3] // Fitness & Health
      const routineName = routinesData[3].name

      const ver1 = insertVersion.run(
        actId,
        routineId,
        null,
        'Run 30 min (Campus Track)',
        'Cardio run around college perimeter',
        'duration',
        30,
        'min',
        21, // Mon/Wed/Fri
        offsetDate(today, -90),
        offsetDate(today, -40),
        1
      )

      const ver2 = insertVersion.run(
        actId,
        routineId,
        null,
        'Run 30 min (Campus Track)',
        'Cardio run around college perimeter',
        'duration',
        30,
        'min',
        42, // Tue/Thu/Sat
        offsetDate(today, -40),
        null,
        1
      )

      createdActivities.push({
        id: actId,
        code: 'run_30',
        routineId,
        routineName,
        subjectId: null,
        subjectName: null,
        name: 'Run 30 min (Campus Track)',
        category: 'fitness',
        baseConsistency: 0.70,
        target_type: 'duration',
        target_value: 30,
        versions: [
          {
            id: Number(ver1.lastInsertRowid),
            weekdays: 21,
            valid_from: offsetDate(today, -90),
            valid_to: offsetDate(today, -40),
            is_active: 1,
            name: 'Run 30 min (Campus Track)',
            target_value: 30,
          },
          {
            id: Number(ver2.lastInsertRowid),
            weekdays: 42,
            valid_from: offsetDate(today, -40),
            valid_to: null,
            is_active: 1,
            name: 'Run 30 min (Campus Track)',
            target_value: 30,
          },
        ],
      })
    }

    // C. Special History Demo 2: "Learn a language" added 30 days ago
    {
      const actRes = insertActivity.run(null, offsetDate(today, -30))
      const actId = Number(actRes.lastInsertRowid)
      const routineIndex = 2 // Assignments & Revision
      const routineId = routineIds[routineIndex]
      const routineName = routinesData[routineIndex].name

      const ver = insertVersion.run(
        actId,
        routineId,
        null,
        'Learn German (Duolingo & Grammar)',
        'Daily practice for foreign language elective',
        'duration',
        20,
        'min',
        127,
        offsetDate(today, -30),
        null,
        1
      )

      createdActivities.push({
        id: actId,
        code: 'learn_lang',
        routineId,
        routineName,
        subjectId: null,
        subjectName: null,
        name: 'Learn German (Duolingo & Grammar)',
        category: 'study',
        baseConsistency: 0.74,
        target_type: 'duration',
        target_value: 20,
        versions: [
          {
            id: Number(ver.lastInsertRowid),
            weekdays: 127,
            valid_from: offsetDate(today, -30),
            valid_to: null,
            is_active: 1,
            name: 'Learn German (Duolingo & Grammar)',
            target_value: 20,
          },
        ],
      })
    }

    // D. Special History Demo 3: "Mobility & Stretching" made inactive 20 days ago
    {
      const actRes = insertActivity.run(null, offsetDate(today, -90))
      const actId = Number(actRes.lastInsertRowid)
      const routineId = routineIds[3] // Fitness & Health
      const routineName = routinesData[3].name

      const ver1 = insertVersion.run(
        actId,
        routineId,
        null,
        'Joint Mobility & Foam Rolling',
        'Post-workout recovery routine',
        'duration',
        20,
        'min',
        127,
        offsetDate(today, -90),
        offsetDate(today, -20),
        1
      )

      const ver2 = insertVersion.run(
        actId,
        routineId,
        null,
        'Joint Mobility & Foam Rolling',
        'Post-workout recovery routine',
        'duration',
        20,
        'min',
        127,
        offsetDate(today, -20),
        null,
        0 // Inactive
      )

      createdActivities.push({
        id: actId,
        code: 'mobility',
        routineId,
        routineName,
        subjectId: null,
        subjectName: null,
        name: 'Joint Mobility & Foam Rolling',
        category: 'fitness',
        baseConsistency: 0.50,
        target_type: 'duration',
        target_value: 20,
        versions: [
          {
            id: Number(ver1.lastInsertRowid),
            weekdays: 127,
            valid_from: offsetDate(today, -90),
            valid_to: offsetDate(today, -20),
            is_active: 1,
            name: 'Joint Mobility & Foam Rolling',
            target_value: 20,
          },
          {
            id: Number(ver2.lastInsertRowid),
            weekdays: 127,
            valid_from: offsetDate(today, -20),
            valid_to: null,
            is_active: 0,
            name: 'Joint Mobility & Foam Rolling',
            target_value: 20,
          },
        ],
      })
    }

    // E. Special History Demo 4: One archived routine with 25 days of history (day -90 to day -65)
    {
      const routineId = routineIds[5] // Summer Capstone Prep (archived at day -65)
      const routineName = routinesData[5].name
      const archivedDate = offsetDate(today, -65)

      // Activity 1 in archived routine
      const act1 = insertActivity.run(archivedDate, offsetDate(today, -90))
      const act1Id = Number(act1.lastInsertRowid)
      const ver1 = insertVersion.run(
        act1Id,
        routineId,
        subjectIds[0], // DSA
        'Capstone Literature Survey',
        'Reading IEEE papers for project proposal',
        'duration',
        60,
        'min',
        21, // Mon, Wed, Fri
        offsetDate(today, -90),
        null,
        1
      )

      createdActivities.push({
        id: act1Id,
        code: 'capstone_survey',
        routineId,
        routineName,
        subjectId: subjectIds[0],
        subjectName: 'DSA',
        name: 'Capstone Literature Survey',
        category: 'study',
        baseConsistency: 0.85,
        target_type: 'duration',
        target_value: 60,
        versions: [
          {
            id: Number(ver1.lastInsertRowid),
            weekdays: 21,
            valid_from: offsetDate(today, -90),
            valid_to: null,
            is_active: 1,
            name: 'Capstone Literature Survey',
            target_value: 60,
          },
        ],
      })

      // Activity 2 in archived routine
      const act2 = insertActivity.run(archivedDate, offsetDate(today, -90))
      const act2Id = Number(act2.lastInsertRowid)
      const ver2 = insertVersion.run(
        act2Id,
        routineId,
        null,
        'FastAPI Benchmark Prototyping',
        'Latency measurements on local server',
        'duration',
        90,
        'min',
        10, // Tue, Thu
        offsetDate(today, -90),
        null,
        1
      )

      createdActivities.push({
        id: act2Id,
        code: 'capstone_proto',
        routineId,
        routineName,
        subjectId: null,
        subjectName: null,
        name: 'FastAPI Benchmark Prototyping',
        category: 'study',
        baseConsistency: 0.80,
        target_type: 'duration',
        target_value: 90,
        versions: [
          {
            id: Number(ver2.lastInsertRowid),
            weekdays: 10,
            valid_from: offsetDate(today, -90),
            valid_to: null,
            is_active: 1,
            name: 'FastAPI Benchmark Prototyping',
            target_value: 90,
          },
        ],
      })
    }
  })()

  // 7. Timeline Generation (90 days ending yesterday: day -90 to day -1)
  //
  // Exact day-by-day profile to fulfill:
  // - Current streak: 8 to 10 days (we target 9 days: day -9 to day -1 all good)
  // - Longest streak: 18 to 22 days (we target 19 days: day -75 to day -57)
  // - Day -88: Zero day (scheduled > 0, completed = 0) -> gives Heatmap Level 1
  // - Day -85: Bad day (<40% pct) -> gives Heatmap Level 2
  // - Day -80: Moderate day (50% pct) -> gives Heatmap Level 3
  // - Rest day (-45 to -42, -82) -> gives Heatmap Level 0
  // - High/Top days -> gives Heatmap Levels 4 and 5
  // - Exam week (-55 to -49): high study hours (>20 hrs/week)
  // - Festival week (-45 to -39): low study hours (<10 hrs/week)
  // - Overall consistency 60-75%
  //
  const insertLog = db.prepare(`
    INSERT INTO logs (
      activity_id, version_id, date, status, minutes_actual, note,
      activity_name, routine_name, subject_name, logged_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const skipNotes = [
    'Attended campus guest speaker symposium instead',
    'Lab session ran late into the evening',
    'Felt slightly unwell; took preventative rest',
    'Professor rescheduled lecture to weekend review',
    'Caught up on assignment revision instead',
  ]

  db.transaction(() => {
    for (let dayOffset = -90; dayOffset <= -1; dayOffset++) {
      const curDate = offsetDate(today, dayOffset)
      const dayBit = dateStrToBit(curDate)
      const isWeekend = dayBit === 5 || dayBit === 6 // Sat or Sun
      const isRestDay = restDaySet.has(curDate)

      if (isRestDay) {
        continue // Declared rest day: no logs needed, engine will naturally treat as rest
      }

      // Determine day's mode according to narrative arc:
      let isForcedZeroDay = false
      let isForcedLowDay = false // Level 2 (< 40%)
      let isGuaranteedGoodDay = false // >= 60%
      let isExamWeek = dayOffset >= -55 && dayOffset <= -49
      let isCrunchWeek = dayOffset >= -39 && dayOffset <= -33

      if (dayOffset === -88 || dayOffset === -11) {
        // Explicit Zero Days: something scheduled, 0 completed, all missed
        isForcedZeroDay = true
      } else if (dayOffset === -85 || dayOffset === -56 || dayOffset === -36 || dayOffset === -10) {
        // Explicit Low Days: 20-35% pct -> level 2
        isForcedLowDay = true
      } else if (dayOffset >= -75 && dayOffset <= -57) {
        // The 19-day Longest Streak Stretch!
        isGuaranteedGoodDay = true
      } else if (dayOffset >= -9 && dayOffset <= -1) {
        // The 9-day Current Streak Stretch!
        isGuaranteedGoodDay = true
      }

      // Check all activities scheduled for curDate
      for (const act of createdActivities) {
        // Find matching version
        const ver = act.versions.find(v => {
          if (v.valid_from > curDate) return false
          if (v.valid_to !== null && v.valid_to <= curDate) return false
          if (v.is_active === 0) return false
          return (v.weekdays & (1 << dayBit)) !== 0
        })

        if (!ver) continue // Not scheduled today

        // If activity belonged to archived routine, check if archived before curDate
        if (act.routineId === routineIds[5] && curDate >= offsetDate(today, -65)) {
          continue // Routine archived
        }

        // Determine log status
        let status: 'completed' | 'skipped' | 'missed'
        let minutesActual: number | null = null
        let note: string | null = null

        if (isForcedZeroDay) {
          status = 'missed'
        } else if (isForcedLowDay) {
          // Keep only ~25% completed
          const r = rng()
          if (r < 0.25) {
            status = 'completed'
          } else if (r < 0.40) {
            status = 'skipped'
            note = skipNotes[Math.floor(rng() * skipNotes.length)]
          } else {
            status = 'missed'
          }
        } else if (isGuaranteedGoodDay) {
          // Keep ~85-95% completed
          const r = rng()
          if (r < 0.88) {
            status = 'completed'
          } else if (r < 0.94) {
            status = 'skipped'
            note = skipNotes[Math.floor(rng() * skipNotes.length)]
          } else {
            status = 'missed'
          }
        } else if (isExamWeek) {
          // Exam week: high study, low fitness/sleep
          if (act.category === 'study') {
            status = rng() < 0.92 ? 'completed' : 'skipped'
          } else if (act.category === 'fitness' || act.category === 'night') {
            const r = rng()
            if (r < 0.30) status = 'completed'
            else if (r < 0.60) {
              status = 'skipped'
              note = 'Skipped to study for exams'
            } else {
              status = 'missed'
            }
          } else {
            status = rng() < 0.70 ? 'completed' : 'missed'
          }
        } else if (isCrunchWeek) {
          // Crunch week: high assignments & study, lower fitness
          if (act.category === 'study') {
            status = rng() < 0.84 ? 'completed' : 'missed'
          } else if (act.category === 'fitness') {
            status = rng() < 0.38 ? 'completed' : 'missed'
          } else {
            status = rng() < 0.65 ? 'completed' : 'missed'
          }
        } else {
          // General day
          let effectiveProb = act.baseConsistency

          // Weekend adjustment: lower study, higher fitness
          if (isWeekend) {
            if (act.category === 'study') effectiveProb -= 0.18
            if (act.category === 'fitness') effectiveProb += 0.15
          }

          // Slow first 2 weeks adjustment
          if (dayOffset <= -77) {
            effectiveProb -= 0.15
          }

          const r = rng()
          if (r < effectiveProb) {
            status = 'completed'
          } else if (r < effectiveProb + 0.08) {
            status = 'skipped'
            note = skipNotes[Math.floor(rng() * skipNotes.length)]
          } else {
            status = 'missed'
          }
        }

        // Calculate actual study minutes for duration targets
        if (status === 'completed' && act.target_type === 'duration') {
          const baseMin = ver.target_value ?? 30
          // For study in exam week, study longer
          if (isExamWeek && act.category === 'study') {
            minutesActual = Math.round(baseMin * (1.1 + rng() * 0.4))
          } else {
            minutesActual = Math.round(baseMin * (0.9 + rng() * 0.25))
          }
        }

        // Insert log record (only completed, skipped, missed are stored)
        insertLog.run(
          act.id,
          ver.id,
          curDate,
          status,
          minutesActual,
          note,
          ver.name,
          act.routineName,
          act.subjectName,
          `${curDate}T${18 + Math.floor(rng() * 4)}:${String(Math.floor(rng() * 60)).padStart(2, '0')}:00`
        )
      }
    }
  })()
}

// Standalone execution if run directly via tsx
if (process.argv[1]?.includes('seed.ts')) {
  import('./database.js').then(({ getDb }) => {
    const db = getDb()
    console.log('Seeding database with 90-day demo dataset...')
    seedDatabase(db)
    console.log('✅ Seed completed successfully.')
  })
}
