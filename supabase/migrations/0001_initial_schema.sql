-- ============================================================================
-- PNC – PERSONAL NEXT CHAPTER
-- Complete Production PostgreSQL Schema, Indexes, Triggers, & RLS Policies
-- ============================================================================

create extension if not exists "pgcrypto";

-- Helper function for updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ============================================================================
-- 1. PROFILES
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  avatar_url text,
  age integer check (age is null or (age >= 10 and age <= 120)),
  main_goal text default '',
  fitness_goal text default '',
  wake_up_time text default '06:00',
  working_hours_start text default '09:00',
  working_hours_end text default '17:00',
  habit_preferences text[] not null default '{}',
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  notification_preferences jsonb not null default '{"habit_reminders": true, "daily_checkin": true, "weekly_review": true}'::jsonb,
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create profile row on new auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 2. HABITS & 3. HABIT COMPLETIONS
-- ============================================================================
create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text default '',
  category text not null check (category in ('Fitness', 'Health', 'Learning', 'Productivity', 'Personal development', 'Lifestyle')),
  frequency_type text not null default 'daily' check (frequency_type in ('daily', 'weekly', 'custom')),
  frequency_days integer[] not null default '{0,1,2,3,4,5,6}',
  target_per_week integer not null default 7 check (target_per_week >= 1 and target_per_week <= 7),
  start_date date not null default current_date,
  end_date date,
  reminder_time text,
  is_archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_habits_user_active on public.habits(user_id, is_archived);
create trigger trg_habits_updated_at
  before update on public.habits
  for each row execute function public.set_updated_at();

create table if not exists public.habit_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  completed_date date not null default current_date,
  notes text default '',
  created_at timestamptz not null default timezone('utc', now()),
  unique (habit_id, completed_date)
);

create index if not exists idx_habit_completions_user_date on public.habit_completions(user_id, completed_date desc);
create index if not exists idx_habit_completions_habit on public.habit_completions(habit_id, completed_date desc);

-- ============================================================================
-- 4. JOURNAL ENTRIES
-- ============================================================================
create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_date date not null default current_date,
  entry_type text not null default 'daily_reflection' check (entry_type in ('daily_reflection', 'weekly_reflection', 'free_write')),
  title text not null default '',
  content text not null default '',
  mood text not null default 'Neutral' check (mood in ('Happy', 'Motivated', 'Productive', 'Neutral', 'Sad', 'Stressed')),
  tags text[] not null default '{}',
  accomplished text default '',
  learned text default '',
  improve text default '',
  grateful_for text default '',
  tomorrow_priority text default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_journal_entries_user_date on public.journal_entries(user_id, entry_date desc);
create trigger trg_journal_entries_updated_at
  before update on public.journal_entries
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 5. STICKY NOTES
-- ============================================================================
create table if not exists public.sticky_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  content text not null default '',
  color text not null default 'charcoal' check (color in ('charcoal', 'violet', 'amber', 'emerald', 'sky', 'rose')),
  is_pinned boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_sticky_notes_user_pinned on public.sticky_notes(user_id, is_pinned desc, updated_at desc);
create trigger trg_sticky_notes_updated_at
  before update on public.sticky_notes
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 7. GOALS & 8. GOAL MILESTONES (created before tasks so tasks can link to goals)
-- ============================================================================
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  timeframe text not null check (timeframe in ('weekly', 'monthly', '90_day')),
  parent_goal_id uuid references public.goals(id) on delete set null,
  phase_number integer check (phase_number is null or (phase_number >= 1 and phase_number <= 3)),
  title text not null,
  description text default '',
  target_value numeric not null default 100 check (target_value >= 0),
  current_value numeric not null default 0 check (current_value >= 0),
  unit text not null default '%',
  start_date date not null default current_date,
  deadline date not null,
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  review_notes text default '',
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_goals_user_timeframe on public.goals(user_id, timeframe, status);
create index if not exists idx_goals_parent on public.goals(parent_goal_id);
create trigger trg_goals_updated_at
  before update on public.goals
  for each row execute function public.set_updated_at();

create table if not exists public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  title text not null,
  phase_number integer check (phase_number is null or (phase_number >= 1 and phase_number <= 3)),
  week_number integer check (week_number is null or (week_number >= 1 and week_number <= 13)),
  due_date date,
  completed boolean not null default false,
  completed_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_goal_milestones_goal on public.goal_milestones(goal_id, sort_order);

-- ============================================================================
-- 6. TASKS & DAILY FOCUS
-- ============================================================================
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text default '',
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  category text not null default 'General',
  due_date date,
  completed boolean not null default false,
  completed_at timestamptz,
  goal_id uuid references public.goals(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_tasks_user_due on public.tasks(user_id, completed, due_date);
create trigger trg_tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create table if not exists public.daily_focus_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  focus_date date not null default current_date,
  slot integer not null check (slot >= 1 and slot <= 3),
  title text not null,
  task_id uuid references public.tasks(id) on delete set null,
  completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, focus_date, slot)
);

create index if not exists idx_daily_focus_user_date on public.daily_focus_items(user_id, focus_date);

-- ============================================================================
-- 9-13. GYM & FITNESS TRACKER
-- ============================================================================
create table if not exists public.workout_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text default '',
  muscle_groups text[] not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workout_routines_user on public.workout_routines(user_id);
create trigger trg_workout_routines_updated_at
  before update on public.workout_routines
  for each row execute function public.set_updated_at();

create table if not exists public.routine_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_id uuid not null references public.workout_routines(id) on delete cascade,
  exercise_name text not null,
  muscle_group text not null check (muscle_group in ('Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Legs', 'Abs', 'Cardio')),
  target_sets integer not null default 3 check (target_sets >= 1),
  target_reps integer not null default 10 check (target_reps >= 1),
  target_weight_kg numeric not null default 0 check (target_weight_kg >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_routine_exercises_routine on public.routine_exercises(routine_id, sort_order);

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_id uuid references public.workout_routines(id) on delete set null,
  title text not null default 'Workout Session',
  workout_date date not null default current_date,
  muscle_groups text[] not null default '{}',
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  notes text default '',
  total_volume_kg numeric not null default 0 check (total_volume_kg >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workout_sessions_user_date on public.workout_sessions(user_id, workout_date desc);
create trigger trg_workout_sessions_updated_at
  before update on public.workout_sessions
  for each row execute function public.set_updated_at();

create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_name text not null,
  muscle_group text not null check (muscle_group in ('Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Legs', 'Abs', 'Cardio')),
  sets integer not null default 1 check (sets >= 1),
  reps integer not null default 1 check (reps >= 0),
  weight_kg numeric not null default 0 check (weight_kg >= 0),
  notes text default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workout_exercises_session on public.workout_exercises(session_id, sort_order);
create index if not exists idx_workout_exercises_user_name on public.workout_exercises(user_id, exercise_name);

create table if not exists public.body_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_date date not null default current_date,
  weight_kg numeric check (weight_kg is null or weight_kg > 0),
  height_cm numeric check (height_cm is null or height_cm > 0),
  chest_cm numeric check (chest_cm is null or chest_cm > 0),
  waist_cm numeric check (waist_cm is null or waist_cm > 0),
  arm_cm numeric check (arm_cm is null or arm_cm > 0),
  notes text default '',
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_body_metrics_user_date on public.body_metrics(user_id, recorded_date desc);

-- ============================================================================
-- 14-15. DISCIPLINE SCORE SYSTEM
-- ============================================================================
create table if not exists public.discipline_daily_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  score_date date not null default current_date,
  total_score numeric not null default 0 check (total_score >= 0 and total_score <= 100),
  level text not null default 'Beginner' check (level in ('Beginner', 'Improving', 'Consistent', 'Disciplined', 'Elite')),
  habit_score numeric not null default 0,
  task_score numeric not null default 0,
  gym_score numeric not null default 0,
  goal_score numeric not null default 0,
  journal_score numeric not null default 0,
  breakdown jsonb not null default '{}'::jsonb,
  calculated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, score_date)
);

create index if not exists idx_discipline_daily_user_date on public.discipline_daily_scores(user_id, score_date desc);

create table if not exists public.discipline_score_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  score_date date not null default current_date,
  score numeric not null check (score >= 0 and score <= 100),
  level text not null check (level in ('Beginner', 'Improving', 'Consistent', 'Disciplined', 'Elite')),
  trigger_source text not null default 'recalculation',
  breakdown jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_discipline_history_user_date on public.discipline_score_history(user_id, score_date desc, created_at desc);

-- ============================================================================
-- 16-19. 90-DAY TRANSFORMATION CHALLENGE
-- ============================================================================
create table if not exists public.transformation_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text default '',
  start_date date not null default current_date,
  end_date date not null,
  categories text[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'completed', 'abandoned')),
  starting_discipline_score numeric,
  final_discipline_score numeric,
  final_reflection text default '',
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_challenges_user_status on public.transformation_challenges(user_id, status);
create trigger trg_challenges_updated_at
  before update on public.transformation_challenges
  for each row execute function public.set_updated_at();

create table if not exists public.challenge_objectives (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge_id uuid not null references public.transformation_challenges(id) on delete cascade,
  phase integer not null default 1 check (phase >= 1 and phase <= 3),
  title text not null,
  target_metric text default '',
  current_progress numeric not null default 0,
  target_value numeric not null default 100,
  completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_challenge_objectives_challenge on public.challenge_objectives(challenge_id, phase);

create table if not exists public.challenge_daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge_id uuid not null references public.transformation_challenges(id) on delete cascade,
  checkin_date date not null default current_date,
  day_number integer not null check (day_number >= 1 and day_number <= 90),
  completed_habits boolean not null default false,
  finished_mit boolean not null default false,
  exercised_or_recovered boolean not null default false,
  learned_something boolean not null default false,
  day_rating integer not null default 3 check (day_rating >= 1 and day_rating <= 5),
  mood text not null default 'Neutral',
  notes text default '',
  created_at timestamptz not null default timezone('utc', now()),
  unique (challenge_id, checkin_date)
);

create index if not exists idx_challenge_checkins_challenge on public.challenge_daily_checkins(challenge_id, checkin_date desc);

create table if not exists public.challenge_weekly_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge_id uuid not null references public.transformation_challenges(id) on delete cascade,
  week_number integer not null check (week_number >= 1 and week_number <= 13),
  title text not null,
  target_description text default '',
  review_notes text default '',
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_challenge_weekly_milestones_challenge on public.challenge_weekly_milestones(challenge_id, week_number);

-- ============================================================================
-- 20. NO ZERO DAYS
-- ============================================================================
create table if not exists public.no_zero_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action_date date not null default current_date,
  meaningful_action text not null,
  category text not null default 'Personal development',
  completed boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, action_date)
);

create index if not exists idx_no_zero_days_user_date on public.no_zero_days(user_id, action_date desc);

-- ============================================================================
-- 21. ACHIEVEMENTS & 22. USER ACHIEVEMENTS
-- ============================================================================
create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null,
  category text not null,
  icon text not null default 'Award',
  criteria_type text not null,
  criteria_value integer not null default 1,
  sort_order integer not null default 0
);

create table if not exists public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  unlocked_at timestamptz not null default timezone('utc', now()),
  metadata jsonb not null default '{}'::jsonb,
  unique (user_id, achievement_id)
);

create index if not exists idx_user_achievements_user on public.user_achievements(user_id, unlocked_at desc);

-- Seed canonical achievements
insert into public.achievements (slug, title, description, category, icon, criteria_type, criteria_value, sort_order)
values
  ('first_habit_completed', 'First Habit Completed', 'Complete your very first scheduled habit check-in.', 'Habits', 'CheckCircle2', 'habit_completions_count', 1, 1),
  ('streak_7_days', '7-Day Streak', 'Maintain a 7-day habit or discipline streak.', 'Consistency', 'Flame', 'max_streak_days', 7, 2),
  ('streak_30_days', '30-Day Streak', 'Maintain a 30-day habit or discipline streak.', 'Consistency', 'Zap', 'max_streak_days', 30, 3),
  ('first_journal_entry', 'First Journal Entry', 'Write and save your first personal journal entry.', 'Mindset', 'BookOpen', 'journal_entries_count', 1, 4),
  ('workouts_10', '10 Workouts Completed', 'Log 10 dedicated gym or training sessions.', 'Fitness', 'Dumbbell', 'workouts_count', 10, 5),
  ('first_weekly_goal', 'First Weekly Goal Achieved', 'Complete your first weekly objective.', 'Goals', 'Target', 'weekly_goals_completed', 1, 6),
  ('first_monthly_goal', 'First Monthly Goal Achieved', 'Complete your first monthly objective.', 'Goals', 'Flag', 'monthly_goals_completed', 1, 7),
  ('challenge_90_completed', '90-Day Challenge Completed', 'Finish a full 90-Day Transformation Challenge.', 'Transformation', 'Trophy', 'challenges_completed', 1, 8),
  ('no_zero_days_30', '30 No Zero Days', 'Record 30 cumulative or consecutive No Zero Days.', 'Consistency', 'ShieldCheck', 'no_zero_days_count', 30, 9),
  ('tasks_25_completed', '25 Tasks Shipped', 'Complete 25 tasks in your personal workspace.', 'Productivity', 'ListChecks', 'tasks_completed', 25, 10),
  ('discipline_disciplined', 'Disciplined Tier', 'Achieve a Discipline Score of 70 or higher.', 'Discipline', 'Award', 'max_discipline_score', 70, 11),
  ('discipline_elite', 'Elite Tier', 'Achieve an Elite Discipline Score of 90 or higher.', 'Discipline', 'Crown', 'max_discipline_score', 90, 12)
on conflict (slug) do update set
  title = excluded.title,
  description = excluded.description,
  category = excluded.category,
  icon = excluded.icon,
  criteria_type = excluded.criteria_type,
  criteria_value = excluded.criteria_value,
  sort_order = excluded.sort_order;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Every user-owned table restricts all operations strictly to auth.uid() = user_id
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.habits enable row level security;
alter table public.habit_completions enable row level security;
alter table public.journal_entries enable row level security;
alter table public.sticky_notes enable row level security;
alter table public.tasks enable row level security;
alter table public.daily_focus_items enable row level security;
alter table public.goals enable row level security;
alter table public.goal_milestones enable row level security;
alter table public.workout_routines enable row level security;
alter table public.routine_exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.body_metrics enable row level security;
alter table public.discipline_daily_scores enable row level security;
alter table public.discipline_score_history enable row level security;
alter table public.transformation_challenges enable row level security;
alter table public.challenge_objectives enable row level security;
alter table public.challenge_daily_checkins enable row level security;
alter table public.challenge_weekly_milestones enable row level security;
alter table public.no_zero_days enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;

-- Profiles (id = auth.uid())
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);
create policy "Users can insert own profile" on public.profiles
  for insert with check (auth.uid() = id);
create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "Users can delete own profile" on public.profiles
  for delete using (auth.uid() = id);

-- Generic strict user_id ownership policies
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'habits',
    'habit_completions',
    'journal_entries',
    'sticky_notes',
    'tasks',
    'daily_focus_items',
    'goals',
    'goal_milestones',
    'workout_routines',
    'routine_exercises',
    'workout_sessions',
    'workout_exercises',
    'body_metrics',
    'discipline_daily_scores',
    'discipline_score_history',
    'transformation_challenges',
    'challenge_objectives',
    'challenge_daily_checkins',
    'challenge_weekly_milestones',
    'no_zero_days',
    'user_achievements'
  ]
  loop
    execute format('create policy "Select own %I" on public.%I for select using (auth.uid() = user_id);', tbl, tbl);
    execute format('create policy "Insert own %I" on public.%I for insert with check (auth.uid() = user_id);', tbl, tbl);
    execute format('create policy "Update own %I" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id);', tbl, tbl);
    execute format('create policy "Delete own %I" on public.%I for delete using (auth.uid() = user_id);', tbl, tbl);
  end loop;
end $$;

-- Achievements catalog: readable by authenticated users (read-only)
create policy "Authenticated users can read achievements" on public.achievements
  for select to authenticated using (true);

-- ============================================================================
-- STORAGE BUCKET FOR PROFILE AVATARS (optional, private-by-folder)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy "Avatar images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'avatars');

create policy "Users can upload their own avatar"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users can update their own avatar"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users can delete their own avatar"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
