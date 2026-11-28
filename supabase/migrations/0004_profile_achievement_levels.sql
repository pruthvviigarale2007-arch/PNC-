-- ============================================================================
-- PNC PROFILE LEVEL SYSTEM – ACHIEVEMENT LEVELS & HISTORY
-- ============================================================================

create table if not exists public.user_achievement_levels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade unique,
  current_level text not null default 'BEGINNER' check (current_level in ('BEGINNER', 'WARRIOR', 'ELITE', 'LEGEND')),
  highest_level text not null default 'BEGINNER' check (highest_level in ('BEGINNER', 'WARRIOR', 'ELITE', 'LEGEND')),
  celebrated_level text not null default 'BEGINNER' check (celebrated_level in ('BEGINNER', 'WARRIOR', 'ELITE', 'LEGEND')),
  current_score numeric(5,1) not null default 0 check (current_score >= 0 and current_score <= 100),
  previous_level text check (previous_level is null or previous_level in ('BEGINNER', 'WARRIOR', 'ELITE', 'LEGEND')),
  achieved_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_user_achievement_levels_user on public.user_achievement_levels(user_id);
create trigger trg_user_achievement_levels_updated_at
  before update on public.user_achievement_levels
  for each row execute function public.set_updated_at();

create table if not exists public.user_level_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  previous_level text not null check (previous_level in ('BEGINNER', 'WARRIOR', 'ELITE', 'LEGEND')),
  new_level text not null check (new_level in ('BEGINNER', 'WARRIOR', 'ELITE', 'LEGEND')),
  score_at_change numeric(5,1) not null check (score_at_change >= 0 and score_at_change <= 100),
  achieved_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_user_level_history_user on public.user_level_history(user_id, achieved_at desc);

alter table public.user_achievement_levels enable row level security;
alter table public.user_level_history enable row level security;

create policy "Select own user_achievement_levels" on public.user_achievement_levels
  for select using (auth.uid() = user_id);
create policy "Insert own user_achievement_levels" on public.user_achievement_levels
  for insert with check (auth.uid() = user_id);
create policy "Update own user_achievement_levels" on public.user_achievement_levels
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Delete own user_achievement_levels" on public.user_achievement_levels
  for delete using (auth.uid() = user_id);

create policy "Select own user_level_history" on public.user_level_history
  for select using (auth.uid() = user_id);
create policy "Insert own user_level_history" on public.user_level_history
  for insert with check (auth.uid() = user_id);
create policy "Delete own user_level_history" on public.user_level_history
  for delete using (auth.uid() = user_id);
