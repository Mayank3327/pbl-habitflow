# HabitFlow — Student Habit & Routine Tracker

> A polished, premium habit and academic routine tracker engineered for college students. Runs locally for a single student with zero login friction. Every metric, streak, percentage, and chart on screen is calculated dynamically in memory from stored SQLite data — nothing is hardcoded.

---

## 🌟 Key Highlights

- **Single Source of Truth Calculation Engine:** Dashboard, GitHub-style heatmaps, streaks, and analytics all call the unified `buildDaySummaries()` engine, ensuring metrics never disagree.
- **Historical Accuracy & Versioned Snapshots:** Editing or archiving routines, activities, or subjects applies strictly from today forward. Past logs, historical streaks, and yearly heatmaps remain 100% immutable.
- **Student-Tailored Features:**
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
| **Testing** | Vitest (61 unit tests covering engine, streaks, seed, versioning, logs, rest days, export/import) |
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

---

## 🚀 Quick Start Guide

### Prerequisites
- **Node.js** v18 or higher (tested on Node v20 & v24)
- **npm** v9 or higher

### 1. Installation
Clone the repository and install dependencies:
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
Run the comprehensive Vitest test suite (61 tests):
```bash
npm test
```
Or directly inside `server`:
```bash
cd server
npx vitest run --reporter=verbose
```

### 5. Seeding the Demo Data
The repository includes a deterministic 90-day college student dataset covering 5 routines, 5 academic subjects (DSA, Maths, Physics, Database Systems, English), midterms, and festival breaks.
```bash
cd server
npx tsx src/db/seed.ts
```
*(You can also reset demo data anytime from the **Settings** page by typing `RESET`).*

---

## 📁 Project Architecture

```
pbl/
├── package.json                 # Root script coordinator
├── client/                      # React 18 + Vite + TypeScript frontend
│   ├── vite.config.ts           # Proxies /api -> :3001, builds to server/public
│   ├── tailwind.config.js       # Design tokens, violet brand palette, custom radii
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/AppLayout.tsx     # Desktop sidebar + mobile tab navigation
│   │   │   ├── heatmap/Heatmap.tsx      # 52-week GitHub-style matrix + hover tooltips
│   │   │   ├── today/                   # DurationModal, SkipModal, RestDayModal
│   │   │   ├── routines/                # RoutineModal, ActivityDrawer, SubjectModal
│   │   │   ├── settings/                # ExamPeriodModal, BreakModeModal, ResetModal
│   │   │   └── ui/                      # Modal, Drawer, Toast, EmptyState, Skeleton
│   │   ├── pages/
│   │   │   ├── DashboardPage.tsx        # Greeting, 4 stats, checklist, study progress
│   │   │   ├── TodayPage.tsx            # Date strip, grouped habits, complete/skip/miss
│   │   │   ├── RoutinesPage.tsx         # Versioned management, weekday pills, subjects
│   │   │   ├── ConsistencyPage.tsx      # Yearly heatmap, day detail panel, past streaks
│   │   │   ├── AnalyticsPage.tsx        # Range switcher, Recharts trends, exam comparison
│   │   │   └── SettingsPage.tsx         # Threshold slider, break mode, JSON backup/restore
│   │   ├── lib/                         # api client, icons helper, date utils
│   │   └── types/api.ts                 # Type definitions mirroring backend schemas
└── server/                      # Node.js + Express + TypeScript backend
    ├── src/
    │   ├── engine/
    │   │   ├── engine.ts                # Pure functional calculation engine
    │   │   └── engine.test.ts           # 45 engine unit tests
    │   ├── db/
    │   │   ├── database.ts              # SQLite singleton with WAL mode
    │   │   ├── migrations.ts            # Schema migrations (8 tables)
    │   │   ├── queries.ts               # Database query layer
    │   │   ├── seed.ts                  # Mulberry32 deterministic 90-day seed script
    │   │   └── seed.test.ts             # 8 seed requirement validation tests
    │   ├── routes/                      # Zod-validated REST endpoints
    │   │   ├── dashboard.ts             # Dashboard aggregation
    │   │   ├── today.ts & logs.ts       # Daily tracking and logs
    │   │   ├── routines.ts              # Routines CRUD & reordering
    │   │   ├── activities.ts            # Versioned edits & active toggle
    │   │   ├── subjects.ts              # Subject tags management
    │   │   ├── heatmap.ts               # Full year & semester heatmaps
    │   │   ├── streaks.ts               # All-time streak scan
    │   │   ├── analytics.ts             # Detailed academic statistics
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
> *"Good morning/afternoon! This is **HabitFlow**, a personal habit and routine tracker specifically designed for college students. Unlike generic habit apps, HabitFlow requires no login or cloud setup. More importantly, **every number, percentage, and chart is calculated directly from stored SQLite data** using a dedicated calculation engine. It guarantees 100% historical accuracy: past records never change when habits are edited."*

### 2. Dashboard Tour (45s)
> *"Starting on the **Dashboard**:
> - At the top, we see our personalized greeting for **Alex Chen**, a 3rd-semester college student.
> - **Four Core Stat Cards:** Today's completion ring, our current **9-day streak**, our personal record **22-day streak**, and our **30-day consistency rate** (~76%).
> - **Weekly Study Target:** Shows actual study hours this week (12.0h) progressing toward our 15-hour weekly goal.
> - **Next Exam Countdown:** Highlights our upcoming End-Semester Finals starting in 18 days.
> - **Checklist & 7-Day Performance:** Let's click the checkmark on 'Wake up by 7:00 AM' — notice the immediate toast notification and real-time ring update."*

### 3. Today's Daily Tracking (45s)
> *"Moving to the **Today** page:
> - Notice the clean **Date Navigation Strip**. We can navigate forward or backward to inspect any date.
> - Activities are neatly grouped by routine: *Morning Routine*, *Classes & Self-study*, *Assignments & Revision*, *Fitness & Health*, and *Night Routine*.
> - Each habit shows its subject tag and target type. For example, when completing **DSA Theory & Algorithms**, a duration modal prompts the student to confirm actual minutes studied (e.g. 90 minutes).
> - If an activity is skipped (e.g. traveling or sick), we can select **Skip** with an excused reason. It is excluded from the completion formula and won't hurt our streak.
> - If we step to a future date, HabitFlow displays a clear **read-only banner** ensuring students cannot log habits in advance."*

### 4. Routines & Historical Accuracy (45s)
> *"In the **Routines** section:
> - Here students can create, reorder, or archive routines, each with custom icons and color badges.
> - Notice the banner: **'Changes apply from today. Past records are not changed.'**
> - When we edit an activity's scheduled weekdays or target, HabitFlow closes the old version with `valid_to = today` and opens a new version. Past streak history and completed logs remain completely untouched.
> - Archiving is a soft delete: historical logs remain preserved in all past analytics."*

### 5. Consistency & Yearly Heatmap (45s)
> *"On the **Consistency** page:
> - Here is our **GitHub-style 52-week heatmap**.
> - Notice the distinct visual rules:
>   - **Neutral grey** cells indicate declared rest days (such as our 4-day festival break).
>   - **Soft rose** cells clearly flag zero days where habits were scheduled but none were finished.
>   - **Four violet shades** show completion intensities (<40%, 40–69%, 70–89%, 90%+).
>   - **Amber markers** show exam periods.
> - Hovering over any cell reveals a rich tooltip with exact counts.
> - Clicking any square opens the **Day Detail Panel** below, showing the exact habits logged on that date with an 'Open in Today View' jump button.
> - We can toggle between **Full Year** and **This Semester**."*

### 6. Academic Analytics (45s)
> *"On the **Analytics** page:
> - Students can filter by **7 Days, 30 Days, 90 Days, This Semester, or Custom Range**.
> - The **Daily Completion Trend** plots daily percentages alongside a smoothed 7-day moving average.
> - **Day-of-Week Performance** and **Routine Performance** highlight which days or routines are strongest.
> - **Study Hours by Subject** shows hours allocated across DSA, Maths, Physics, Database Systems, and English.
> - **Exam Period vs. Normal Weeks Comparison:** Compares study volume and habit completion during exam crunches versus regular weeks.
> - **Rankings:** Displays top 5 most consistent and bottom 5 habits needing attention."*

### 7. Settings, Break Mode & Data Portability (30s)
> *"Finally, in **Settings**:
> - Students can adjust the **Streak Threshold** slider (40% to 100%), change their weekly study goal, or configure semester dates.
> - **Break Mode:** Allows students to mark a date range as rest days in one click to protect their streak during vacation or illness.
> - **Backup & Portability:** One-click **Export JSON Backup** downloads the full database.
> - **Demo Reset:** Includes a typed confirmation modal where typing `RESET` restores the full 90-day college dataset.
> - The app is fully responsive, looks like a premium product, and all 61 automated tests pass cleanly."*

---

## 📜 License
MIT License. Built for students who value consistency and academic momentum.
