# ⚡ HabitFlow — Student Habit & Routine Tracker

**HabitFlow** is a habit and routine tracking web application designed specifically for college students. It is engineered as a single-user local application (no registration, passwords, or cloud auth required) with a clean, premium light-theme interface.

Every metric, percentage, streak, and heatmap cell on screen is **dynamically calculated in real time from SQLite data** using a single pure calculation engine — zero hardcoded numbers.

---

## 🛠️ Tech Stack

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, React Router v6, TanStack Query v5, Recharts, Framer Motion, date-fns, lucide-react
- **Backend:** Node.js, Express, TypeScript, `better-sqlite3` (SQLite file database with WAL mode), Zod
- **Testing:** Vitest (61 unit & integration tests)
- **Local Date Model:** All calendar dates are stored and manipulated as local `YYYY-MM-DD` text strings, eliminating UTC timezone shifting.

---

## 🚀 Quick Start

### 1. Prerequisites
- **Node.js** v18+ (tested on Node v20 & v24)
- **npm** v9+

### 2. Install Dependencies
```bash
# In the root directory:
npm install
cd server && npm install
cd ../client && npm install
cd ..
```

### 3. Development Mode
Run both frontend and backend concurrently with hot reloading:
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3001` (proxied via Vite)

### 4. Single-Port Production Build
Compile the client into `server/public/` and run the entire full-stack app on a single port:
```bash
npm run build
npm start
```
- Open: `http://localhost:3001`

### 5. Running Tests
Run the Vitest test suite covering the calculation engine, versioned edits, logging, and seed datasets:
```bash
npm test
# Or from server directory:
cd server && npx vitest run
```
*Current test suite: **61/61 passing**.*

---

## 🧠 Core Features & Architecture

### 1. Unified Calculation Engine (`server/src/engine/engine.ts`)
All dashboards, streaks, heatmaps, and analytics derive from a single pure function:
```ts
buildDaySummaries(from, to, input): DaySummary[]
```
- **Statuses:** `Completed`, `Skipped` (excused, deliberate), `Missed`, and `Pending` (no record on today).
- **Auto-Missed Rule:** Unrecorded scheduled habits on past dates count as `Missed` at read time without needing a cron job or background scheduler.
- **Daily Completion Formula:**
  $$\text{Completion \%} = \frac{\text{Completed}}{\text{Completed} + \text{Missed}}$$
  *Skipped items are excused and excluded from the denominator. On today, pending items count toward the denominator as progress-so-far.*
- **Rest Day vs Zero Day (Strictly Differentiated):**
  - **Rest Day:** Declared break/vacation, OR zero scheduled habits, OR every scheduled habit skipped. Visualized as **Neutral Grey (`#E5E7EB`)**. Skips streak checks without breaking momentum.
  - **Zero Day:** Habits were scheduled, but 0 were completed. Visualized as **Soft Rose (`#FFE4E6`)**.
- **Good Day:** A day with completion rate at or above the streak threshold (default: 60%).
- **Streaks:** Good days extend the streak, rest days skip safely, and active days below threshold break it. Today in-progress never breaks a streak early.

### 2. Historical Accuracy & Dated Versions
Edits to habit names, targets, weekdays, subjects, or routines never alter past records:
- **`activity_versions`:** Stores dated records with `valid_from` and `valid_to`. Editing closes the existing version (`valid_to = today`) and creates a new one (`valid_from = today`).
- **`logs`:** Stores permanent immutable snapshots of `activity_name`, `routine_name`, `subject_name`, and actual minutes studied.
- **Soft Deletion:** Archiving sets `archived_at = today`. All past streak records, heatmaps, and consistency metrics remain intact.

### 3. Student Extras & Features
- **Routines:** Grouped workflows (Morning, Classes & Self-study, Assignments & Revision, Fitness & Health, Night Routine).
- **Subject Tags:** Color-coded academic tags (DSA, Maths, Physics, Database Systems, English).
- **Study Duration Confirmation:** Completing a study habit prompts the student to confirm or adjust actual minutes studied with quick +15/30/45/60/90m buttons.
- **Exam Periods:** Schedule midterms or finals to display badges, countdowns, and workload comparisons.
- **Break Mode:** Protect streaks across multi-day vacations or illness in one action.
- **JSON Backup Export & Import:** Full database portability.
- **Student Starter Pack:** Pre-populates starter routines if the database is fresh.

---

## 📊 Pre-Seeded Realistic Demo Dataset

A deterministic 90-day demo dataset (seeded with Mulberry32 PRNG) is included covering a 3rd-semester college student (**Alex Chen**):
- **5 active routines + 1 archived routine** with 25 days of preserved history.
- **32 activities** across 5 subjects.
- **Realistic Timeline Arc:**
  - Slow first 2 weeks with varied completion and rest days
  - Steady build-up leading to an **all-time longest streak of 22 days**
  - Mid-semester exam crunch with heavy study hours (>21h/week) and lower fitness
  - 4-day campus festival break declared as rest days
  - Assignment deadline crunch and recovery week
  - End-semester preparation stretch maintaining a **current streak of 9 days**
- **Heatmap Diversity:** Demonstrates Rest (0), Zero Day (1), and all four violet levels (2, 3, 4, 5).

To re-seed the demo database at any time:
```bash
cd server && npx tsx src/db/seed.ts
# Or in the app: Go to Settings -> Reset Demo Data -> type RESET -> Confirm
```

---

## 🎙️ 3-Minute Demo & Presentation Script

Use this walkthrough when presenting HabitFlow to evaluators or professors:

### 1. Introduction (30 seconds)
> *"Hello! This is **HabitFlow**, a routine and habit tracking web app engineered for college students. Unlike generic habit apps, HabitFlow accounts for the reality of college life: exam crunches, rest days, and study duration tracking. It runs locally for a single student — no sign-up or login required — with every statistic calculated dynamically from SQLite."*

### 2. Dashboard & Daily Tracking (60 seconds)
> 1. Open `http://localhost:5173/dashboard`.
> 2. Point out the **4 Stat Cards**: Today's completion ring, **Current Streak of 9 days**, **Record Streak of 22 days**, and **30-Day Consistency**.
> 3. Show the **Weekly Study Goal** progress bar (e.g. 12.0h / 15h goal) and the **Exam Countdown** for End-Semester Finals.
> 4. Click on an uncompleted study habit (e.g., *"DSA Theory & Algorithms"*):
>    - Show the **Study Time Confirmation Modal**.
>    - Adjust minutes to 90m and click *Mark Completed*.
>    - Watch the progress ring animate and the toast notification trigger.

### 3. Today View & Historical Accuracy (45 seconds)
> 1. Click **Today** in the sidebar (`/today`).
> 2. Use the date arrows (`<` and `>`) to step backward into past days:
>    - Notice that past days are editable, while clicking to tomorrow displays the **Future Date (Read-Only)** banner.
> 3. Navigate to **Routines** (`/routines`):
>    - Select a habit and click **Edit**.
>    - Point out the banner: *"Changes apply from today. Past records are not changed."*
>    - Explain the **dated versions table** (`activity_versions`) and how history remains immutable even when habits or routines are renamed, rescheduled, or archived.

### 4. GitHub-Style Heatmap & Analytics (45 seconds)
> 1. Navigate to **Consistency** (`/consistency`):
>    - Showcase the **52-week calendar heatmap**.
>    - Point out the visual difference between **neutral grey Rest Days** (like the 4-day festival break) and **soft rose Zero Days**.
>    - Hover over cells to show tooltips, and click any square to open the **Day Detail Panel**.
> 2. Navigate to **Analytics** (`/analytics`):
>    - Switch between **30 Days**, **90 Days**, and **Semester**.
>    - Show the **Exam Period vs Normal Weeks** comparison card demonstrating study hours spiking during exams.
>    - Show the **Study Hours by Subject** chart (DSA, Maths, Physics, Database Systems, English).
> 3. End on **Settings** (`/settings`):
>    - Demonstrate the **Streak Threshold Slider** (40%–100%), **Break Mode**, and **JSON Backup Export**.

---

## 🧪 Automated Testing

Run the test suite with:
```bash
npm test
```

Test coverage includes:
- `engine.test.ts` (45 tests): verifies auto-missed rules, percentage denominators, all 6 heatmap levels, threshold boundaries, and streak calculations.
- `seed.test.ts` (8 tests): validates PRNG determinism, streak bounds (6–12 current, 15–25 longest), consistency (60–75%), and historical demo presence.
- `routines_activities.test.ts` (2 tests): proves versioned edits and soft-deletes preserve past records.
- `logs_restdays.test.ts` (4 tests): verifies daily log upserts, resets, and break mode date ranges.
- `analytics_settings.test.ts` (2 tests): verifies exam period soft-deletes and JSON export/import data restoration.

---

## 📄 License
MIT License. Built for student productivity.
