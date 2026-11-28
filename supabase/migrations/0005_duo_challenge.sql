-- ============================================================================
-- PNC DUO CHALLENGE – COMPETE TOGETHER. GROW TOGETHER.
-- ============================================================================

alter table public.profiles
  add column if not exists pnc_username text;

create unique index if not exists idx_profiles_pnc_username_lower
  on public.profiles (lower(pnc_username))
  where pnc_username is not null;

-- Privacy-safe public directory for username search & invite-code connection
create table if not exists public.duo_public_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pnc_username text not null,
  display_name text not null default '',
  avatar_url text,
  achievement_level text not null default 'BEGINNER' check (achievement_level in ('BEGINNER', 'WARRIOR', 'ELITE', 'LEGEND')),
  invite_code text not null unique,
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_duo_public_profiles_username_lower
  on public.duo_public_profiles (lower(pnc_username));
create index if not exists idx_duo_public_profiles_invite_code
  on public.duo_public_profiles (invite_code);

create trigger trg_duo_public_profiles_updated_at
  before update on public.duo_public_profiles
  for each row execute function public.set_updated_at();

-- Friend Connections
create table if not exists public.duo_friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'cancelled')),
  invite_code_used text,
  accepted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check (requester_id <> recipient_id)
);

create index if not exists idx_duo_friendships_users
  on public.duo_friendships (requester_id, recipient_id, status);

create trigger trg_duo_friendships_updated_at
  before update on public.duo_friendships
  for each row execute function public.set_updated_at();

-- Privacy & Sharing Permissions
create table if not exists public.duo_privacy_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  share_discipline_score boolean not null default true,
  share_habits boolean not null default true,
  share_workouts boolean not null default true,
  share_goals boolean not null default true,
  share_checkins boolean not null default true,
  share_streak boolean not null default true,
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_duo_privacy_settings_updated_at
  before update on public.duo_privacy_settings
  for each row execute function public.set_updated_at();

-- Notification Preferences
create table if not exists public.duo_notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  friend_requests boolean not null default true,
  challenge_invitations boolean not null default true,
  challenge_acceptance boolean not null default true,
  daily_checkin_reminders boolean not null default true,
  friend_target_completed boolean not null default true,
  new_achievements boolean not null default true,
  challenge_completion boolean not null default true,
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_duo_notification_preferences_updated_at
  before update on public.duo_notification_preferences
  for each row execute function public.set_updated_at();

-- Shared Duo Challenges
create table if not exists public.duo_challenges (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  partner_id uuid not null references auth.users(id) on delete cascade,
  template_key text not null,
  title text not null,
  description text not null default '',
  category text not null,
  start_date date not null,
  end_date date not null,
  duration_days integer not null check (duration_days > 0),
  daily_targets jsonb not null default '[]'::jsonb,
  weekly_targets jsonb not null default '[]'::jsonb,
  completion_criteria text not null default 'competitive' check (completion_criteria in ('competitive', 'collaborative')),
  status text not null default 'pending_acceptance' check (status in ('pending_acceptance', 'active', 'declined', 'completed', 'cancelled')),
  creator_accepted boolean not null default true,
  partner_accepted boolean not null default false,
  accepted_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check (creator_id <> partner_id),
  check (end_date >= start_date)
);

create index if not exists idx_duo_challenges_participants
  on public.duo_challenges (creator_id, partner_id, status);

create trigger trg_duo_challenges_updated_at
  before update on public.duo_challenges
  for each row execute function public.set_updated_at();

-- Daily Challenge Check-ins (Unique per challenge, user, date)
create table if not exists public.duo_daily_checkins (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.duo_challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  checkin_date date not null,
  status text not null check (status in ('completed', 'partially_completed', 'missed', 'not_submitted')),
  targets_completed jsonb not null default '[]'::jsonb,
  workout_completed boolean not null default false,
  learning_progress text not null default '',
  reflection text not null default '',
  motivational_message text not null default '',
  habits_completed_count integer not null default 0,
  tasks_completed_count integer not null default 0,
  discipline_score integer not null default 0,
  streak_days integer not null default 0,
  edited_count integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (challenge_id, user_id, checkin_date)
);

create index if not exists idx_duo_daily_checkins_lookup
  on public.duo_daily_checkins (challenge_id, checkin_date, user_id);

create trigger trg_duo_daily_checkins_updated_at
  before update on public.duo_daily_checkins
  for each row execute function public.set_updated_at();

-- Audit History for Check-in Corrections
create table if not exists public.duo_checkin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  checkin_id uuid not null references public.duo_daily_checkins(id) on delete cascade,
  challenge_id uuid not null references public.duo_challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  previous_status text,
  new_status text not null,
  previous_reflection text,
  new_reflection text,
  edit_reason text not null default 'Correction within edit window',
  edited_at timestamptz not null default timezone('utc', now())
);

-- Privacy-Safe Daily Activity Snapshots (never exposes raw journal notes or finance data)
create table if not exists public.duo_daily_activity_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  snapshot_date date not null,
  habits_completed integer not null default 0,
  habits_scheduled integer not null default 0,
  tasks_completed integer not null default 0,
  workouts_completed integer not null default 0,
  journal_logged boolean not null default false,
  weekly_goals_completed integer not null default 0,
  weekly_goals_total integer not null default 0,
  monthly_goals_completed integer not null default 0,
  monthly_goals_total integer not null default 0,
  challenge_90d_pct integer not null default 0,
  discipline_score integer not null default 0,
  streak_days integer not null default 0,
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, snapshot_date)
);

create index if not exists idx_duo_snapshots_user_date
  on public.duo_daily_activity_snapshots (user_id, snapshot_date desc);

create trigger trg_duo_daily_activity_snapshots_updated_at
  before update on public.duo_daily_activity_snapshots
  for each row execute function public.set_updated_at();

-- Activity Feed & Reactions
create table if not exists public.duo_activity_feed (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid references public.duo_challenges(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  partner_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  message text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.duo_feed_reactions (
  id uuid primary key default gen_random_uuid(),
  feed_id uuid not null references public.duo_activity_feed(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('🔥', '👏', '💪', '🏆')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (feed_id, user_id, emoji)
);

-- In-App Notifications
create table if not exists public.duo_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  related_user_id uuid references auth.users(id) on delete set null,
  challenge_id uuid references public.duo_challenges(id) on delete cascade,
  notif_type text not null check (notif_type in (
    'friend_request', 'challenge_invite', 'challenge_accepted',
    'daily_reminder', 'friend_target_completed', 'duo_achievement', 'challenge_completed'
  )),
  title text not null,
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_duo_notifications_user
  on public.duo_notifications (user_id, read, created_at desc);

-- Duo Achievements
create table if not exists public.duo_achievements (
  id text primary key,
  slug text not null unique,
  title text not null,
  description text not null,
  criteria_type text not null,
  criteria_value integer not null,
  sort_order integer not null default 0
);

insert into public.duo_achievements (id, slug, title, description, criteria_type, criteria_value, sort_order)
values
  ('duo-ach-1', 'first_challenge_together', 'First Challenge Together', 'Accept and start your first Duo Challenge with a friend.', 'challenges_started', 1, 1),
  ('duo-ach-2', 'days_7_together', '7 Days Together', 'Both participants log 7 cumulative active check-in days.', 'both_active_days', 7, 2),
  ('duo-ach-3', 'streak_15_days', '15-Day Streak', 'Reach a 15-day verified streak during Duo Challenges.', 'max_streak_days', 15, 3),
  ('duo-ach-4', 'challenge_30_completed', '30-Day Challenge Completed', 'Complete a 30+ day Duo Challenge cleanly.', 'challenges_30_completed', 1, 4),
  ('duo-ach-5', 'both_completed_day', 'Both Participants Completed', 'Achieve a shared day where both partners hit 100% targets.', 'both_completed_days', 1, 5),
  ('duo-ach-6', 'transformation_90_duo', '90-Day Transformation Completed', 'Finish a full 90-Day Duo Transformation Challenge.', 'challenges_90_completed', 1, 6),
  ('duo-ach-7', 'challenge_champion', 'Challenge Champion', 'Finish in 1st place on a completed competitive Duo Challenge.', 'challenges_won', 1, 7)
on conflict (id) do nothing;

create table if not exists public.duo_user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_id text not null references public.duo_achievements(id) on delete cascade,
  challenge_id uuid references public.duo_challenges(id) on delete set null,
  unlocked_at timestamptz not null default timezone('utc', now()),
  unique (user_id, achievement_id)
);

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================

alter table public.duo_public_profiles enable row level security;
alter table public.duo_friendships enable row level security;
alter table public.duo_privacy_settings enable row level security;
alter table public.duo_notification_preferences enable row level security;
alter table public.duo_challenges enable row level security;
alter table public.duo_daily_checkins enable row level security;
alter table public.duo_checkin_audit_logs enable row level security;
alter table public.duo_daily_activity_snapshots enable row level security;
alter table public.duo_activity_feed enable row level security;
alter table public.duo_feed_reactions enable row level security;
alter table public.duo_notifications enable row level security;
alter table public.duo_achievements enable row level security;
alter table public.duo_user_achievements enable row level security;

create or replace function public.are_duo_friends(u1 uuid, u2 uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.duo_friendships f
    where f.status = 'accepted'
      and ((f.requester_id = u1 and f.recipient_id = u2)
        or (f.requester_id = u2 and f.recipient_id = u1))
  );
$$;

-- Public Directory Policies
create policy "Select duo_public_profiles" on public.duo_public_profiles
  for select using (auth.uid() is not null);
create policy "Insert own duo_public_profiles" on public.duo_public_profiles
  for insert with check (auth.uid() = user_id);
create policy "Update own duo_public_profiles" on public.duo_public_profiles
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Friendships Policies
create policy "Select own duo_friendships" on public.duo_friendships
  for select using (auth.uid() = requester_id or auth.uid() = recipient_id);
create policy "Insert own duo_friendships" on public.duo_friendships
  for insert with check (auth.uid() = requester_id);
create policy "Update participant duo_friendships" on public.duo_friendships
  for update using (auth.uid() = requester_id or auth.uid() = recipient_id);
create policy "Delete participant duo_friendships" on public.duo_friendships
  for delete using (auth.uid() = requester_id or auth.uid() = recipient_id);

-- Privacy Settings Policies
create policy "Select duo_privacy_settings" on public.duo_privacy_settings
  for select using (auth.uid() = user_id or public.are_duo_friends(auth.uid(), user_id));
create policy "Insert own duo_privacy_settings" on public.duo_privacy_settings
  for insert with check (auth.uid() = user_id);
create policy "Update own duo_privacy_settings" on public.duo_privacy_settings
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Notification Preferences Policies
create policy "Select own duo_notification_preferences" on public.duo_notification_preferences
  for select using (auth.uid() = user_id);
create policy "Insert own duo_notification_preferences" on public.duo_notification_preferences
  for insert with check (auth.uid() = user_id);
create policy "Update own duo_notification_preferences" on public.duo_notification_preferences
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Challenges Policies
create policy "Select participant duo_challenges" on public.duo_challenges
  for select using (auth.uid() = creator_id or auth.uid() = partner_id);
create policy "Insert own duo_challenges" on public.duo_challenges
  for insert with check (auth.uid() = creator_id and public.are_duo_friends(creator_id, partner_id));
create policy "Update participant duo_challenges" on public.duo_challenges
  for update using (auth.uid() = creator_id or auth.uid() = partner_id);

-- Daily Check-ins Policies (Partner sees only when share_checkins = true)
create policy "Select duo_daily_checkins" on public.duo_daily_checkins
  for select using (
    auth.uid() = user_id
    or (
      exists (
        select 1 from public.duo_challenges c
        where c.id = challenge_id
          and (c.creator_id = auth.uid() or c.partner_id = auth.uid())
      )
      and coalesce(
        (select p.share_checkins from public.duo_privacy_settings p where p.user_id = duo_daily_checkins.user_id),
        true
      )
    )
  );
create policy "Insert own duo_daily_checkins" on public.duo_daily_checkins
  for insert with check (auth.uid() = user_id);
create policy "Update own duo_daily_checkins" on public.duo_daily_checkins
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Check-in Audit Logs
create policy "Select duo_checkin_audit_logs" on public.duo_checkin_audit_logs
  for select using (
    auth.uid() = user_id
    or exists (
      select 1 from public.duo_challenges c
      where c.id = challenge_id
        and (c.creator_id = auth.uid() or c.partner_id = auth.uid())
    )
  );
create policy "Insert own duo_checkin_audit_logs" on public.duo_checkin_audit_logs
  for insert with check (auth.uid() = user_id);

-- Daily Snapshots Policies
create policy "Select duo_daily_activity_snapshots" on public.duo_daily_activity_snapshots
  for select using (auth.uid() = user_id or public.are_duo_friends(auth.uid(), user_id));
create policy "Insert own duo_daily_activity_snapshots" on public.duo_daily_activity_snapshots
  for insert with check (auth.uid() = user_id);
create policy "Update own duo_daily_activity_snapshots" on public.duo_daily_activity_snapshots
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Activity Feed & Reactions Policies
create policy "Select duo_activity_feed" on public.duo_activity_feed
  for select using (auth.uid() = actor_id or auth.uid() = partner_id);
create policy "Insert duo_activity_feed" on public.duo_activity_feed
  for insert with check (auth.uid() = actor_id);

create policy "Select duo_feed_reactions" on public.duo_feed_reactions
  for select using (
    exists (
      select 1 from public.duo_activity_feed f
      where f.id = feed_id and (f.actor_id = auth.uid() or f.partner_id = auth.uid())
    )
  );
create policy "Insert own duo_feed_reactions" on public.duo_feed_reactions
  for insert with check (auth.uid() = user_id);
create policy "Delete own duo_feed_reactions" on public.duo_feed_reactions
  for delete using (auth.uid() = user_id);

-- Notifications Policies
create policy "Select own duo_notifications" on public.duo_notifications
  for select using (auth.uid() = user_id);
create policy "Insert duo_notifications" on public.duo_notifications
  for insert with check (
    auth.uid() = user_id
    or auth.uid() = related_user_id
    or public.are_duo_friends(auth.uid(), user_id)
  );
create policy "Update own duo_notifications" on public.duo_notifications
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Achievements Policies
create policy "Select duo_achievements" on public.duo_achievements
  for select using (true);
create policy "Select duo_user_achievements" on public.duo_user_achievements
  for select using (auth.uid() = user_id or public.are_duo_friends(auth.uid(), user_id));
create policy "Insert own duo_user_achievements" on public.duo_user_achievements
  for insert with check (auth.uid() = user_id);
