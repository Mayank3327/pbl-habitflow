# HabitFlow — Student Habit & Routine Tracker

> A polished, offline-first habit and academic routine tracker engineered specifically for college students. Runs locally for a single student with zero login friction. Every metric, streak, percentage, and chart on screen is calculated dynamically in memory from stored SQLite data — nothing is hardcoded.

---

## 🌟 Key Highlights

- **Single Source of Truth Calculation Engine:** Dashboard, GitHub-style heatmaps, streaks, and analytics all call the unified `buildDaySummaries()` engine, ensuring metrics never disagree.
- **Historical Accuracy & Versioned Snapshots:** Editing or archiving routines, activities, or subjects applies strictly from today forward. Past logs, historical streaks, and yearly heatmaps remain 100% immutable.
- **Subjects & Syllabus Tracker:**
  - Full academic hierarchy: **Subject $\to$ Modules $\to$ Topics** with checkboxes, notes, priorities, and 1–5 star confidence ratings.
  - **Spaced Repetition Reminders:** Automatically schedules reviews at 1, 3, 7, and 21 days with a prioritized "Revise today" queue.
  - **Exam Readiness Forecasting:** Compares required topic completion pace against real 14-day study velocity to output live readiness status ("On track", "Slightly behind", "Behind").
  - **Bulk Import & Topic Resources:** Paste multi-line syllabi in one click and link YouTube lectures or PDF notes.
- **Live Time-Based Activity Indicators (Today Page):**
  - Optional scheduled time windows (`start_time` and `end_time` in 24-hour `HH:mm`).
  - Slim 4px vertical progress indicator inside the row card that fills live from bottom to top as scheduled time passes.
  - State-specific tones (primary violet, calmer solid violet on completed, soft amber on overdue, muted grey on skipped/missed).
  - Time labels and live countdowns (e.g. `Starts in 45 min`, `In progress • 20 min left`, `Completed`, `Overdue`).
  - Accessible `role="progressbar"` with ARIA attributes and `@media (prefers-reduced-motion)` support.
  - URL preview support: `?mockTime=HH:mm` simulates any time of day with a dismissible banner.
- **Student-Tailored Controls:**
  - **Daily Tracking:** Fast checkbox, count targets, or duration targets with actual minutes confirmed.
  - **Exam Periods:** Visualized directly on the yearly heatmap with countdown badges and academic crunch analytics.
  - **Break Mode:** Protect your streak across vacations, campus festivals, or illnesses in a single action.
  - **Weekly Study Target:** Visual progress bar against a customizable weekly study goal (default 15 hours).
  - **Data Portability:** Full JSON backup export and import, plus typed `RESET` demo data generator.
  - **Realistic 90-Day Demo Dataset:** Deterministic seed generator powered by Mulberry32 PRNG.

---

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite, TypeScript, Tailwind CSS, React Router v6, TanStack Query v5, Recharts, Framer Motion, date-fns, lucide-react |
| **Backend** | Node.js (v18+), Express, TypeScript, `better-sqlite3` (SQLite with WAL mode), Zod |
| **Testing** | Vitest (95 unit and integration tests covering calculation engine, streaks, seed determinism, activity versioning, syllabus event sourcing, and time state math) |
| **Design** | Clean light surface palette (`#FAFAFC`), rounded cards (12–16px), violet accents (`#7C3AED`), status badges, zero-day rose alerts, full keyboard focus rings, reduced-motion compliance |

---

## 📐 Business Rules & Calculation Engine

1. **Statuses:**
   - `Completed`: Habit was achieved.
   - `Skipped`: Excused absence with optional note (deliberate, e.g. sick, traveling, symposium). **Excluded from completion % calculation and does not break streaks.**
   - `Missed`: Scheduled habit was not completed.
   - `Pending`: No log record on **today** (in progress).
2. **Auto-Missed Without a Scheduler:**
   - A scheduled habit on any **past** date with no record automatically resolves to `Missed` upon read.
   - Today with no record resolves to `Pending`.
3. **Daily Completion Percentage Formula:**
   $$\text{Daily Completion \%} = \frac{\text{completed}}{\text{completed} + \text{missed}}$$
   *(Skipped items are excluded. For today, pending items are included in the denominator as incomplete progress).*
4. **Rest Day vs. Zero Day:**
   - **Rest Day:** Declared break/rest day, OR nothing scheduled, OR every scheduled habit was excused/skipped. *(Rendered in neutral grey `#E5E7EB`).*
   - **Zero Day:** Habits were scheduled, but zero were completed. *(Rendered in soft rose `#FFE4E6` with a rose border).*
5. **Streak Rules:**
   - A day is **Good** if its completion % is $\ge$ streak threshold (configurable 40%–100%, default 60%).
   - A good day **extends** the streak.
   - An active day below the threshold **breaks** the streak.
   - A rest day **skips** harmlessly (neither extends nor breaks).
   - Today in progress and below the threshold **does not break** the current streak yet.
6. **Immutable Historical Accuracy:**
   - Activities have a permanent ID. Configuration details live in `activity_versions`.
   - Editing an activity closes the current version (`valid_to = today`) and creates a new version starting today (`valid_from = today`).
   - Archiving is a soft delete (`archived_at = today`). History remains intact forever.
   - Logs store immutable snapshots of names, routine names, and subject tags at the moment of logging.
   - Syllabus actions write to `topic_events` to preserve history regardless of topic edits or reorders.

---

## 🚀 Quick Start Guide

### Prerequisites
- **Node.js** v18 or higher (tested on Node v20 & v24)
- **npm** v9 or higher

### 1. Installation
```bash
# Clone the repository
git clone https://github.com/your-username/habitflow.git
cd habitflow

# Install root, client, and server dependencies
npm install
cd server && npm install
cd ../client && npm install
cd ..
```

### 2. Development Mode (Hot Reload)
Start the frontend and backend concurrently:
```bash
npm run dev
```
- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:3001/api`

### 3. Production Build & Single-Port Serving
Build the complete application and serve everything on port 3001:
```bash
npm run build
npm start
```
- Open `http://localhost:3001` in your browser.
- Serves the compiled production React client and REST API from a single Express server.

### 4. Running Automated Tests
Run the comprehensive Vitest test suite (**95 tests**):
```bash
npm test
```
Or directly inside `server`:
```bash
cd server && npx vitest run
```

### 5. Seeding the Demo Data
The repository includes a deterministic 90-day college student dataset covering routines, academic subjects (DSA, Maths, Physics, Database Systems, English), midterms, festival breaks, and timed habits:
```bash
cd server
npx tsx src/db/seed.ts
```
*(You can also reset demo data anytime from the **Settings** page by typing `RESET`).*

---

## 📁 Project Architecture

```
pbl/
├── DOCUMENTATION.md             # Comprehensive full application documentation
├── readme.md                    # Project README and quick reference
├── package.json                 # Root script coordinator
├── client/                      # React 18 + Vite + TypeScript frontend
│   ├── vite.config.ts           # Proxies /api -> :3001, builds to server/public
│   ├── tailwind.config.js       # Design tokens, violet brand palette, custom radii
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/AppLayout.tsx     # Desktop sidebar + mobile tab navigation
│   │   │   ├── heatmap/Heatmap.tsx      # 52-week GitHub-style matrix + hover tooltips
│   │   │   ├── today/                   # DurationModal, SkipModal, RestDayModal, TopicPrompt
│   │   │   ├── routines/                # RoutineModal, ActivityDrawer, SubjectModal
│   │   │   ├── subjects/                # ModuleCard, TopicItem, BulkAddModal, RevisionQueue
│   │   │   ├── settings/                # ExamPeriodModal, BreakModeModal, ResetModal
│   │   │   └── ui/                      # Modal, Drawer, Toast, EmptyState, Skeleton
│   │   ├── hooks/
│   │   │   └── useNow.ts                # Shared 30s timer, visibility change, midnight rollover
│   │   ├── pages/
│   │   │   ├── DashboardPage.tsx        # Greeting, stats cards, syllabus widget, study progress
│   │   │   ├── TodayPage.tsx            # Date strip, grouped habits, live progress bars, complete/skip
│   │   │   ├── RoutinesPage.tsx         # Versioned management, weekday pills, subjects, time windows
│   │   │   ├── SubjectsPage.tsx         # Syllabus tree, modules, revision reminders, exam readiness
│   │   │   ├── SubjectDetailPage.tsx    # Subject progress ring, module breakdown, weakest topics
│   │   │   ├── ConsistencyPage.tsx      # Yearly heatmap, day detail panel, past streaks
│   │   │   ├── AnalyticsPage.tsx        # Range switcher, Recharts trends, syllabus analytics
│   │   │   └── SettingsPage.tsx         # Threshold slider, break mode, JSON backup/restore
│   │   ├── lib/                         # api client, icons helper, date utils, timeState logic
│   │   └── types/api.ts                 # Type definitions mirroring backend schemas
│   └── public/
└── server/                      # Node.js + Express + TypeScript backend
    ├── src/
    │   ├── engine/
    │   │   ├── engine.ts                # Pure functional calculation engine
    │   │   ├── engine.test.ts           # 45 engine unit tests
    │   │   ├── timeState.ts             # Pure time-state indicator logic
    │   │   ├── timeState.test.ts        # 16 time-state unit and versioning tests
    │   │   ├── syllabusEngine.ts        # Spaced repetition, exam readiness & syllabus progress
    │   │   └── syllabusEngine.test.ts   # 13 syllabus engine tests
    │   ├── db/
    │   │   ├── database.ts              # SQLite singleton with WAL mode
    │   │   ├── migrations.ts            # Schema migrations (v1: habits, v2: syllabus, v3: time)
    │   │   ├── queries.ts               # Database query layer
    │   │   ├── seed.ts                  # Mulberry32 deterministic 90-day seed script
    │   │   └── seed.test.ts             # 13 seed requirement validation tests
    │   ├── routes/                      # Zod-validated REST endpoints
    │   │   ├── dashboard.ts             # Dashboard aggregation
    │   │   ├── today.ts & logs.ts       # Daily tracking and logs
    │   │   ├── routines.ts              # Routines CRUD & reordering
    │   │   ├── activities.ts            # Versioned edits, time windows, active toggle
    │   │   ├── subjects.ts              # Subject management
    │   │   ├── syllabus.ts              # Modules, topics, bulk paste, revision queue, readiness
    │   │   ├── heatmap.ts               # Full year & semester heatmaps
    │   │   ├── streaks.ts               # All-time streak scan
    │   │   ├── analytics.ts             # Academic & syllabus statistics
    │   │   ├── examPeriods.ts           # Exam periods schedule
    │   │   ├── restDays.ts              # Rest days & break mode
    │   │   ├── export.ts                # JSON backup export and import
    │   │   ├── demo.ts                  # Typed demo reset
    │   │   └── starter.ts               # Student starter pack
    │   └── index.ts                     # Express app setup and static single-port hosting
    └── vitest.config.ts
```

---

## 🎤 Demo Script for Presentation / Evaluation

*(Use this step-by-step walkthrough to present HabitFlow in 3–5 minutes).*

### 1. Introduction (30s)
> *"Good morning! This is **HabitFlow**, a personal habit, routine, and syllabus tracker specifically designed for college students. Unlike generic habit apps that require cloud logins or use fake numbers, HabitFlow runs locally on SQLite, requires zero login, and **calculates every number, streak, percentage, and chart dynamically in-memory from stored records**. It guarantees 100% historical accuracy: editing habits today never rewrites your past streak history."*

### 2. Dashboard & Live Time Indicators (45s)
> *"Starting on the **Dashboard**:
> - We see our personalized greeting for **Alex Chen**, a 3rd-semester student.
> - **Four Core Stat Cards:** Today's completion ring, our current **9-day streak**, our record **22-day streak**, and our **30-day consistency rate** (~76%).
> - **Syllabus Widget:** Highlights overall syllabus completion, today's spaced repetition revision queue, and exam readiness.
> - **Today Page Live Indicators:** Stepping into the **Today** page, notice that scheduled activities show a slim 4px vertical progress bar filling live as scheduled time elapses, with badges like 'Starts in 45 min' or 'In progress • 20 min left'. We can test any time of day by simply adding `?mockTime=10:15` to the URL."*

### 3. Subjects & Syllabus Tracker (45s)
> *"In the **Subjects** section:
> - Students track complete course syllabi structured into **Subjects $\to$ Modules $\to$ Topics**.
> - Each topic has confidence ratings from 1 to 5 stars, priority tags, and attached resources like YouTube tutorials or lecture PDFs.
> - Students can paste an entire syllabus at once using the **Bulk Paste** feature.
> - When a topic is completed, HabitFlow automatically schedules **spaced repetition revisions at 1, 3, 7, and 21 days**, placing due topics into a 'Revise today' queue with weakest confidence first."*

### 4. Exam Readiness & Yearly Heatmap (45s)
> *"On the **Exam Readiness** view:
> - HabitFlow calculates whether the student is 'On track' or 'Behind' by comparing the required daily topic pace against their actual 14-day completion velocity.
> - On the **Consistency** page, our **52-week GitHub heatmap** displays rest days in grey, zero days in soft rose, exam periods in amber, and four violet intensity levels.
> - Clicking any square opens the **Day Detail Panel** showing the exact habit log recorded on that date."*

### 5. Settings, Break Mode & Data Portability (30s)
> *"In **Settings**:
> - Students can adjust the **Streak Threshold** slider (40% to 100%), change their weekly study goal, or configure semester dates.
> - **Break Mode:** Allows students to mark a date range as rest days in one click to protect their streak during vacation or illness.
> - **Backup & Portability:** One-click **Export JSON Backup** downloads the full database.
> - Everything is responsive, accessible, and all **95 automated tests** pass cleanly."*

---

## 📖 Complete Documentation
For an in-depth dive into the architecture, mathematical formulas, data models, and API reference, see [DOCUMENTATION.md](file:///c:/Users/Nithin%20N/Documents/GitHub/pbl/DOCUMENTATION.md).

---

## 📜 License
MIT License. Built for students who value consistency, academic momentum, and privacy.
