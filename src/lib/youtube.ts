import { supabase } from "@/lib/supabase";
import { toISODate } from "@/lib/date";
import { recalculateDisciplineAndAchievements } from "@/lib/sync";
import type {
  Habit,
  SavedYouTubeVideo,
  YouTubeLearningGoal,
  YouTubeLearningHistory,
} from "@/types/database";

export const YOUTUBE_CATEGORIES = [
  "AI & Machine Learning",
  "Programming",
  "Web Development",
  "Business & Entrepreneurship",
  "Marketing",
  "Personal Development",
  "Fitness & Gym",
  "Productivity",
  "Finance",
] as const;

export const youtubeApiKey = (
  import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined
)?.trim();

export const googleClientId = (
  import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
)?.trim();

export const isYouTubeApiConfigured = Boolean(
  youtubeApiKey && !youtubeApiKey.includes("your-youtube-data-api")
);

export const isGoogleOAuthConfigured = Boolean(
  googleClientId && !googleClientId.includes("your-google-oauth-client-id")
);

export interface YouTubeSearchVideo {
  videoId: string;
  title: string;
  channelTitle: string;
  description: string;
  thumbnailUrl: string;
  durationSeconds: number | null;
  publishedAt?: string;
}

export interface YouTubePlaylistInfo {
  playlistId: string;
  title: string;
  channelTitle: string;
  description: string;
  itemCount: number;
  items: YouTubeSearchVideo[];
}

export interface AuthenticatedYouTubeChannel {
  channelId: string;
  channelTitle: string;
  channelDescription: string;
  thumbnailUrl: string;
  subscriberCount: number;
  videoCount: number;
  accessToken: string;
}

export function parseYouTubeInput(
  rawInput: string
): { type: "video" | "playlist"; id: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Raw 11-char video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return { type: "video", id: trimmed };
  }

  // Raw playlist ID (PL..., UU..., LL..., RD...)
  if (/^(PL|UU|LL|OL|RD)[a-zA-Z0-9_-]{10,}$/.test(trimmed)) {
    return { type: "playlist", id: trimmed };
  }

  try {
    const url = new URL(
      trimmed.startsWith("http") ? trimmed : `https://${trimmed}`
    );
    const listParam = url.searchParams.get("list");
    const vParam = url.searchParams.get("v");

    if (url.pathname.includes("/playlist") && listParam) {
      return { type: "playlist", id: listParam };
    }

    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
      return { type: "video", id: vParam };
    }

    if (url.hostname === "youtu.be") {
      const seg = url.pathname.split("/").filter(Boolean)[0];
      if (seg && /^[a-zA-Z0-9_-]{11}$/.test(seg)) {
        return { type: "video", id: seg };
      }
    }

    const parts = url.pathname.split("/").filter(Boolean);
    const markerIdx = parts.findIndex((p) =>
      ["embed", "shorts", "live"].includes(p)
    );
    if (markerIdx >= 0 && parts[markerIdx + 1]) {
      return { type: "video", id: parts[markerIdx + 1].slice(0, 11) };
    }

    if (listParam) {
      return { type: "playlist", id: listParam };
    }
  } catch {
    return null;
  }

  return null;
}

export function parseISO8601Duration(iso?: string): number | null {
  if (!iso) return null;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return null;
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const secs = Number(match[3] || 0);
  return hours * 3600 + mins * 60 + secs;
}

export function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return "";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export async function searchYouTubeVideos(
  query: string,
  maxResults = 12
): Promise<YouTubeSearchVideo[]> {
  if (!isYouTubeApiConfigured || !youtubeApiKey) {
    throw new Error(
      "VITE_YOUTUBE_API_KEY is not configured in .env. Add a YouTube Data API v3 key to search public videos, or paste any direct YouTube URL to embed and save it."
    );
  }

  const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
  searchUrl.searchParams.set("part", "snippet");
  searchUrl.searchParams.set("type", "video");
  searchUrl.searchParams.set("maxResults", String(maxResults));
  searchUrl.searchParams.set("q", query);
  searchUrl.searchParams.set("key", youtubeApiKey);

  const searchRes = await fetch(searchUrl.toString());
  if (!searchRes.ok) {
    const errBody = await searchRes.json().catch(() => ({}));
    throw new Error(
      errBody?.error?.message || `YouTube search failed (${searchRes.status})`
    );
  }
  const searchJson = await searchRes.json();
  const items = (searchJson.items || []) as Array<{
    id?: { videoId?: string };
    snippet?: {
      title?: string;
      channelTitle?: string;
      description?: string;
      publishedAt?: string;
      thumbnails?: { medium?: { url?: string }; high?: { url?: string } };
    };
  }>;

  const videoIds = items
    .map((i) => i.id?.videoId)
    .filter((id): id is string => Boolean(id));

  if (videoIds.length === 0) return [];

  // Fetch durations & full descriptions from videos endpoint
  const detailsUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  detailsUrl.searchParams.set("part", "snippet,contentDetails");
  detailsUrl.searchParams.set("id", videoIds.join(","));
  detailsUrl.searchParams.set("key", youtubeApiKey);

  const detailsRes = await fetch(detailsUrl.toString());
  if (!detailsRes.ok) {
    return items.map((item) => ({
      videoId: item.id?.videoId || "",
      title: item.snippet?.title || "Untitled Video",
      channelTitle: item.snippet?.channelTitle || "",
      description: item.snippet?.description || "",
      thumbnailUrl:
        item.snippet?.thumbnails?.high?.url ||
        item.snippet?.thumbnails?.medium?.url ||
        `https://i.ytimg.com/vi/${item.id?.videoId}/hqdefault.jpg`,
      durationSeconds: null,
      publishedAt: item.snippet?.publishedAt,
    }));
  }

  const detailsJson = await detailsRes.json();
  const detailItems = (detailsJson.items || []) as Array<{
    id: string;
    snippet?: {
      title?: string;
      channelTitle?: string;
      description?: string;
      publishedAt?: string;
      thumbnails?: { medium?: { url?: string }; high?: { url?: string } };
    };
    contentDetails?: { duration?: string };
  }>;

  return detailItems.map((d) => ({
    videoId: d.id,
    title: d.snippet?.title || "Untitled Video",
    channelTitle: d.snippet?.channelTitle || "",
    description: d.snippet?.description || "",
    thumbnailUrl:
      d.snippet?.thumbnails?.high?.url ||
      d.snippet?.thumbnails?.medium?.url ||
      `https://i.ytimg.com/vi/${d.id}/hqdefault.jpg`,
    durationSeconds: parseISO8601Duration(d.contentDetails?.duration),
    publishedAt: d.snippet?.publishedAt,
  }));
}

export async function fetchYouTubeHomeFeed(
  feedTab: string,
  accessToken?: string | null
): Promise<YouTubeSearchVideo[]> {
  if (feedTab === "Subscriptions") {
    if (!accessToken) {
      throw new Error(
        "Click 'Connect YouTube' to load videos from your subscribed channels."
      );
    }
    const subRes = await fetch(
      "https://www.googleapis.com/youtube/v3/subscriptions?part=snippet&mine=true&maxResults=8",
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!subRes.ok) {
      const err = await subRes.json().catch(() => ({}));
      throw new Error(
        err?.error?.message || "Failed to load YouTube subscriptions."
      );
    }
    const subJson = await subRes.json();
    const channelIds = ((subJson.items || []) as Array<{
      snippet?: { resourceId?: { channelId?: string } };
    }>)
      .map((s) => s.snippet?.resourceId?.channelId)
      .filter((id): id is string => Boolean(id));

    if (channelIds.length === 0) return [];

    // Fetch latest uploads from each subscribed channel (UC... -> UU... uploads playlist)
    const playlistRequests = channelIds.slice(0, 6).map(async (cid) => {
      const uploadsId = cid.startsWith("UC") ? `UU${cid.slice(2)}` : cid;
      const url = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
      url.searchParams.set("part", "snippet");
      url.searchParams.set("playlistId", uploadsId);
      url.searchParams.set("maxResults", "2");
      if (youtubeApiKey) url.searchParams.set("key", youtubeApiKey);

      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) return [] as YouTubeSearchVideo[];
      const json = await res.json();
      return ((json.items || []) as Array<{
        snippet?: {
          title?: string;
          description?: string;
          channelTitle?: string;
          publishedAt?: string;
          resourceId?: { videoId?: string };
          thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
        };
      }>)
        .filter((i) => i.snippet?.resourceId?.videoId)
        .map((i) => {
          const vid = i.snippet!.resourceId!.videoId!;
          return {
            videoId: vid,
            title: i.snippet?.title || "Video",
            channelTitle: i.snippet?.channelTitle || "",
            description: i.snippet?.description || "",
            thumbnailUrl:
              i.snippet?.thumbnails?.high?.url ||
              i.snippet?.thumbnails?.medium?.url ||
              `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            durationSeconds: null,
            publishedAt: i.snippet?.publishedAt,
          };
        });
    });

    const nested = await Promise.all(playlistRequests);
    return nested
      .flat()
      .sort((a, b) =>
        (b.publishedAt || "").localeCompare(a.publishedAt || "")
      );
  }

  if (!isYouTubeApiConfigured || !youtubeApiKey) {
    throw new Error(
      "VITE_YOUTUBE_API_KEY is required to load the YouTube Home feed."
    );
  }

  if (feedTab === "Trending" || feedTab === "All") {
    const url = new URL("https://www.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part", "snippet,contentDetails");
    url.searchParams.set("chart", "mostPopular");
    url.searchParams.set("maxResults", "12");
    url.searchParams.set("key", youtubeApiKey);

    const res = await fetch(url.toString());
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(
        errBody?.error?.message || `Failed to load YouTube Home (${res.status})`
      );
    }
    const json = await res.json();
    return ((json.items || []) as Array<{
      id: string;
      snippet?: {
        title?: string;
        channelTitle?: string;
        description?: string;
        publishedAt?: string;
        thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
      };
      contentDetails?: { duration?: string };
    }>).map((d) => ({
      videoId: d.id,
      title: d.snippet?.title || "Untitled Video",
      channelTitle: d.snippet?.channelTitle || "",
      description: d.snippet?.description || "",
      thumbnailUrl:
        d.snippet?.thumbnails?.high?.url ||
        d.snippet?.thumbnails?.medium?.url ||
        `https://i.ytimg.com/vi/${d.id}/hqdefault.jpg`,
      durationSeconds: parseISO8601Duration(d.contentDetails?.duration),
      publishedAt: d.snippet?.publishedAt,
    }));
  }

  return searchYouTubeVideos(`${feedTab} tutorial`, 12);
}

export async function fetchYouTubeVideoDetails(
  videoId: string
): Promise<YouTubeSearchVideo> {
  if (isYouTubeApiConfigured && youtubeApiKey) {
    const url = new URL("https://www.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part", "snippet,contentDetails");
    url.searchParams.set("id", videoId);
    url.searchParams.set("key", youtubeApiKey);
    const res = await fetch(url.toString());
    if (res.ok) {
      const json = await res.json();
      const item = json.items?.[0];
      if (item) {
        return {
          videoId,
          title: item.snippet?.title || `YouTube Video (${videoId})`,
          channelTitle: item.snippet?.channelTitle || "",
          description: item.snippet?.description || "",
          thumbnailUrl:
            item.snippet?.thumbnails?.high?.url ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          durationSeconds: parseISO8601Duration(item.contentDetails?.duration),
        };
      }
    }
  }

  // Public oEmbed fallback for direct URL imports (real YouTube metadata, zero API key needed)
  try {
    const oembedRes = await fetch(
      `https://noembed.com/embed?url=https://www.youtube.com/watch?v=${encodeURIComponent(
        videoId
      )}`
    );
    if (oembedRes.ok) {
      const data = await oembedRes.json();
      if (data && !data.error && data.title) {
        return {
          videoId,
          title: data.title,
          channelTitle: data.author_name || "",
          description: "",
          thumbnailUrl:
            data.thumbnail_url ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          durationSeconds: null,
        };
      }
    }
  } catch {
    // Fall back to canonical YouTube thumbnail & ID
  }

  return {
    videoId,
    title: `YouTube Video (${videoId})`,
    channelTitle: "",
    description: "",
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    durationSeconds: null,
  };
}

export async function fetchYouTubePlaylistDetails(
  playlistId: string
): Promise<YouTubePlaylistInfo> {
  if (!isYouTubeApiConfigured || !youtubeApiKey) {
    return {
      playlistId,
      title: `YouTube Playlist (${playlistId})`,
      channelTitle: "",
      description: "Embedded via YouTube IFrame Player",
      itemCount: 0,
      items: [],
    };
  }

  const metaUrl = new URL("https://www.googleapis.com/youtube/v3/playlists");
  metaUrl.searchParams.set("part", "snippet,contentDetails");
  metaUrl.searchParams.set("id", playlistId);
  metaUrl.searchParams.set("key", youtubeApiKey);

  const itemsUrl = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
  itemsUrl.searchParams.set("part", "snippet");
  itemsUrl.searchParams.set("maxResults", "25");
  itemsUrl.searchParams.set("playlistId", playlistId);
  itemsUrl.searchParams.set("key", youtubeApiKey);

  const [metaRes, itemsRes] = await Promise.all([
    fetch(metaUrl.toString()),
    fetch(itemsUrl.toString()),
  ]);

  const metaJson = metaRes.ok ? await metaRes.json() : {};
  const itemsJson = itemsRes.ok ? await itemsRes.json() : {};
  const pl = metaJson.items?.[0];

  const items: YouTubeSearchVideo[] = ((itemsJson.items || []) as Array<{
    snippet?: {
      title?: string;
      description?: string;
      videoOwnerChannelTitle?: string;
      channelTitle?: string;
      resourceId?: { videoId?: string };
      thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
    };
  }>)
    .filter((i) => i.snippet?.resourceId?.videoId)
    .map((i) => {
      const vid = i.snippet!.resourceId!.videoId!;
      return {
        videoId: vid,
        title: i.snippet?.title || "Playlist Video",
        channelTitle:
          i.snippet?.videoOwnerChannelTitle || i.snippet?.channelTitle || "",
        description: i.snippet?.description || "",
        thumbnailUrl:
          i.snippet?.thumbnails?.high?.url ||
          i.snippet?.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        durationSeconds: null,
      };
    });

  return {
    playlistId,
    title: pl?.snippet?.title || `YouTube Playlist (${playlistId})`,
    channelTitle: pl?.snippet?.channelTitle || "",
    description: pl?.snippet?.description || "",
    itemCount: Number(pl?.contentDetails?.itemCount ?? items.length),
    items,
  };
}

// Load Google Identity Services script dynamically
function loadGisScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if ((window as unknown as { google?: { accounts?: unknown } }).google?.accounts) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Failed to load Google OAuth script")));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Google OAuth script"));
    document.head.appendChild(script);
  });
}

export async function connectYouTubeViaGoogleOAuth(): Promise<AuthenticatedYouTubeChannel> {
  if (!isGoogleOAuthConfigured || !googleClientId) {
    throw new Error(
      "VITE_GOOGLE_CLIENT_ID is not configured in .env. Add your Google OAuth 2.0 Web Client ID to connect your YouTube account."
    );
  }

  await loadGisScript();

  const googleAccounts = (
    window as unknown as {
      google?: {
        accounts?: {
          oauth2?: {
            initTokenClient: (config: {
              client_id: string;
              scope: string;
              callback: (resp: {
                access_token?: string;
                error?: string;
                error_description?: string;
              }) => void;
            }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
          };
        };
      };
    }
  ).google?.accounts?.oauth2;

  if (!googleAccounts) {
    throw new Error("Google OAuth client unavailable.");
  }

  const accessToken = await new Promise<string>((resolve, reject) => {
    const client = googleAccounts.initTokenClient({
      client_id: googleClientId,
      scope: "https://www.googleapis.com/auth/youtube.readonly",
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(resp.error_description || resp.error || "Google authorization cancelled")
          );
          return;
        }
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken({ prompt: "consent" });
  });

  const channelRes = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!channelRes.ok) {
    const errBody = await channelRes.json().catch(() => ({}));
    throw new Error(
      errBody?.error?.message ||
        `Failed to load YouTube channel (${channelRes.status})`
    );
  }

  const json = await channelRes.json();
  const ch = json.items?.[0];
  if (!ch) {
    throw new Error("No YouTube channel found on this Google account.");
  }

  return {
    channelId: ch.id,
    channelTitle: ch.snippet?.title || "YouTube Channel",
    channelDescription: ch.snippet?.description || "",
    thumbnailUrl: ch.snippet?.thumbnails?.default?.url || "",
    subscriberCount: Number(ch.statistics?.subscriberCount || 0),
    videoCount: Number(ch.statistics?.videoCount || 0),
    accessToken,
  };
}

export async function fetchAuthenticatedYouTubePlaylists(
  accessToken: string
): Promise<YouTubePlaylistInfo[]> {
  const url =
    "https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=25";
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch channel playlists (${res.status})`);
  }
  const json = await res.json();
  return ((json.items || []) as Array<{
    id: string;
    snippet?: { title?: string; channelTitle?: string; description?: string };
    contentDetails?: { itemCount?: number };
  }>).map((pl) => ({
    playlistId: pl.id,
    title: pl.snippet?.title || "Playlist",
    channelTitle: pl.snippet?.channelTitle || "",
    description: pl.snippet?.description || "",
    itemCount: Number(pl.contentDetails?.itemCount || 0),
    items: [],
  }));
}

export function computeWeeklyLearningGoalProgress(
  goal: YouTubeLearningGoal,
  history: YouTubeLearningHistory[]
): { completedCount: number; target: number; percent: number } {
  const uniqueVideoIds = new Set(
    history
      .filter(
        (h) =>
          h.completed_date >= goal.week_start &&
          h.completed_date <= goal.week_end &&
          (goal.category === "All" || h.category === goal.category)
      )
      .map((h) => h.video_id)
  );
  const completedCount = uniqueVideoIds.size;
  const target = Math.max(1, goal.target_videos);
  const percent = Math.min(100, Math.round((completedCount / target) * 100));
  return { completedCount, target, percent };
}

export async function recordLearningCompletionAndSync({
  userId,
  video,
  existingHistory,
}: {
  userId: string;
  video: SavedYouTubeVideo;
  existingHistory: YouTubeLearningHistory[];
}): Promise<{ alreadyCounted: boolean; habitSynced: boolean }> {
  const todayISO = toISODate();
  const alreadyInHistory = existingHistory.some(
    (h) => h.video_id === video.video_id
  );

  // Mark saved video completed
  await supabase
    .from("saved_youtube_videos")
    .update({
      is_completed: true,
      watch_progress_pct: 100,
      completed_at: new Date().toISOString(),
    })
    .eq("id", video.id);

  if (alreadyInHistory) {
    return { alreadyCounted: true, habitSynced: false };
  }

  // Ensure a dedicated "YouTube Learning" habit exists in Learning category
  const { data: userHabits } = await supabase
    .from("habits")
    .select("*")
    .eq("user_id", userId)
    .eq("is_archived", false);

  const habits = (userHabits || []) as Habit[];
  let learningHabit = habits.find(
    (h) =>
      h.title.toLowerCase() === "youtube learning" ||
      (h.category === "Learning" &&
        h.title.toLowerCase().includes("youtube"))
  );

  if (!learningHabit) {
    const { data: createdHabit } = await supabase
      .from("habits")
      .insert({
        user_id: userId,
        title: "YouTube Learning",
        description: "Auto-synced when completing educational videos in YouTube Learning Hub.",
        category: "Learning",
        frequency_type: "daily",
        frequency_days: [0, 1, 2, 3, 4, 5, 6],
        target_per_week: 7,
        start_date: todayISO,
      })
      .select("*")
      .single();
    learningHabit = (createdHabit as Habit) || undefined;
  }

  let habitSynced = false;
  if (learningHabit) {
    // Upsert by (habit_id, completed_date) so completing multiple videos on the same day never double-counts
    const { error: hcErr } = await supabase.from("habit_completions").upsert(
      {
        user_id: userId,
        habit_id: learningHabit.id,
        completed_date: todayISO,
        notes: `Completed: ${video.title}`,
      },
      { onConflict: "habit_id,completed_date" }
    );
    if (!hcErr) habitSynced = true;
  }

  // Insert unique learning history record (unique per user_id + video_id)
  await supabase.from("youtube_learning_history").upsert(
    {
      user_id: userId,
      video_id: video.video_id,
      saved_video_id: video.id,
      title: video.title,
      channel_title: video.channel_title,
      category: video.category,
      duration_minutes: video.duration_seconds
        ? Math.max(1, Math.round(video.duration_seconds / 60))
        : 0,
      completed_date: todayISO,
      habit_synced: habitSynced,
      completed_at: new Date().toISOString(),
    },
    { onConflict: "user_id,video_id" }
  );

  await recalculateDisciplineAndAchievements(
    userId,
    "youtube_learning_completed",
    todayISO
  );

  return { alreadyCounted: false, habitSynced };
}
