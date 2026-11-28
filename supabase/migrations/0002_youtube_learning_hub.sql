-- ============================================================================
-- PNC – PERSONAL NEXT CHAPTER: YOUTUBE LEARNING HUB
-- Tables, Indexes, Triggers, & Row Level Security
-- ============================================================================

-- 1. YOUTUBE CONNECTIONS (OAuth channel metadata only; never store secrets)
create table if not exists public.youtube_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade unique,
  channel_id text not null,
  channel_title text not null,
  channel_description text default '',
  channel_thumbnail_url text default '',
  subscriber_count bigint default 0,
  video_count bigint default 0,
  scope text not null default 'https://www.googleapis.com/auth/youtube.readonly',
  connected_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_youtube_connections_updated_at
  before update on public.youtube_connections
  for each row execute function public.set_updated_at();

-- 2. YOUTUBE VIDEO CATEGORIES
create table if not exists public.youtube_video_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  slug text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, name)
);

create index if not exists idx_yt_categories_user on public.youtube_video_categories(user_id);

-- 3. YOUTUBE PLAYLISTS / PERSONAL COLLECTIONS
create table if not exists public.youtube_playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text default '',
  category text not null default 'Programming',
  youtube_playlist_id text,
  is_watch_later boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_yt_playlists_user on public.youtube_playlists(user_id);
create trigger trg_youtube_playlists_updated_at
  before update on public.youtube_playlists
  for each row execute function public.set_updated_at();

-- 4. SAVED YOUTUBE VIDEOS
create table if not exists public.saved_youtube_videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  video_id text not null,
  title text not null,
  channel_title text not null default '',
  description text default '',
  thumbnail_url text default '',
  duration_seconds integer,
  category text not null default 'Programming',
  playlist_id uuid references public.youtube_playlists(id) on delete set null,
  is_watch_later boolean not null default false,
  is_completed boolean not null default false,
  completed_at timestamptz,
  watch_progress_pct integer not null default 0 check (watch_progress_pct >= 0 and watch_progress_pct <= 100),
  notes text default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, video_id)
);

create index if not exists idx_saved_yt_videos_user on public.saved_youtube_videos(user_id, created_at desc);
create index if not exists idx_saved_yt_videos_playlist on public.saved_youtube_videos(playlist_id);
create trigger trg_saved_youtube_videos_updated_at
  before update on public.saved_youtube_videos
  for each row execute function public.set_updated_at();

-- 5. YOUTUBE LEARNING HISTORY (Unique per user_id + video_id to prevent double-counting)
create table if not exists public.youtube_learning_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  video_id text not null,
  saved_video_id uuid references public.saved_youtube_videos(id) on delete set null,
  title text not null,
  channel_title text not null default '',
  category text not null default 'Programming',
  duration_minutes integer not null default 0 check (duration_minutes >= 0),
  completed_date date not null default current_date,
  habit_synced boolean not null default false,
  completed_at timestamptz not null default timezone('utc', now()),
  unique (user_id, video_id)
);

create index if not exists idx_yt_history_user_date on public.youtube_learning_history(user_id, completed_date desc);

-- 6. YOUTUBE LEARNING GOALS (Weekly Learning Targets)
create table if not exists public.youtube_learning_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null default 'All',
  week_start date not null,
  week_end date not null,
  target_videos integer not null default 5 check (target_videos >= 1),
  status text not null default 'active' check (status in ('active', 'completed')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_yt_goals_user_week on public.youtube_learning_goals(user_id, week_start desc);
create trigger trg_youtube_learning_goals_updated_at
  before update on public.youtube_learning_goals
  for each row execute function public.set_updated_at();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.youtube_connections enable row level security;
alter table public.youtube_video_categories enable row level security;
alter table public.youtube_playlists enable row level security;
alter table public.saved_youtube_videos enable row level security;
alter table public.youtube_learning_history enable row level security;
alter table public.youtube_learning_goals enable row level security;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'youtube_connections',
    'youtube_video_categories',
    'youtube_playlists',
    'saved_youtube_videos',
    'youtube_learning_history',
    'youtube_learning_goals'
  ]
  loop
    execute format('create policy "Select own %I" on public.%I for select using (auth.uid() = user_id);', tbl, tbl);
    execute format('create policy "Insert own %I" on public.%I for insert with check (auth.uid() = user_id);', tbl, tbl);
    execute format('create policy "Update own %I" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id);', tbl, tbl);
    execute format('create policy "Delete own %I" on public.%I for delete using (auth.uid() = user_id);', tbl, tbl);
  end loop;
end $$;
