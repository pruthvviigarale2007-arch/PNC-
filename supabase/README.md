# Supabase Setup for PNC – Personal Next Chapter

1. Create a new project at https://supabase.com/dashboard.
2. Open the **SQL Editor** in your Supabase project.
3. Copy and run the entire contents of `supabase/migrations/0001_initial_schema.sql`.
   - This creates all 22+ tables (`profiles`, `habits`, `habit_completions`, `journal_entries`, `sticky_notes`, `tasks`, `daily_focus_items`, `goals`, `goal_milestones`, `workout_routines`, `routine_exercises`, `workout_sessions`, `workout_exercises`, `body_metrics`, `discipline_daily_scores`, `discipline_score_history`, `transformation_challenges`, `challenge_objectives`, `challenge_daily_checkins`, `challenge_weekly_milestones`, `no_zero_days`, `achievements`, `user_achievements`).
   - Enables Row Level Security (`RLS`) on every table so users can only read/write their own data.
   - Seeds the canonical `achievements` catalog.
   - Configures the `avatars` Storage bucket with per-user folder RLS policies.
4. In Supabase **Authentication -> URL Configuration**, add your local dev URL (`http://localhost:5173`) and production URL to **Redirect URLs** so password reset and email verification links redirect cleanly.
5. Copy `.env.example` to `.env` in the project root and set:
   ```
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```
6. Never put `SUPABASE_SERVICE_ROLE_KEY` in frontend code or `.env` variables prefixed with `VITE_`.
