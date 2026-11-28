# HabitFlow — Comprehensive Application Documentation

> **HabitFlow** is an offline-first, privacy-respecting daily routine, habit, and academic syllabus tracker engineered specifically for university students. It combines daily habit reinforcement with structured course syllabus completion, spaced repetition revision reminders, and exam readiness forecasting—with zero login requirements, zero cloud dependencies, and 100% dynamic mathematical accuracy.

---

## Table of Contents

1. [Executive Overview & Purpose](#1-executive-overview--purpose)
2. [Why HabitFlow? Problems Solved](#2-why-habitflow-problems-solved)
3. [Core Architectural Invariants](#3-core-architectural-invariants)
4. [Complete Feature Walkthrough](#4-complete-feature-walkthrough)
   - [Daily Habits & Routines Tracking](#41-daily-habits--routines-tracking)
   - [Live Time-Based Activity Indicators](#42-live-time-based-activity-indicators)
   - [Subjects & Syllabus Tracker](#43-subjects--syllabus-tracker)
   - [Spaced Repetition & Revision Reminders](#44-spaced-repetition--revision-reminders)
   - [Exam Readiness Forecasting](#45-exam-readiness-forecasting)
   - [Consistency Heatmap (GitHub-Style)](#46-consistency-heatmap-github-style)
   - [Academic Analytics & Trends](#47-academic-analytics--trends)
   - [Break Mode, Rest Days & Settings](#48-break-mode-rest-days--settings)
   - [Data Portability & Deterministic Seed](#49-data-portability--deterministic-seed)
5. [Technology Stack](#5-technology-stack)
6. [Data Model & Database Schema](#6-data-model--database-schema)
7. [Calculation Engine & Mathematical Formulas](#7-calculation-engine--mathematical-formulas)
8. [API Endpoints Reference](#8-api-endpoints-reference)
9. [Installation, Testing & Production Deployment](#9-installation-testing--production-deployment)
10. [Presentation & Demo Script](#10-presentation--demo-script)

---

## 1. Executive Overview & Purpose

University students manage a dual workload every day:
1. **Daily Habits & Routines:** Waking on time, hydration, gym sessions, meditation, and daily review.
2. **Academic Syllabus Execution:** Tracking tens of course modules and hundreds of topics across subjects (e.g. DSA, Engineering Maths, Database Architecture, Physics), scheduling revisions before exams, and meeting semester deadlines.

Most habit trackers fail students because they treat habits as isolated daily checkmarks with no concept of an academic semester, no syllabus tracking, no exam period protection, and no ability to edit routines without corrupting past streak history.

**HabitFlow solves this completely.** It is a standalone web application designed for a single local student. It runs directly on the student's machine using an embedded SQLite database. Every metric, progress ring, streak count, weekly study total, and completion percentage is computed dynamically in-memory by a unified calculation engine from recorded logs.

---

## 2. Why HabitFlow? Problems Solved

| Problem in Conventional Trackers | How HabitFlow Solves It |
|---|---|
| **Account & Cloud Friction:** Requires email, passwords, cloud subscriptions, and internet connectivity. | **Local-First & Zero Friction:** No login or registration. Runs entirely offline on a local SQLite file (`server/data/habitflow.db`). Fast, private, and distraction-free. |
| **Streak Demoralization:** Missing a single day due to illness or exam travel destroys a 30-day streak, discouraging students from continuing. | **Break Mode & Excused Skips:** Students can declare rest days or mark items as `Skipped` with a note. Excused skips do not penalize completion % and never break streaks. |
| **Disconnect Between Habits and Academics:** Tracks "read 30 mins" as a generic habit, ignoring syllabus progress, modules, and upcoming exam dates. | **Integrated Syllabus & Exam Readiness:** Combines daily habits with a full Subject > Module > Topic syllabus hierarchy, spaced repetition revision reminders, and exam readiness calculations. |
| **Historical Data Corruption:** Renaming or altering a habit modifies past history and distorts previous weeks' charts. | **Versioned Immutability:** Habit edits close the previous version today and spawn a new version from today forward. Past logs and yearly heatmaps remain 100% historically true. |
| **Hardcoded or Desynchronized Numbers:** Dashboard stats, heatmaps, and analytics use different SQL queries and disagree with each other. | **Single Source of Truth Engine:** A pure calculation function (`buildDaySummaries()`) produces the atomic day summaries consumed by every screen in the app. |

---

## 3. Core Architectural Invariants

### 1. Single Source of Truth
No derived state (such as "current streak", "consistency rate", or "today completion %") is stored as static numbers in the database. When a page loads, the backend calculation engine queries raw version configurations and actual daily logs, runs `buildDaySummaries(from, to)`, and computes all statistics deterministically.

### 2. Immutable Historical Versioning
- Every activity has a permanent ID in `activities`.
- Configuration details (name, target type, target value, weekdays, scheduled times) live in `activity_versions`.
- Modifying an activity today closes the current version (`valid_to = today`) and inserts a new version (`valid_from = today`).
- Archiving an activity or subject is a soft delete (`archived_at = today`). Past logs and past charts remain intact forever.

### 3. Event-Sourced Syllabus History
Syllabus topics are tracked via a dedicated `topic_events` ledger:
- When a topic is completed, undone, or revised, an event row is recorded (`topic_id, type, date, confidence_at_time, topic_title, module_title, subject_name`).
- Syllabus progress charts and revision velocity over time are reconstructed from these immutable events.

### 4. Local Time Formatting (No UTC Drift)
All dates are stored and compared as local `YYYY-MM-DD` text strings (never UTC timestamps). This eliminates timezone offset bugs where habits logged at 11:30 PM shift to the following day.

---

## 4. Complete Feature Walkthrough

### 4.1 Daily Habits & Routines Tracking
- **Routines Organization:** Habits are categorized into customizable routines (e.g. *Morning Routine*, *Classes & Self-study*, *Assignments & Revision*, *Fitness & Health*, *Night Routine*), each with an icon, color badge, and sort order.
- **Three Target Types:**
  - `check`: Binary daily tick (e.g., "Wake up by 7:00 AM").
  - `count`: Numerical counter with custom units (e.g., "LeetCode: 2 problems", "Hydration: 8 glasses").
  - `duration`: Time-based target (e.g., "DSA Theory: 90 min"). When completed on the Today page, a duration modal lets the student confirm or adjust actual study minutes spent.
- **Weekday Bitmask:** Any combination of days (Mon–Sun) can be scheduled using bitwise operations (`127 = everyday`, `31 = weekdays`, `96 = weekends`).
- **Active/Paused Toggle:** Habits can be temporarily paused from today onwards without deleting their historical records.

### 4.2 Live Time-Based Activity Indicators
Timed activities show real-time progress on the **Today** page:
- **Scheduled Time Windows:** Optional `start_time` and `end_time` (24-hour `HH:mm`) can be assigned to activities.
- **Vertical Progress Indicator:** A slim 4px wide, 70% height bar on the left edge inside the habit card fills from bottom to top as scheduled time elapses.
  - Track: Light grey-violet (`#ECEAF3`).
  - Fill: Primary violet `#7C3AED` during execution, solid violet `#6D28D9` when completed, soft amber `#F59E0B` when overdue, and muted grey `#D1D5DB` when skipped/missed.
  - Smooth 500ms ease transition with a faint top-edge pulse during active windows (respects `prefers-reduced-motion`).
- **Accessible:** Includes `role="progressbar"`, `aria-valuenow`, `aria-valuemin="0"`, `aria-valuemax="100"`, and `aria-label`.
- **Live Updates:** Driven by a single shared `useNow` hook ticking every 30 seconds. Automatically pauses when the browser tab is hidden and recalculates immediately upon refocus. Detects midnight rollover automatically.
- **Preview Simulation:** Supports `?mockTime=HH:mm` in the URL (e.g., `/today?mockTime=10:15`) to preview all time states with a top banner and reset button.

### 4.3 Subjects & Syllabus Tracker
A dedicated academic syllabus tracking system structured hierarchically:
$$\text{Subject} \longrightarrow \text{Modules (Units/Chapters)} \longrightarrow \text{Topics (Checkable Items)}$$
- **Subjects:** Name, color, sort order, and link to exams. Displays total study hours logged from daily habit sessions, topics completed/total, and overall syllabus progress bar.
- **Modules:** Target dates, collapse/expand toggles, drag-and-drop reordering, and module-level progress percentages.
- **Topics:** Title, rich notes, priority (`low`, `medium`, `high`), confidence rating (1 to 5 stars), checkbox status, and attached resource links (PDF lecture notes, YouTube tutorials, textbook URLs).
- **Bulk Import ("Paste a List"):** Allows students to paste multi-line syllabi directly to create all topics or modules in a single action.
- **Quick Module Actions:** "Mark whole module done" and "Reset module" with an undo toast mechanism.
- **Weighted Progress Mode:** Optional setting where high-priority topics count double towards completion percentages.

### 4.4 Spaced Repetition & Revision Reminders
When a syllabus topic is ticked off as completed, HabitFlow automatically schedules spaced repetition intervals:
$$\text{Day } +1 \longrightarrow \text{Day } +3 \longrightarrow \text{Day } +7 \longrightarrow \text{Day } +21$$
- **Revision Queue:** Topics due for review appear in a prominent "Revise today" queue.
- **Confidence Prioritization:** Weak topics (1–2 stars confidence) are prioritized at the top of the queue.
- **One-Tap Review:** Clicking "Revised" advances the topic to the next interval step and logs a `revised` event to history.
- **Study Habit Connection:** Completing an academic study habit triggers a one-tap prompt asking if the student wants to tick off topics from that subject's current module.

### 4.5 Exam Readiness Forecasting
Links subjects to semester exam periods to answer: *"Am I on track to finish this syllabus before the exam?"*
- **Inputs:**
  - $\text{Topics Remaining}$
  - $\text{Days Remaining until Exam}$
  - $\text{Pace Needed} = \frac{\text{Topics Remaining}}{\text{Days Left}}$
  - $\text{Actual Velocity} = \text{Average topics completed per day over the last 14 days}$
- **Readiness Status:**
  - **On Track:** Actual velocity $\ge$ Pace needed.
  - **Slightly Behind:** Actual velocity $\ge 70\%$ of pace needed.
  - **Behind:** Actual velocity $< 70\%$ of pace needed.

### 4.6 Consistency Heatmap (GitHub-Style)
A 52-week grid rendering every day of the academic year:
- **Rest Days (Grey `#E5E7EB`):** Declared holidays, vacation breaks, or days where all items were excused. Streaks skip past these safely.
- **Zero Days (Soft Rose `#FFE4E6`):** Days where habits were scheduled but none were completed.
- **Four Violet Intensity Levels:**
  - Level 2: $< 40\%$ completion
  - Level 3: $40\% - 69\%$ completion
  - Level 4: $70\% - 89\%$ completion
  - Level 5: $\ge 90\%$ completion
- **Exam Period Badges:** Highlighted with amber accent indicators.
- **Interactive Inspection:** Hovering reveals a detailed tooltip with counts. Clicking any day opens the **Day Detail Panel** with full item breakdowns and a button to jump to that day's tracking view.
- **View Modes:** Toggle between **Full Year** and **This Semester**.

### 4.7 Academic Analytics & Trends
- **Time Filters:** Switch between 7 Days, 30 Days, 90 Days, This Semester, and Custom Date Ranges.
- **Completion Velocity:** Daily percentage curve with a 7-day rolling moving average line.
- **Day-of-Week Consistency:** Identifies productivity patterns across weekdays versus weekends.
- **Study Volume Distribution:** Recharts breakdown of hours spent per subject vs. the student's weekly study goal.
- **Exam Crunch Comparison:** Contrasts habits and study hours during exam weeks against baseline regular semester weeks.
- **Habit Rankings:** Surfaces the top 5 most reliable habits and bottom 5 habits needing attention.
- **Syllabus Analytics:** Topics completed per week bar chart, syllabus completion by subject, average confidence ratings, and revision completion rates.

### 4.8 Break Mode, Rest Days & Settings
- **Break Mode:** Allows students to mark a multi-day date range (e.g., campus festival, family trip, flu recovery) as rest days with one tap, protecting streaks from breaking.
- **Configurable Streak Threshold:** Slider from $40\%$ to $100\%$ (default $60\%$) defining what counts as a "good day" to extend a streak.
- **Weekly Study Goal:** Customizable target hours (default 15 hours/week).
- **Semester Dates:** Configure semester start and end dates to focus views on current academic terms.

### 4.9 Data Portability & Deterministic Seed
- **Full JSON Backup Export/Import:** One-click download of the complete database into an atomic, formatted JSON file, and one-click restore with transaction rollback safety.
- **Mulberry32 PRNG Seed Generator:** A deterministic 90-day collegiate dataset featuring authentic patterns:
  - High weekday academic consistency, relaxed weekend habits.
  - Midterm crunch with rising study hours.
  - 4-day festival break mode preserving streaks.
  - Current streak between 6 and 12 days, longest streak 15 to 25 days, overall consistency 60%–75%.
  - Historical demos: habits that shifted schedules 40 days ago, habits added 30 days ago, and archived routines still visible in past history.

---

## 5. Technology Stack

```
                              ┌───────────────────────────────────┐
                              │     React 18 + Vite (SPA)         │
                              │  Tailwind CSS + Framer Motion     │
                              │  TanStack Query v5 + Recharts     │
                              └─────────────────┬─────────────────┘
                                                │ REST API (JSON)
                                                ▼
                              ┌───────────────────────────────────┐
                              │       Express + TypeScript        │
                              │       Zod Request Validation      │
                              └─────────────────┬─────────────────┘
                                                │
                       ┌────────────────────────┴────────────────────────┐
                       ▼                                                 ▼
        ┌─────────────────────────────┐                   ┌─────────────────────────────┐
        │  Pure Calculation Engine    │                   │   better-sqlite3 (SQLite)   │
        │  buildDaySummaries()        │                   │   WAL Mode, FK Enforced     │
        │  getTimeState()             │                   │   Immutable Schema v1-v3    │
        └─────────────────────────────┘                   └─────────────────────────────┘
```

### Frontend (`client/`)
- **React 18 & TypeScript:** Strict typing across all components and API layers.
- **Vite:** Rapid HMR development and production asset bundling.
- **Tailwind CSS:** Custom design tokens, soft surface colors (`#FAFAFC`), brand violet (`#7C3AED`), status badges, and accessibility rings.
- **Framer Motion:** Micro-interactions, slide-over drawers, modal animations, and toast popups.
- **TanStack Query v5:** Server state caching, optimistic UI updates, and automated query invalidation.
- **Recharts:** Responsive completion curves, study distribution bar charts, and syllabus velocity graphs.
- **Lucide React:** Consistent iconography.
- **date-fns:** Local date calculations without UTC shift.

### Backend (`server/`)
- **Node.js & Express:** Lightweight, fast REST API.
- **TypeScript:** Shared type definitions and strict compile-time validation.
- **better-sqlite3:** Synchronous, high-performance SQLite driver with Write-Ahead Logging (`PRAGMA journal_mode = WAL`) and foreign key constraints enabled.
- **Zod:** Strict runtime schema validation on all POST, PUT, and PATCH endpoints.
- **Vitest:** 95 automated unit and integration tests executing in under 2 seconds.

---

## 6. Data Model & Database Schema

The database consists of 13 interconnected tables migrated via `schema_migrations`:

```
┌──────────────┐       ┌───────────────────────┐       ┌────────────────────────┐
│   subjects   │◄──────┤   activity_versions   ├──────►│       activities       │
└──────┬───────┘       │ (immutable snapshots) │       └───────────┬────────────┘
       │               └───────────────────────┘                   │
       ▼                                                           ▼
┌──────────────┐       ┌───────────────────────┐       ┌────────────────────────┐
│   modules    │       │       routines        │       │          logs          │
└──────┬───────┘       └───────────────────────┘       │ (immutable daily logs) │
       │                                               └────────────────────────┘
       ▼
┌──────────────┐       ┌───────────────────────┐       ┌────────────────────────┐
│    topics    ├──────►│     topic_events      │       │      exam_periods      │
└──────┬───────┘       │    (event-sourced)    │       └────────────────────────┘
       │               └───────────────────────┘
       ▼                                               ┌────────────────────────┐
┌──────────────┐                                       │       rest_days        │
│ topic_res... │                                       └────────────────────────┘
└──────────────┘
```

### Table Definitions

| Table | Columns | Purpose |
|---|---|---|
| `settings` | `key (PK), value` | App configuration (display name, streak threshold, goal hours, semester dates, weighted progress). |
| `subjects` | `id (PK), name, color, sort_order, archived_at` | Academic subjects (DSA, Maths, Physics, etc.). Soft-deletable. |
| `modules` | `id (PK), subject_id, title, sort_order, target_date, archived_at, created_at` | Syllabus chapters/units within a subject. |
| `topics` | `id (PK), module_id, title, notes, priority, confidence, is_done, done_at, next_revision_date, revision_step, sort_order, archived_at, created_at` | Individual topics with confidence ratings (1–5) and spaced repetition tracking. |
| `topic_events` | `id (PK), topic_id, type (done/undone/revised), date, confidence_at_time, topic_title, module_title, subject_name, created_at` | Immutable audit log of every syllabus action for historical charts. |
| `topic_resources` | `id (PK), topic_id, title, url` | Educational links and references attached to topics. |
| `routines` | `id (PK), name, color, icon, sort_order, archived_at, created_at` | Routine containers (Morning, Fitness, Night, etc.). Soft-deletable. |
| `activities` | `id (PK), archived_at, created_at` | Permanent activity identity. |
| `activity_versions` | `id (PK), activity_id, routine_id, subject_id, name, description, target_type, target_value, target_unit, weekdays, start_time, end_time, valid_from, valid_to, is_active` | Immutable version records. Editing creates a new version from today. |
| `logs` | `id (PK), activity_id, version_id, date, status, minutes_actual, note, activity_name, routine_name, subject_name, logged_at` | Daily check-in log with immutable snapshots of habit metadata. Unique on `(activity_id, date)`. |
| `exam_periods` | `id (PK), name, start_date, end_date, subject_id, archived_at` | Academic exam dates for countdowns and readiness formulas. |
| `rest_days` | `date (PK), note` | Protected rest dates (single rest days or break mode blocks). |
| `schema_migrations` | `version (PK), applied_at` | Tracks applied schema versions (v1, v2, v3). |

---

## 7. Calculation Engine & Mathematical Formulas

The calculation engine in [server/src/engine/engine.ts](file:///c:/Users/Nithin%20N/Documents/GitHub/pbl/server/src/engine/engine.ts) is entirely composed of pure functions without database side effects.

### 1. Daily Completion Percentage
$$\text{pct} = \begin{cases} 
\text{null} & \text{if Day is Rest or Future} \\
\frac{\text{completed}}{\text{completed} + \text{missed} + \text{pending}} & \text{if Day is Today} \\
\frac{\text{completed}}{\text{completed} + \text{missed}} & \text{if Day is Past}
\end{cases}$$
*Note: Skipped habits are explicitly excluded from both numerator and denominator.*

### 2. Day Classification
- **Rest Day:** If date is in `rest_days`, OR nothing scheduled, OR every scheduled item was skipped.
- **Zero Day:** Scheduled $> 0$, completed $= 0$, and missed $> 0$.
- **Active Day:** Scheduled $> 0$ and completed $> 0$.
- **Good Day:** $\text{pct} \times 100 \ge \text{streak\_threshold}$ (default 60%).

### 3. Heatmap Intensity Levels
$$\text{level} = \begin{cases}
-1 & \text{Future day} \\
0 & \text{Rest day (Grey)} \\
1 & \text{Zero day (Soft Rose)} \\
2 & \text{pct} < 40\% \text{ (Lightest Violet)} \\
3 & 40\% \le \text{pct} < 70\% \text{ (Mid-Light Violet)} \\
4 & 70\% \le \text{pct} < 90\% \text{ (Mid-Dark Violet)} \\
5 & \text{pct} \ge 90\% \text{ (Darkest Violet)}
\end{cases}$$

### 4. Streak Calculation
- Scanning chronologically forward up to yesterday:
  - If Day is **Good**: Streak increases by 1.
  - If Day is **Rest**: Streak count is unchanged (skips safely).
  - If Day is **Active but not Good**, or **Zero Day**: Streak resets to 0.
- For **Today**:
  - If today is already **Good**: Increments streak by 1.
  - If today is in progress: Streak is maintained (does not break prematurely).

### 5. Exam Readiness Formula
$$\text{Pace Needed} = \frac{\text{Remaining Topics}}{\max(1, \text{Days until Exam})}$$
$$\text{Actual Velocity} = \frac{\sum \text{Topics Completed in Last 14 Days}}{14}$$
$$\text{Readiness Status} = \begin{cases}
\text{"On track"} & \text{if Actual Velocity} \ge \text{Pace Needed} \\
\text{"Slightly behind"} & \text{if Actual Velocity} \ge 0.7 \times \text{Pace Needed} \\
\text{"Behind"} & \text{otherwise}
\end{cases}$$

---

## 8. API Endpoints Reference

All endpoints return JSON and validate inputs using Zod schemas.

### Daily Tracking & Dashboard
- `GET /api/dashboard`: Aggregated dashboard metrics (today summary, streaks, checklist, study hours, next exam).
- `GET /api/today`: Day summary for current local date.
- `GET /api/logs/day/:date`: Summary and items for any date (`YYYY-MM-DD`).
- `POST /api/logs`: Record habit check-in (`activity_id, date, status, minutes_actual, note`).
- `DELETE /api/logs/:activity_id/:date`: Remove log entry (resets item to pending).

### Routines & Activities
- `GET /api/routines`: Active routines with nested activities.
- `POST /api/routines`: Create routine (`name, color, icon`).
- `PUT /api/routines/:id`: Update routine.
- `PUT /api/routines/reorder`: Reorder routines array (`orders: [{ id, sort_order }]`).
- `DELETE /api/routines/:id`: Soft delete routine.
- `GET /api/activities`: List current activity version configurations.
- `POST /api/activities`: Create activity with initial version valid from today.
- `PUT /api/activities/:id`: Versioned edit (creates new version starting today).
- `PATCH /api/activities/:id/toggle`: Versioned active/paused toggle.
- `DELETE /api/activities/:id`: Soft delete activity.

### Subjects & Syllabus
- `GET /api/syllabus/subjects`: All active subjects with progress % and study hours.
- `POST /api/syllabus/subjects`: Create subject.
- `GET /api/syllabus/subjects/:id`: Full subject breakdown (modules, topics, resources, weakest topics).
- `POST /api/syllabus/modules`: Create module.
- `PUT /api/syllabus/modules/:id`: Update module.
- `POST /api/syllabus/modules/bulk`: Bulk paste module titles.
- `POST /api/syllabus/modules/:id/complete-all`: Mark all topics in module done.
- `POST /api/syllabus/modules/:id/reset`: Reset all topics in module.
- `POST /api/syllabus/topics`: Create topic.
- `PUT /api/syllabus/topics/:id`: Update topic.
- `POST /api/syllabus/topics/bulk`: Bulk paste topics into a module.
- `POST /api/syllabus/topics/:id/toggle`: Toggle topic done/undone (records `topic_events` row).
- `POST /api/syllabus/topics/:id/revise`: Mark topic revised (advances revision step).
- `GET /api/syllabus/revision-queue`: Topics due for spaced repetition review.
- `GET /api/syllabus/exam-readiness`: Readiness statistics for all subjects linked to exams.
- `GET /api/syllabus/analytics`: Syllabus completion velocity and subject breakdown charts.
- `POST /api/syllabus/starter`: Creates standard collegiate starter syllabus.

### Heatmap, Analytics & Settings
- `GET /api/heatmap?year=YYYY`: Full 52-week day summaries and exam dates.
- `GET /api/streaks`: Current streak, longest streak, and historical streaks log.
- `GET /api/analytics?range=30d`: Academic trends, subject study hours, and exam comparison.
- `GET /api/exam-periods`: List active exam periods.
- `POST /api/exam-periods`: Create exam period (`name, start_date, end_date, subject_id`).
- `POST /api/rest-days`: Declare single rest day or multi-day break mode.
- `GET /api/export`: Dumps entire SQLite database to JSON.
- `POST /api/export/import`: Restores database atomically from JSON backup.
- `POST /api/demo/reset`: Resets database with deterministic 90-day demo dataset.

---

## 9. Installation, Testing & Production Deployment

### Prerequisites
- **Node.js** v18 or higher (Node v20 or v24 recommended)
- **npm** v9 or higher

### 1. Installation
```bash
# Clone the repository
git clone https://github.com/your-username/habitflow.git
cd habitflow

# Install all workspace dependencies
npm install
cd server && npm install
cd ../client && npm install
cd ..
```

### 2. Development Mode (Hot Reload)
Runs the Express API on port 3001 and Vite React dev server on port 5173 concurrently:
```bash
npm run dev
```
- **Web App:** `http://localhost:5173`
- **Backend API:** `http://localhost:3001/api`

### 3. Production Build & Single-Port Serving
Compiles the React application into optimized static assets and serves both the client and API on one port (`3001`):
```bash
# Build client and server
npm run build

# Start production server
npm start
```
- Open `http://localhost:3001` in your browser.

### 4. Running the Test Suite
HabitFlow includes **95 automated tests** covering calculation math, streak algorithms, activity versioning, database migrations, syllabus event sourcing, and seed determinism:
```bash
npm test
```
Or directly inside `server`:
```bash
cd server && npx vitest run
```

### 5. Seeding Demo Data
Populate the database with the realistic 90-day student dataset:
```bash
cd server && npx tsx src/db/seed.ts
```
*(You can also reset demo data anytime from the **Settings** page by typing `RESET`).*

---

## 10. Presentation & Demo Script

*(Step-by-step walkthrough for presenting HabitFlow in 3–5 minutes).*

1. **Introduction (30s):**
   > *"Good morning! This is **HabitFlow**, a routine and syllabus tracker designed specifically for college students. Unlike typical habit apps that require cloud accounts or use static numbers, HabitFlow runs locally, requires zero login, and **calculates every number, percentage, and chart dynamically in-memory from stored SQLite logs**. It guarantees 100% historical accuracy: editing habits today never rewrites your past streak history."*

2. **Dashboard & Live Time Indicators (45s):**
   > *"On the **Dashboard**, we see today's completion ring, our current **9-day streak**, our record **22-day streak**, weekly study hours against our 15h goal, and next exam countdown. Notice on the **Today page**, timed habits display a slim vertical progress bar that fills live as the scheduled time passes, with labels like 'Starts in 45 min' or 'In progress • 20 min left'. We can test any time of day by simply typing `?mockTime=10:15` in the URL."*

3. **Daily Tracking & Rest Days (30s):**
   > *"On **Today**, habits are grouped by routine. When completing a duration habit like 'DSA Theory', we confirm actual study minutes. If a student is traveling or sick, they mark a habit as **Skipped** with an excused reason—it is excluded from the percentage formula and will not break their streak. Past dates can be reviewed, while future dates are strictly read-only."*

4. **Subjects & Syllabus Tracker (45s):**
   > *"In the **Subjects** section, students manage complete course syllabi: Subject $\to$ Modules $\to$ Topics. Students can paste an entire syllabus at once, attach lecture slides or YouTube links, and set confidence ratings from 1 to 5 stars. When a topic is ticked, HabitFlow schedules **spaced repetition revisions at 1, 3, 7, and 21 days**, placing due topics into a 'Revise today' queue with weakest confidence first."*

5. **Exam Readiness & Yearly Heatmap (45s):**
   > *"On the **Exam Readiness** screen, HabitFlow calculates whether the student is 'On track' or 'Behind' by comparing required daily topic pace against their actual 14-day completion velocity. On the **Consistency** page, our 52-week GitHub heatmap displays rest days in grey, zero days in soft rose, exam periods in amber, and four violet intensity levels. Clicking any day opens the exact habit log recorded on that date."*

6. **Settings, Break Mode & Portability (30s):**
   > *"In **Settings**, students can configure their streak threshold, activate **Break Mode** to protect their streak across vacation periods, or export a complete JSON backup with one click. Everything is responsive, accessible, and all 95 automated tests pass cleanly."*

---

## 📜 License
MIT License. Built for students who value consistency, academic momentum, and privacy.
