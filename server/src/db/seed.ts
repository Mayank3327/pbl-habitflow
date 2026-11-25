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
  start_time?: string | null
  end_time?: string | null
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
    DELETE FROM topic_resources;
    DELETE FROM topic_events;
    DELETE FROM topics;
    DELETE FROM modules;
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
    { name: 'DSA', color: '#7C3AED', sort_order: 0 }, // Violet
    { name: 'Maths', color: '#3B82F6', sort_order: 1 }, // Blue
    { name: 'Physics', color: '#10B981', sort_order: 2 }, // Emerald
    { name: 'Database Systems', color: '#F59E0B', sort_order: 3 }, // Amber
    { name: 'English', color: '#EC4899', sort_order: 4 }, // Pink
  ]
  const insertSubject = db.prepare('INSERT INTO subjects (name, color, sort_order) VALUES (?, ?, ?)')
  const subjectIds: number[] = []
  db.transaction(() => {
    for (const sub of subjectsData) {
      const res = insertSubject.run(sub.name, sub.color, sub.sort_order)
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
  // Past: Mid-semester exam (day -55 to day -49) linked to English
  // Upcoming: End-semester exam (day +18 to day +28) linked to DSA ("Slightly behind")
  const insertExam = db.prepare('INSERT INTO exam_periods (name, start_date, end_date, subject_id) VALUES (?, ?, ?, ?)')
  db.transaction(() => {
    insertExam.run('Mid-Semester Examinations', offsetDate(today, -55), offsetDate(today, -49), subjectIds[4])
    insertExam.run('End-Semester Final Exams', offsetDate(today, 18), offsetDate(today, 28), subjectIds[0])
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
      target_type, target_value, target_unit, weekdays,
      start_time, end_time,
      valid_from, valid_to, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  // Activity definition list (approx 30 activities)
  // Weekday masks: 127 = all days, 31 = Mon-Fri (0b0011111), 21 = Mon,Wed,Fri (0b0010101), 42 = Tue,Thu,Sat (0b0101010)
  const activityDefs: ActivityDef[] = [
    // Morning Routine (0)
    { code: 'wake_up', name: 'Wake up by 7:00 AM', routineIndex: 0, target_type: 'check', weekdays: 127, start_time: '07:00', end_time: '07:15', baseConsistency: 0.90, category: 'habit' },
    { code: 'water_morning', name: 'Morning hydration & lemon water', routineIndex: 0, target_type: 'check', weekdays: 127, start_time: '07:15', end_time: '07:30', baseConsistency: 0.92, category: 'habit' },
    { code: 'review_plan', name: 'Review daily lecture schedule', routineIndex: 0, target_type: 'check', weekdays: 31, baseConsistency: 0.78, category: 'habit' },
    { code: 'healthy_breakfast', name: 'Wholesome breakfast', routineIndex: 0, target_type: 'check', weekdays: 127, start_time: '08:00', end_time: '08:30', baseConsistency: 0.82, category: 'habit' },
    { code: 'mindfulness', name: '10-minute mindfulness meditation', routineIndex: 0, target_type: 'duration', target_value: 10, target_unit: 'min', weekdays: 127, baseConsistency: 0.54, category: 'habit' },

    // Classes & Self-study (1)
    { code: 'dsa_study', name: 'DSA Theory & Algorithms', routineIndex: 1, subjectIndex: 0, target_type: 'duration', target_value: 90, target_unit: 'min', weekdays: 21, start_time: '09:30', end_time: '11:00', baseConsistency: 0.88, category: 'study' }, // Mon, Wed, Fri
    { code: 'db_study', name: 'Database Systems Architecture', routineIndex: 1, subjectIndex: 3, target_type: 'duration', target_value: 60, target_unit: 'min', weekdays: 10, baseConsistency: 0.76, category: 'study' }, // Tue, Thu (0b0001010 = 10)
    { code: 'math_study', name: 'Engineering Maths Problem Set', routineIndex: 1, subjectIndex: 1, target_type: 'duration', target_value: 60, target_unit: 'min', weekdays: 21, start_time: '14:00', end_time: '15:00', baseConsistency: 0.62, category: 'study' }, // Mon, Wed, Fri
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
    { code: 'gym_workout', name: 'Weightlifting & Gym Workout', routineIndex: 3, target_type: 'duration', target_value: 50, target_unit: 'min', weekdays: 21, start_time: '17:30', end_time: '18:30', baseConsistency: 0.72, category: 'fitness' }, // Mon, Wed, Fri
    { code: 'hydration_goal', name: 'Drink 2.5L Water Daily', routineIndex: 3, target_type: 'count', target_value: 8, target_unit: 'glasses', weekdays: 127, baseConsistency: 0.91, category: 'fitness' },
    { code: 'daily_steps', name: '10,000 Daily Steps Target', routineIndex: 3, target_type: 'count', target_value: 10000, target_unit: 'steps', weekdays: 127, baseConsistency: 0.77, category: 'fitness' },
    { code: 'evening_walk', name: 'Sunset walk & fresh air break', routineIndex: 3, target_type: 'duration', target_value: 30, target_unit: 'min', weekdays: 127, start_time: '19:00', end_time: '19:30', baseConsistency: 0.58, category: 'fitness' },

    // Night Routine (4)
    { code: 'screens_off', name: 'Turn off screens 30m before sleep', routineIndex: 4, target_type: 'check', weekdays: 127, start_time: '22:30', end_time: '23:00', baseConsistency: 0.32, category: 'night' }, // weak
    { code: 'pack_bag', name: 'Pack backpack & set out tomorrow clothes', routineIndex: 4, target_type: 'check', weekdays: 63, start_time: '22:00', end_time: '22:15', baseConsistency: 0.74, category: 'night' },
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
        def.start_time ?? null,
        def.end_time ?? null,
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
        '06:30',
        '07:00',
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
        '06:30',
        '07:00',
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
        null,
        null,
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
        null,
        null,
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
        null,
        null,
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
        null,
        null,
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
        null,
        null,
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

  // 6. Seed Syllabus & Tracker (Modules, Topics, Historical Events, Resources)
  seedSyllabus(db, subjectIds, today)
}

interface SeedTopicItem {
  title: string
  notes?: string
  priority?: 'low' | 'medium' | 'high'
  confidence: number // 1 to 5
  isDone: boolean
  doneOffset?: number // relative to today
  nextRevOffset?: number // relative to today
  revStep?: number // 0, 1, 2, 3, 4
  resource?: { title: string; url: string }
}

interface SeedModuleItem {
  title: string
  targetDateOffset?: number
  topics: SeedTopicItem[]
}

interface SeedSubjectSyllabus {
  subjectIndex: number // 0 to 4
  modules: SeedModuleItem[]
}

const SYLLABUS_SEEDS: SeedSubjectSyllabus[] = [
  // ── Subject 0: DSA (Target ~70% done -> 21/30 = 70.0%) ──
  {
    subjectIndex: 0,
    modules: [
      {
        title: 'Module 1: Analysis & Recursion',
        targetDateOffset: -60,
        topics: [
          { title: 'Big-O and Asymptotic Complexity', confidence: 5, priority: 'high', isDone: true, doneOffset: -82, revStep: 4, nextRevOffset: 10, notes: 'Tight bounds (Theta) vs Upper (O) vs Lower (Omega)' },
          { title: 'Master Theorem for Divide & Conquer', confidence: 4, priority: 'high', isDone: true, doneOffset: -80, revStep: 4, nextRevOffset: 12, notes: 'Formula T(n) = aT(n/b) + f(n)', resource: { title: 'GeeksforGeeks: Master Theorem Guide', url: 'https://www.geeksforgeeks.org/advanced-master-theorem-for-divide-and-conquer-recurrences/' } },
          { title: 'Recursion Trees and Stack Limits', confidence: 4, priority: 'medium', isDone: true, doneOffset: -78, revStep: 4, nextRevOffset: 14 },
          { title: 'Recurrence Relations & Substitution', confidence: 3, priority: 'medium', isDone: true, doneOffset: -75, revStep: 4, nextRevOffset: 15 },
          { title: 'Space Complexity & Memory Layout', confidence: 4, priority: 'low', isDone: true, doneOffset: -72, revStep: 4, nextRevOffset: 18 },
          { title: 'Amortized Analysis (Accounting Method)', confidence: 3, priority: 'medium', isDone: true, doneOffset: -68, revStep: 4, nextRevOffset: 20 },
        ],
      },
      {
        title: 'Module 2: Linear Data Structures',
        targetDateOffset: -40,
        topics: [
          { title: 'Dynamic Array Vector Doubling', confidence: 5, priority: 'medium', isDone: true, doneOffset: -64, revStep: 3, nextRevOffset: 5, notes: 'Amortized O(1) push_back proof' },
          { title: 'Singly & Doubly Linked List Inversions', confidence: 4, priority: 'low', isDone: true, doneOffset: -62, revStep: 3, nextRevOffset: 7 },
          { title: 'Circular Buffers and Ring Queues', confidence: 4, priority: 'medium', isDone: true, doneOffset: -60, revStep: 3, nextRevOffset: 9 },
          { title: 'Monotonic Stack for Next Greater Element', confidence: 4, priority: 'high', isDone: true, doneOffset: -58, revStep: 3, nextRevOffset: 11, notes: 'Maintains strictly decreasing elements' },
          { title: 'Deque Implementation using Pointers', confidence: 5, priority: 'low', isDone: true, doneOffset: -56, revStep: 3, nextRevOffset: 12 },
          { title: 'Fast and Slow Pointer Cycle Detection', confidence: 4, priority: 'high', isDone: true, doneOffset: -54, revStep: 3, nextRevOffset: 14, resource: { title: 'Floyd Cycle Detection Proof', url: 'https://en.wikipedia.org/wiki/Cycle_detection' } },
        ],
      },
      {
        title: 'Module 3: Trees & Binary Search Trees',
        targetDateOffset: -15,
        topics: [
          { title: 'Binary Tree Traversals (In/Pre/Post/Level)', confidence: 5, priority: 'medium', isDone: true, doneOffset: -35, revStep: 3, nextRevOffset: 3 },
          { title: 'BST Search, Insert, and Deletion', confidence: 4, priority: 'high', isDone: true, doneOffset: -30, revStep: 3, nextRevOffset: 6, notes: 'Inorder successor replaces node with 2 children' },
          { title: 'Lowest Common Ancestor in Binary Trees', confidence: 3, priority: 'high', isDone: true, doneOffset: -24, revStep: 3, nextRevOffset: 8 },
          { title: 'Height Balanced Validation & Diameter', confidence: 4, priority: 'medium', isDone: true, doneOffset: -12, revStep: 2, nextRevOffset: 4 },
          { title: 'AVL Tree Left & Right Rotations', confidence: 3, priority: 'high', isDone: true, doneOffset: -10, revStep: 2, nextRevOffset: 2, notes: 'LL, RR, LR, RL rotation cases', resource: { title: 'MIT 6.006: AVL Trees & Binary Search Trees', url: 'https://ocw.mit.edu/courses/6-006-spring-2020/resources/lecture-6-avl-trees/' } },
          { title: 'Red-Black Tree Balancing Invariants', confidence: 2, priority: 'medium', isDone: false, notes: 'Five invariant rules & color properties' },
        ],
      },
      {
        title: 'Module 4: Heaps & Priority Queues',
        targetDateOffset: 10,
        topics: [
          { title: 'Binary Min/Max Heap Array Representation', confidence: 4, priority: 'high', isDone: true, doneOffset: -7, revStep: 2, nextRevOffset: 4, notes: 'Parent at (i-1)/2, Left at 2i+1, Right at 2i+2' },
          { title: 'Heapify Algorithm in O(N) Time', confidence: 3, priority: 'medium', isDone: true, doneOffset: -4, revStep: 1, nextRevOffset: -3, notes: 'OVERDUE revision (step 1 was due at -3)' },
          { title: 'Priority Queue Operations & Top K Elements', confidence: 3, priority: 'high', isDone: true, doneOffset: -2, revStep: 1, nextRevOffset: -1, notes: 'OVERDUE revision (step 1 was due at -1)' },
          { title: 'Median from Running Data Stream', confidence: 2, priority: 'high', isDone: false },
          { title: 'Huffman Coding Tree Generation', confidence: 1, priority: 'low', isDone: false },
          { title: 'Indexed Priority Queue and Decrease-Key', confidence: 1, priority: 'medium', isDone: false },
        ],
      },
      {
        title: 'Module 5: Graphs & Dynamic Programming',
        targetDateOffset: 30,
        topics: [
          { title: 'Graph Representation (Adj Matrix vs List)', confidence: 3, priority: 'medium', isDone: true, doneOffset: -1, revStep: 1, nextRevOffset: 0, notes: 'DUE TODAY! (completed yesterday, 1-day revision due today)' },
          { title: 'Breadth-First Search & Shortest Path', confidence: 3, priority: 'high', isDone: false },
          { title: 'Depth-First Search & Cycle Detection', confidence: 2, priority: 'high', isDone: false },
          { title: 'Dijkstra Algorithm with Min-Heap', confidence: 2, priority: 'high', isDone: false, notes: 'Greedy edge relaxation' },
          { title: '0/1 Knapsack Problem with Memoization', confidence: 1, priority: 'medium', isDone: false },
          { title: 'Longest Common Subsequence DP', confidence: 1, priority: 'medium', isDone: false },
        ],
      },
    ],
  },

  // ── Subject 1: Maths (Target ~55% done -> 16/30 = 53.3%) ──
  {
    subjectIndex: 1,
    modules: [
      {
        title: 'Module 1: Linear Algebra & Matrices',
        targetDateOffset: -55,
        topics: [
          { title: 'Matrix Multiplications and Block Matrices', confidence: 5, priority: 'medium', isDone: true, doneOffset: -85, revStep: 4, nextRevOffset: 15 },
          { title: 'Row Echelon Form and Gaussian Elimination', confidence: 4, priority: 'high', isDone: true, doneOffset: -81, revStep: 4, nextRevOffset: 18 },
          { title: 'Vector Spaces and Subspaces', confidence: 4, priority: 'high', isDone: true, doneOffset: -76, revStep: 4, nextRevOffset: 20 },
          { title: 'Linear Independence, Span, and Basis', confidence: 4, priority: 'high', isDone: true, doneOffset: -71, revStep: 4, nextRevOffset: 22 },
          { title: 'Rank-Nullity Theorem Applications', confidence: 3, priority: 'medium', isDone: true, doneOffset: -66, revStep: 3, nextRevOffset: 4 },
          { title: 'Determinants and Invertibility Criteria', confidence: 4, priority: 'medium', isDone: true, doneOffset: -61, revStep: 3, nextRevOffset: 6 },
        ],
      },
      {
        title: 'Module 2: Eigenvalues & Vector Spaces',
        targetDateOffset: -30,
        topics: [
          { title: 'Characteristic Polynomial & Roots', confidence: 4, priority: 'high', isDone: true, doneOffset: -59, revStep: 3, nextRevOffset: 8 },
          { title: 'Eigenvalues and Eigenvectors Computation', confidence: 4, priority: 'high', isDone: true, doneOffset: -57, revStep: 3, nextRevOffset: 10, resource: { title: '3Blue1Brown: Essence of Linear Algebra', url: 'https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab' } },
          { title: 'Matrix Diagonalization & Powers', confidence: 3, priority: 'medium', isDone: true, doneOffset: -34, revStep: 3, nextRevOffset: 5 },
          { title: 'Geometric vs Algebraic Multiplicity', confidence: 3, priority: 'medium', isDone: true, doneOffset: -30, revStep: 3, nextRevOffset: 7 },
          { title: 'Orthogonal Matrices and Gram-Schmidt', confidence: 3, priority: 'low', isDone: true, doneOffset: -26, revStep: 3, nextRevOffset: 9 },
          { title: 'Symmetric Matrices and Spectral Theorem', confidence: 2, priority: 'medium', isDone: false },
        ],
      },
      {
        title: 'Module 3: Multivariable Calculus',
        targetDateOffset: -10,
        topics: [
          { title: 'Partial Derivatives and Gradient Vectors', confidence: 2, priority: 'high', isDone: true, doneOffset: -22, revStep: 1, nextRevOffset: 0, notes: 'DUE TODAY! Low confidence = 2' },
          { title: 'Directional Derivatives & Tangent Planes', confidence: 3, priority: 'medium', isDone: true, doneOffset: -18, revStep: 2, nextRevOffset: 4 },
          { title: 'Hessian Matrix and Second Derivative Test', confidence: 3, priority: 'medium', isDone: true, doneOffset: -15, revStep: 1, nextRevOffset: -14, notes: 'OVERDUE revision' },
          { title: 'Lagrange Multipliers for Constrained Extrema', confidence: 2, priority: 'high', isDone: false },
          { title: 'Double Integrals over General Regions', confidence: 2, priority: 'medium', isDone: false },
          { title: 'Change of Variables with Jacobian', confidence: 1, priority: 'low', isDone: false },
        ],
      },
      {
        title: 'Module 4: Probability & Statistics',
        targetDateOffset: 15,
        topics: [
          { title: 'Sample Spaces and Conditional Probability', confidence: 4, priority: 'medium', isDone: true, doneOffset: -11, revStep: 2, nextRevOffset: 5 },
          { title: 'Bayes Theorem with Posterior Updates', confidence: 4, priority: 'high', isDone: true, doneOffset: -7, revStep: 2, nextRevOffset: 3 },
          { title: 'Discrete Distributions (Binomial, Poisson)', confidence: 2, priority: 'medium', isDone: false },
          { title: 'Continuous Distributions (Gaussian Normal)', confidence: 2, priority: 'medium', isDone: false },
          { title: 'Expectation, Variance, and Covariance', confidence: 2, priority: 'low', isDone: false },
          { title: 'Central Limit Theorem & Law of Large Numbers', confidence: 1, priority: 'high', isDone: false },
        ],
      },
      {
        title: 'Module 5: Numerical Methods',
        targetDateOffset: 35,
        topics: [
          { title: 'Newton-Raphson Root Finding', confidence: 3, priority: 'medium', isDone: false },
          { title: 'Secant and Bisection Methods', confidence: 2, priority: 'low', isDone: false },
          { title: 'Trapezoidal & Simpson Numerical Integration', confidence: 2, priority: 'medium', isDone: false },
          { title: 'Euler and Runge-Kutta 4th Order ODE Solvers', confidence: 1, priority: 'high', isDone: false },
          { title: 'Fixed-Point Iteration Convergence', confidence: 1, priority: 'low', isDone: false },
          { title: 'Interpolation using Lagrange Polynomials', confidence: 1, priority: 'medium', isDone: false },
        ],
      },
    ],
  },

  // ── Subject 2: Physics (Target ~40% done -> 12/30 = 40.0%) ──
  {
    subjectIndex: 2,
    modules: [
      {
        title: 'Module 1: Classical Mechanics & Vectors',
        targetDateOffset: -50,
        topics: [
          { title: 'Newton Laws and Free Body Diagrams', confidence: 5, priority: 'high', isDone: true, doneOffset: -84, revStep: 4, nextRevOffset: 10 },
          { title: 'Work-Energy Theorem and Conservative Forces', confidence: 4, priority: 'medium', isDone: true, doneOffset: -79, revStep: 4, nextRevOffset: 12 },
          { title: 'Conservation of Linear Momentum & Collisions', confidence: 4, priority: 'medium', isDone: true, doneOffset: -74, revStep: 4, nextRevOffset: 15 },
          { title: 'Rotational Kinematics & Moment of Inertia', confidence: 3, priority: 'high', isDone: true, doneOffset: -69, revStep: 3, nextRevOffset: 5, resource: { title: 'Feynman Lectures: Rotational Motion', url: 'https://www.feynmanlectures.caltech.edu/I_18.html' } },
          { title: 'Torque and Angular Momentum Conservation', confidence: 3, priority: 'high', isDone: true, doneOffset: -63, revStep: 3, nextRevOffset: 7 },
          { title: 'Simple Harmonic Motion & Damped Oscillations', confidence: 4, priority: 'medium', isDone: true, doneOffset: -58, revStep: 3, nextRevOffset: 9 },
        ],
      },
      {
        title: 'Module 2: Electromagnetism & Gauss Law',
        targetDateOffset: -25,
        topics: [
          { title: 'Coulomb Law and Electric Field Vectors', confidence: 4, priority: 'high', isDone: true, doneOffset: -33, revStep: 3, nextRevOffset: 8 },
          { title: 'Gauss Law and Flux through Surfaces', confidence: 3, priority: 'high', isDone: true, doneOffset: -29, revStep: 3, nextRevOffset: 11 },
          { title: 'Electric Potential Energy & Voltage', confidence: 3, priority: 'medium', isDone: true, doneOffset: -23, revStep: 2, nextRevOffset: 4 },
          { title: 'Capacitance and Dielectric Materials', confidence: 3, priority: 'low', isDone: true, doneOffset: -17, revStep: 2, nextRevOffset: 6 },
          { title: 'Biot-Savart Law and Magnetic Fields', confidence: 2, priority: 'high', isDone: false },
          { title: 'Ampere Circuital Law & Solenoids', confidence: 2, priority: 'medium', isDone: false },
        ],
      },
      {
        title: 'Module 3: Induction & AC Circuits',
        targetDateOffset: -5,
        topics: [
          { title: 'Faraday Law of Electromagnetic Induction', confidence: 1, priority: 'high', isDone: true, doneOffset: -1, revStep: 1, nextRevOffset: 0, notes: 'DUE TODAY! Very low confidence = 1, show first!' },
          { title: 'Lenz Law and Eddy Currents', confidence: 2, priority: 'medium', isDone: true, doneOffset: -4, revStep: 1, nextRevOffset: -3, notes: 'OVERDUE revision! Low confidence = 2' },
          { title: 'Inductance and LR/RC Time Constants', confidence: 2, priority: 'medium', isDone: false },
          { title: 'RLC Resonant Circuits and Quality Factor', confidence: 2, priority: 'low', isDone: false },
          { title: 'Maxwell Equations Overview', confidence: 1, priority: 'high', isDone: false },
          { title: 'Electromagnetic Wave Propagation', confidence: 1, priority: 'medium', isDone: false },
        ],
      },
      {
        title: 'Module 4: Thermodynamics & Heat Engine',
        targetDateOffset: 20,
        topics: [
          { title: 'Zeroth & First Laws of Thermodynamics', confidence: 2, priority: 'medium', isDone: false },
          { title: 'Ideal Gas Processes (Isothermal, Adiabatic)', confidence: 2, priority: 'high', isDone: false },
          { title: 'Second Law and Entropy Changes', confidence: 1, priority: 'high', isDone: false },
          { title: 'Carnot Cycle Efficiency Limits', confidence: 2, priority: 'medium', isDone: false },
          { title: 'Heat Conduction and Stefan-Boltzmann Radiation', confidence: 1, priority: 'low', isDone: false },
          { title: 'Kinetic Theory of Gases & Maxwell-Boltzmann', confidence: 1, priority: 'low', isDone: false },
        ],
      },
      {
        title: 'Module 5: Optics & Quantum Introduction',
        targetDateOffset: 40,
        topics: [
          { title: 'Wave Optics and Young Double Slit Experiment', confidence: 2, priority: 'medium', isDone: false },
          { title: 'Diffraction Gratings and Resolving Power', confidence: 1, priority: 'low', isDone: false },
          { title: 'Polarization and Brewster Angle', confidence: 1, priority: 'low', isDone: false },
          { title: 'Photoelectric Effect & Einstein Equation', confidence: 2, priority: 'high', isDone: false },
          { title: 'De Broglie Wavelength & Wave-Particle Duality', confidence: 1, priority: 'high', isDone: false },
          { title: 'Heisenberg Uncertainty Principle', confidence: 1, priority: 'medium', isDone: false },
        ],
      },
    ],
  },

  // ── Subject 3: Database Systems (Target ~60% done -> 18/30 = 60.0%) ──
  {
    subjectIndex: 3,
    modules: [
      {
        title: 'Module 1: Relational Model & ER Design',
        targetDateOffset: -55,
        topics: [
          { title: 'Relational Model Concepts and Constraints', confidence: 5, priority: 'medium', isDone: true, doneOffset: -83, revStep: 4, nextRevOffset: 15 },
          { title: 'ER Modeling (Entities, Relationships, Weak Entities)', confidence: 5, priority: 'high', isDone: true, doneOffset: -77, revStep: 4, nextRevOffset: 18 },
          { title: 'Mapping ER Diagrams to Relational Schemas', confidence: 4, priority: 'high', isDone: true, doneOffset: -73, revStep: 4, nextRevOffset: 20 },
          { title: 'Relational Algebra Operations (Select, Project, Join)', confidence: 4, priority: 'high', isDone: true, doneOffset: -67, revStep: 3, nextRevOffset: 6 },
          { title: 'Tuple Relational Calculus (TRC)', confidence: 3, priority: 'medium', isDone: true, doneOffset: -65, revStep: 3, nextRevOffset: 8 },
          { title: 'Foreign Keys and Referential Integrity', confidence: 5, priority: 'low', isDone: true, doneOffset: -59, revStep: 3, nextRevOffset: 10 },
        ],
      },
      {
        title: 'Module 2: Advanced SQL & Schema Design',
        targetDateOffset: -30,
        topics: [
          { title: 'Complex SQL Joins (Inner, Left, Full Outer)', confidence: 5, priority: 'high', isDone: true, doneOffset: -35, revStep: 3, nextRevOffset: 8 },
          { title: 'Nested Subqueries with Correlated Subqueries', confidence: 4, priority: 'high', isDone: true, doneOffset: -31, revStep: 3, nextRevOffset: 10 },
          { title: 'Window Functions (ROW_NUMBER, RANK, DENSE_RANK)', confidence: 4, priority: 'high', isDone: true, doneOffset: -27, revStep: 3, nextRevOffset: 12, resource: { title: 'Harvard CS50: SQL Window Functions & Normalization', url: 'https://cs50.harvard.edu/sql/2024/' } },
          { title: 'Aggregations with GROUP BY and HAVING', confidence: 5, priority: 'medium', isDone: true, doneOffset: -25, revStep: 3, nextRevOffset: 14 },
          { title: 'Materialized Views and SQL Triggers', confidence: 4, priority: 'low', isDone: true, doneOffset: -21, revStep: 2, nextRevOffset: 3 },
          { title: 'Common Table Expressions (CTEs) & Recursive Queries', confidence: 4, priority: 'medium', isDone: true, doneOffset: -19, revStep: 2, nextRevOffset: 5 },
        ],
      },
      {
        title: 'Module 3: Normalization & Functional Dependencies',
        targetDateOffset: -10,
        topics: [
          { title: 'Functional Dependencies and Armstrong Axioms', confidence: 3, priority: 'high', isDone: true, doneOffset: -16, revStep: 2, nextRevOffset: 7 },
          { title: 'Closure of Attribute Sets & Minimal Cover', confidence: 3, priority: 'high', isDone: true, doneOffset: -13, revStep: 2, nextRevOffset: 9 },
          { title: 'First (1NF) and Second (2NF) Normal Forms', confidence: 4, priority: 'medium', isDone: true, doneOffset: -10, revStep: 2, nextRevOffset: 12 },
          { title: 'Third Normal Form (3NF) Decomposition', confidence: 3, priority: 'high', isDone: true, doneOffset: -6, revStep: 1, nextRevOffset: -5, notes: 'OVERDUE revision' },
          { title: 'Boyce-Codd Normal Form (BCNF) Properties', confidence: 2, priority: 'medium', isDone: false },
          { title: 'Lossless-Join & Dependency-Preserving Tests', confidence: 2, priority: 'low', isDone: false },
        ],
      },
      {
        title: 'Module 4: Indexing & Query Processing',
        targetDateOffset: 15,
        topics: [
          { title: 'B-Tree and B+ Tree Index Architecture', confidence: 2, priority: 'high', isDone: true, doneOffset: -3, revStep: 1, nextRevOffset: -2, notes: 'OVERDUE revision! Low confidence = 2', resource: { title: 'PostgreSQL Documentation: B-Tree Index Performance', url: 'https://www.postgresql.org/docs/current/indexes-types.html' } },
          { title: 'Hash Indexing and Collision Handling', confidence: 3, priority: 'medium', isDone: true, doneOffset: -1, revStep: 1, nextRevOffset: 0, notes: 'DUE TODAY!' },
          { title: 'Clustered vs Non-Clustered Indexes', confidence: 2, priority: 'medium', isDone: false },
          { title: 'Query Execution Plans & Cost-Based Optimizer', confidence: 1, priority: 'high', isDone: false },
          { title: 'External Merge Sort for Query Joins', confidence: 1, priority: 'low', isDone: false },
          { title: 'Index Selection and Query Optimization', confidence: 1, priority: 'low', isDone: false },
        ],
      },
      {
        title: 'Module 5: Transactions & Concurrency',
        targetDateOffset: 35,
        topics: [
          { title: 'ACID Properties and Transaction States', confidence: 3, priority: 'high', isDone: false },
          { title: 'Two-Phase Locking (2PL) and Strict 2PL', confidence: 2, priority: 'high', isDone: false },
          { title: 'Deadlock Detection and Wait-for Graphs', confidence: 2, priority: 'medium', isDone: false },
          { title: 'Timestamp-Based Concurrency Protocols', confidence: 1, priority: 'low', isDone: false },
          { title: 'Multi-Version Concurrency Control (MVCC)', confidence: 2, priority: 'medium', isDone: false },
          { title: 'Write-Ahead Logging (WAL) & ARIES Recovery', confidence: 1, priority: 'high', isDone: false },
        ],
      },
    ],
  },

  // ── Subject 4: English (Target ~80% done -> 24/30 = 80.0%) ──
  {
    subjectIndex: 4,
    modules: [
      {
        title: 'Module 1: Technical Communication Fundamentals',
        targetDateOffset: -60,
        topics: [
          { title: 'Audience Analysis and Tone in Technical Writing', confidence: 5, priority: 'medium', isDone: true, doneOffset: -86, revStep: 4, nextRevOffset: 15 },
          { title: 'Clarity, Brevity, and Eliminating Passive Voice', confidence: 5, priority: 'high', isDone: true, doneOffset: -82, revStep: 4, nextRevOffset: 18, resource: { title: 'Purdue Online Writing Lab (OWL): Technical Writing Style', url: 'https://owl.purdue.edu/owl/subject_specific_writing/professional_technical_writing/' } },
          { title: 'Formal Email and Business Correspondence', confidence: 5, priority: 'low', isDone: true, doneOffset: -78, revStep: 4, nextRevOffset: 20 },
          { title: 'Executive Summaries and Abstract Drafting', confidence: 4, priority: 'high', isDone: true, doneOffset: -74, revStep: 4, nextRevOffset: 22 },
          { title: 'Document Design and Information Architecture', confidence: 5, priority: 'medium', isDone: true, doneOffset: -70, revStep: 4, nextRevOffset: 24 },
          { title: 'Proofreading Strategies and Error Spotting', confidence: 5, priority: 'low', isDone: true, doneOffset: -65, revStep: 3, nextRevOffset: 6 },
        ],
      },
      {
        title: 'Module 2: Professional Reports & Documentation',
        targetDateOffset: -45,
        topics: [
          { title: 'Technical Specifications and PRD Structure', confidence: 4, priority: 'high', isDone: true, doneOffset: -64, revStep: 3, nextRevOffset: 8 },
          { title: 'Lab Report Formatting & Results Presentation', confidence: 4, priority: 'medium', isDone: true, doneOffset: -62, revStep: 3, nextRevOffset: 10 },
          { title: 'Engineering Feasibility Studies Structure', confidence: 4, priority: 'high', isDone: true, doneOffset: -60, revStep: 3, nextRevOffset: 12 },
          { title: 'Citations and Referencing (IEEE & APA Standards)', confidence: 4, priority: 'medium', isDone: true, doneOffset: -58, revStep: 3, nextRevOffset: 14 },
          { title: 'Data Visualization in Reports (Tables & Charts)', confidence: 4, priority: 'low', isDone: true, doneOffset: -56, revStep: 3, nextRevOffset: 16 },
          { title: 'Progress and Status Reporting Frameworks', confidence: 5, priority: 'low', isDone: true, doneOffset: -54, revStep: 3, nextRevOffset: 18 },
        ],
      },
      {
        title: 'Module 3: Presentation & Oral Communication',
        targetDateOffset: -20,
        topics: [
          { title: 'Slide Deck Structure for Technical Talks', confidence: 5, priority: 'high', isDone: true, doneOffset: -35, revStep: 3, nextRevOffset: 5 },
          { title: 'Public Speaking Delivery and Vocal Modulation', confidence: 4, priority: 'medium', isDone: true, doneOffset: -32, revStep: 3, nextRevOffset: 8 },
          { title: 'Handling Q&A Sessions and Objections', confidence: 4, priority: 'medium', isDone: true, doneOffset: -28, revStep: 3, nextRevOffset: 10 },
          { title: 'Impromptu Speaking & Elevator Pitches', confidence: 4, priority: 'low', isDone: true, doneOffset: -25, revStep: 3, nextRevOffset: 12 },
          { title: 'Group Discussions and Collaborative Dialogue', confidence: 5, priority: 'medium', isDone: true, doneOffset: -22, revStep: 3, nextRevOffset: 15 },
          { title: 'Visual Aids and Non-Verbal Body Language', confidence: 4, priority: 'low', isDone: true, doneOffset: -19, revStep: 2, nextRevOffset: 5 },
        ],
      },
      {
        title: 'Module 4: Academic Writing & Critical Thinking',
        targetDateOffset: -5,
        topics: [
          { title: 'Thesis Statement Formulation', confidence: 4, priority: 'high', isDone: true, doneOffset: -16, revStep: 2, nextRevOffset: 7 },
          { title: 'Literature Review Synthesis Techniques', confidence: 4, priority: 'high', isDone: true, doneOffset: -13, revStep: 2, nextRevOffset: 9 },
          { title: 'Logical Fallacies and Argument Deconstruction', confidence: 4, priority: 'medium', isDone: true, doneOffset: -9, revStep: 2, nextRevOffset: 11 },
          { title: 'Peer Review Feedback and Revision Iterations', confidence: 4, priority: 'low', isDone: true, doneOffset: -5, revStep: 2, nextRevOffset: 14 },
          { title: 'Comparative Analysis Essays', confidence: 3, priority: 'medium', isDone: false },
          { title: 'Annotated Bibliographies', confidence: 3, priority: 'low', isDone: false },
        ],
      },
      {
        title: 'Module 5: Workplace Interviews & Negotiation',
        targetDateOffset: 15,
        topics: [
          { title: 'STAR Method for Behavioral Interviews', confidence: 5, priority: 'high', isDone: true, doneOffset: -3, revStep: 1, nextRevOffset: -2, notes: 'OVERDUE revision' },
          { title: 'Resume and Portfolio Curation', confidence: 4, priority: 'high', isDone: true, doneOffset: -1, revStep: 1, nextRevOffset: 0, notes: 'DUE TODAY!' },
          { title: 'Cover Letter Customization', confidence: 3, priority: 'medium', isDone: false },
          { title: 'Salary Negotiation Dialogue', confidence: 2, priority: 'medium', isDone: false },
          { title: 'Cross-Cultural Communication in Remote Teams', confidence: 3, priority: 'low', isDone: false },
          { title: 'Conflict Resolution and Constructive Critique', confidence: 2, priority: 'low', isDone: false },
        ],
      },
    ],
  },
]

function seedSyllabus(db: Database.Database, subjectIds: number[], today: string) {
  const insertModule = db.prepare(`
    INSERT INTO modules (subject_id, title, sort_order, target_date, created_at)
    VALUES (?, ?, ?, ?, ?)
  `)

  const insertTopic = db.prepare(`
    INSERT INTO topics (module_id, title, notes, priority, confidence, is_done, done_at, next_revision_date, revision_step, sort_order, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertEvent = db.prepare(`
    INSERT INTO topic_events (topic_id, type, date, confidence_at_time, topic_title, module_title, subject_name)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)

  const insertResource = db.prepare(`
    INSERT INTO topic_resources (topic_id, title, url)
    VALUES (?, ?, ?)
  `)

  const subjectNames = ['DSA', 'Maths', 'Physics', 'Database Systems', 'English']

  db.transaction(() => {
    for (const subDef of SYLLABUS_SEEDS) {
      const subjectId = subjectIds[subDef.subjectIndex]
      const subjectName = subjectNames[subDef.subjectIndex]

      let modOrder = 0
      for (const modDef of subDef.modules) {
        const targetDate = modDef.targetDateOffset != null ? offsetDate(today, modDef.targetDateOffset) : null
        const modRes = insertModule.run(subjectId, modDef.title, modOrder++, targetDate, offsetDate(today, -90))
        const moduleId = Number(modRes.lastInsertRowid)

        let topOrder = 0
        for (const topDef of modDef.topics) {
          const doneAt = topDef.isDone && topDef.doneOffset != null ? offsetDate(today, topDef.doneOffset) : null
          const nextRevDate = topDef.isDone && topDef.nextRevOffset != null ? offsetDate(today, topDef.nextRevOffset) : null
          const revStep = topDef.isDone ? (topDef.revStep ?? 1) : 0

          const topRes = insertTopic.run(
            moduleId,
            topDef.title,
            topDef.notes ?? null,
            topDef.priority ?? 'medium',
            topDef.confidence,
            topDef.isDone ? 1 : 0,
            doneAt,
            nextRevDate,
            revStep,
            topOrder++,
            offsetDate(today, -90)
          )
          const topicId = Number(topRes.lastInsertRowid)

          // 1. Topic events
          if (topDef.isDone && doneAt) {
            // 'done' event
            insertEvent.run(topicId, 'done', doneAt, topDef.confidence, topDef.title, modDef.title, subjectName)

            // 'revised' events for steps progressed
            if (revStep >= 2) {
              insertEvent.run(topicId, 'revised', offsetDate(doneAt, 1), topDef.confidence, topDef.title, modDef.title, subjectName)
            }
            if (revStep >= 3) {
              insertEvent.run(topicId, 'revised', offsetDate(doneAt, 4), topDef.confidence, topDef.title, modDef.title, subjectName)
            }
            if (revStep >= 4) {
              insertEvent.run(topicId, 'revised', offsetDate(doneAt, 11), topDef.confidence, topDef.title, modDef.title, subjectName)
            }
          }

          // 2. Topic resources
          if (topDef.resource) {
            insertResource.run(topicId, topDef.resource.title, topDef.resource.url)
          }
        }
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
