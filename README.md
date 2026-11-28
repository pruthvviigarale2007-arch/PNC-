# PNC – Personal Next Chapter

> **"Build Yourself. Track Your Progress. Become Better."**

A production-ready full-stack self-improvement and personal execution platform built with React, TypeScript, Vite, Tailwind CSS, shadcn/ui primitives, Recharts, and Supabase (Authentication, PostgreSQL, Row Level Security, and Storage).

## Modules Included

1. **Authentication & Onboarding** — Email/password signup, login, password reset, protected routes, avatar upload, theme preference (`dark` default / `light`), and personalized routine onboarding.
2. **Main Dashboard & Today's Focus** — Personalized greeting, daily quote, Discipline Score progress ring, Top 3 Daily Priorities (`daily_focus_items`), today's habits & tasks, weekly/monthly goals, 90-day challenge status, gym activity, recent journal entries, and upcoming deadlines.
3. **Habit Tracker** — Custom schedules (daily, weekly target, custom days), 6 categories, start/end dates, browser reminders, daily/weekly grid/monthly heatmap views, and streak analytics.
4. **Journal** — Private daily reflections (5 structured prompts), weekly reflections, free writing, mood tracking, tags, search/date filters, mood distribution chart, and monthly journal calendar.
5. **My Tasks** — Full CRUD tasks with priority levels, deadlines, categories, goal linkage, Today/Upcoming/Overdue/Completed views, and completion metrics.
6. **Sticky Notes** — Color-coded notes with pinning, search, and automatic timestamps.
7. **Weekly, Monthly & 90-Day Goals** — Measurable targets, milestones, parent-goal hierarchy (Weekly → Monthly → 90-Day), monthly progress charts, weekly actions breakdown, and visual 3-phase 90-day timelines.
8. **90-Day Transformation Challenge** — 3 phases (Foundation, Discipline, Transformation), daily 5-question check-in, 13 weekly review periods (12×7d + 1×6d), objectives, and exportable Transformation Report.
9. **Gym & Fitness Tracker** — Workout sessions across 8 muscle groups, sets/reps/weight (kg), total training volume, PR detection, exercise weight progression charts, body measurements tracker, and reusable custom workout routines.
10. **Discipline Score System** — Transparent weighted score (`35% Habits + 20% Tasks + 20% Gym + 15% Goals + 10% Journal`) normalized over active planned weights so rest days are never penalized, with full audit history.
11. **No Zero Days** — Meaningful daily action log, consecutive streak tracking, monthly consistency calendar, and completion rate.
12. **Achievements & Rewards** — 12 milestone achievements unlocked strictly from verified database activity.
13. **Analytics & Settings** — Cross-pillar performance charts, weekly/monthly personal growth reports, profile/avatar editing, password management, and full JSON data export.

## Setup & Deployment

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure Supabase**:
   - Create a project in Supabase.
   - Run [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql) in the Supabase SQL Editor.
   - Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. **Run development server**:
   ```bash
   npm run dev
   ```
4. **Run tests & production build**:
   ```bash
   npm test
   npm run build
   ```
