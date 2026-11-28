import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FolderPlus,
  History,
  Link2,
  ListVideo,
  Loader2,
  Play,
  Plus,
  Search,
  Target,
  Trash2,
  Unlink,
  Youtube,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { getWeekBounds, toISODate } from "@/lib/date";
import {
  YOUTUBE_CATEGORIES,
  computeWeeklyLearningGoalProgress,
  connectYouTubeViaGoogleOAuth,
  fetchAuthenticatedYouTubePlaylists,
  fetchYouTubeHomeFeed,
  fetchYouTubePlaylistDetails,
  fetchYouTubeVideoDetails,
  formatDuration,
  isGoogleOAuthConfigured,
  isYouTubeApiConfigured,
  parseYouTubeInput,
  recordLearningCompletionAndSync,
  searchYouTubeVideos,
  type YouTubeSearchVideo,
} from "@/lib/youtube";
import { PageHeader } from "@/components/layout/PageHeader";
import { YouTubePlayer } from "@/components/youtube/YouTubePlayer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type {
  SavedYouTubeVideo,
  YouTubeConnection,
  YouTubeLearningGoal,
  YouTubeLearningHistory,
  YouTubePlaylist,
  YouTubeVideoCategory,
} from "@/types/database";
import { cn } from "@/lib/utils";

export function YouTubeHubPage() {
  const { user } = useAuth();
  const todayISO = toISODate();
  const { startISO: weekStartISO, endISO: weekEndISO } = getWeekBounds();

  const [loading, setLoading] = useState(true);
  const [connection, setConnection] = useState<YouTubeConnection | null>(null);
  const [oauthToken, setOauthToken] = useState<string | null>(() =>
    sessionStorage.getItem("pnc_yt_oauth_token")
  );
  const [connectingOAuth, setConnectingOAuth] = useState(false);

  // YouTube Home Feed state
  const [activeTab, setActiveTab] = useState<string>("home");
  const [homeCategory, setHomeCategory] = useState<string>("All");
  const [homeVideos, setHomeVideos] = useState<YouTubeSearchVideo[]>([]);
  const [homeLoading, setHomeLoading] = useState(false);
  const [homeError, setHomeError] = useState<string | null>(null);

  const [customCategories, setCustomCategories] = useState<YouTubeVideoCategory[]>([]);
  const [playlists, setPlaylists] = useState<YouTubePlaylist[]>([]);
  const [videos, setVideos] = useState<SavedYouTubeVideo[]>([]);
  const [history, setHistory] = useState<YouTubeLearningHistory[]>([]);
  const [goals, setGoals] = useState<YouTubeLearningGoal[]>([]);

  // Active player state
  const [activeVideo, setActiveVideo] = useState<SavedYouTubeVideo | null>(null);
  const [activePlaylistEmbed, setActivePlaylistEmbed] = useState<YouTubePlaylist | null>(null);
  const [videoNotesDraft, setVideoNotesDraft] = useState("");

  // Library filters
  const [libraryFilter, setLibraryFilter] = useState<"all" | "watch_later" | "completed">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [playlistFilter, setPlaylistFilter] = useState<string>("all");

  // Search public YouTube
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<YouTubeSearchVideo[]>([]);
  const [searchCategory, setSearchCategory] = useState<string>(YOUTUBE_CATEGORIES[0]);

  // Add by URL modal
  const [addUrlOpen, setAddUrlOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [urlCategory, setUrlCategory] = useState<string>(YOUTUBE_CATEGORIES[0]);
  const [urlPlaylistId, setUrlPlaylistId] = useState<string>("none");
  const [urlWatchLater, setUrlWatchLater] = useState(false);
  const [addingUrl, setAddingUrl] = useState(false);

  // Create collection / playlist modal
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [plTitle, setPlTitle] = useState("");
  const [plDesc, setPlDesc] = useState("");
  const [plCategory, setPlCategory] = useState<string>(YOUTUBE_CATEGORIES[1]);
  const [plYoutubeUrl, setPlYoutubeUrl] = useState("");
  const [savingPlaylist, setSavingPlaylist] = useState(false);

  // Create custom category modal
  const [newCategoryName, setNewCategoryName] = useState("");

  // Weekly learning goal modal
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalCategory, setGoalCategory] = useState<string>("All");
  const [goalTarget, setGoalTarget] = useState("5");
  const [savingGoal, setSavingGoal] = useState(false);

  const loadHub = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [connRes, catRes, plRes, vidRes, histRes, goalRes] = await Promise.all([
      supabase
        .from("youtube_connections")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("youtube_video_categories")
        .select("*")
        .eq("user_id", user.id)
        .order("name", { ascending: true }),
      supabase
        .from("youtube_playlists")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("saved_youtube_videos")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("youtube_learning_history")
        .select("*")
        .eq("user_id", user.id)
        .order("completed_at", { ascending: false }),
      supabase
        .from("youtube_learning_goals")
        .select("*")
        .eq("user_id", user.id)
        .order("week_start", { ascending: false }),
    ]);

    setConnection((connRes.data as YouTubeConnection) || null);
    setCustomCategories((catRes.data || []) as YouTubeVideoCategory[]);
    setPlaylists((plRes.data || []) as YouTubePlaylist[]);
    setVideos((vidRes.data || []) as SavedYouTubeVideo[]);
    setHistory((histRes.data || []) as YouTubeLearningHistory[]);
    setGoals((goalRes.data || []) as YouTubeLearningGoal[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  const loadHomeFeed = useCallback(
    async (tab: string) => {
      setHomeLoading(true);
      setHomeError(null);
      try {
        const items = await fetchYouTubeHomeFeed(tab, oauthToken);
        setHomeVideos(items);
      } catch (err) {
        setHomeError(
          err instanceof Error ? err.message : "Failed to load YouTube Home"
        );
        setHomeVideos([]);
      } finally {
        setHomeLoading(false);
      }
    },
    [oauthToken]
  );

  useEffect(() => {
    if (!loading && isYouTubeApiConfigured) {
      void loadHomeFeed(homeCategory);
    }
  }, [loading, homeCategory, loadHomeFeed]);

  const allCategories = useMemo(() => {
    const set = new Set<string>(YOUTUBE_CATEGORIES);
    for (const c of customCategories) set.add(c.name);
    return Array.from(set);
  }, [customCategories]);

  const handleConnectYouTube = async () => {
    if (!user) return;
    setConnectingOAuth(true);
    try {
      const channel = await connectYouTubeViaGoogleOAuth();
      setOauthToken(channel.accessToken);
      sessionStorage.setItem("pnc_yt_oauth_token", channel.accessToken);
      const { data, error } = await supabase
        .from("youtube_connections")
        .upsert(
          {
            user_id: user.id,
            channel_id: channel.channelId,
            channel_title: channel.channelTitle,
            channel_description: channel.channelDescription,
            channel_thumbnail_url: channel.thumbnailUrl,
            subscriber_count: channel.subscriberCount,
            video_count: channel.videoCount,
            scope: "https://www.googleapis.com/auth/youtube.readonly",
            connected_at: new Date().toISOString(),
          },
          { onConflict: "user_id" }
        )
        .select("*")
        .single();
      if (error) {
        toast.error(error.message);
      } else {
        setConnection(data as YouTubeConnection);
        toast.success(`Connected YouTube channel: ${channel.channelTitle}`);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to connect YouTube account"
      );
    } finally {
      setConnectingOAuth(false);
    }
  };

  const handleDisconnectYouTube = async () => {
    if (!user || !connection) return;
    const { error } = await supabase
      .from("youtube_connections")
      .delete()
      .eq("id", connection.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setConnection(null);
    setOauthToken(null);
    sessionStorage.removeItem("pnc_yt_oauth_token");
    toast.success("YouTube account disconnected.");
  };

  const handleImportMyPlaylists = async () => {
    if (!user || !oauthToken) {
      toast.info("Re-authorize with Google to sync your channel playlists.");
      return;
    }
    try {
      const mine = await fetchAuthenticatedYouTubePlaylists(oauthToken);
      if (mine.length === 0) {
        toast.info("No playlists found on your YouTube channel.");
        return;
      }
      let added = 0;
      for (const pl of mine) {
        const exists = playlists.some(
          (p) => p.youtube_playlist_id === pl.playlistId
        );
        if (exists) continue;
        await supabase.from("youtube_playlists").insert({
          user_id: user.id,
          title: pl.title,
          description: pl.description,
          category: "Personal Development",
          youtube_playlist_id: pl.playlistId,
        });
        added += 1;
      }
      await loadHub();
      toast.success(`Imported ${added} playlist${added === 1 ? "" : "s"} from YouTube.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to import YouTube playlists"
      );
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const results = await searchYouTubeVideos(searchQuery.trim(), 12);
      setSearchResults(results);
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : "YouTube search failed"
      );
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const saveVideoRecord = async (
    item: YouTubeSearchVideo,
    opts?: {
      category?: string;
      playlistId?: string | null;
      watchLater?: boolean;
      openPlayer?: boolean;
    }
  ) => {
    if (!user) return;
    const { data, error } = await supabase
      .from("saved_youtube_videos")
      .upsert(
        {
          user_id: user.id,
          video_id: item.videoId,
          title: item.title,
          channel_title: item.channelTitle,
          description: item.description,
          thumbnail_url: item.thumbnailUrl,
          duration_seconds: item.durationSeconds,
          category: opts?.category || searchCategory || YOUTUBE_CATEGORIES[0],
          playlist_id: opts?.playlistId ?? null,
          is_watch_later: Boolean(opts?.watchLater),
        },
        { onConflict: "user_id,video_id" }
      )
      .select("*")
      .single();

    if (error) {
      toast.error(error.message);
      return;
    }
    const saved = data as SavedYouTubeVideo;
    setVideos((prev) => {
      const rest = prev.filter((v) => v.video_id !== saved.video_id);
      return [saved, ...rest];
    });
    if (opts?.openPlayer) {
      setActivePlaylistEmbed(null);
      setActiveVideo(saved);
      setVideoNotesDraft(saved.notes || "");
    } else {
      toast.success(
        opts?.watchLater ? "Saved to Watch Later." : "Saved to Learning Library."
      );
    }
  };

  const handleAddByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const parsed = parseYouTubeInput(urlInput);
    if (!parsed) {
      toast.error("Paste a valid YouTube video or playlist URL / ID.");
      return;
    }

    setAddingUrl(true);
    try {
      if (parsed.type === "playlist") {
        const plInfo = await fetchYouTubePlaylistDetails(parsed.id);
        const { data: plRow, error } = await supabase
          .from("youtube_playlists")
          .insert({
            user_id: user.id,
            title: plInfo.title,
            description: plInfo.description,
            category: urlCategory,
            youtube_playlist_id: parsed.id,
          })
          .select("*")
          .single();

        if (error) throw new Error(error.message);

        if (plInfo.items.length > 0) {
          for (const item of plInfo.items) {
            await supabase.from("saved_youtube_videos").upsert(
              {
                user_id: user.id,
                video_id: item.videoId,
                title: item.title,
                channel_title: item.channelTitle,
                description: item.description,
                thumbnail_url: item.thumbnailUrl,
                duration_seconds: item.durationSeconds,
                category: urlCategory,
                playlist_id: (plRow as YouTubePlaylist).id,
                is_watch_later: urlWatchLater,
              },
              { onConflict: "user_id,video_id" }
            );
          }
        }
        await loadHub();
        setAddUrlOpen(false);
        setUrlInput("");
        toast.success("YouTube playlist embedded & saved.");
      } else {
        const details = await fetchYouTubeVideoDetails(parsed.id);
        await saveVideoRecord(details, {
          category: urlCategory,
          playlistId: urlPlaylistId === "none" ? null : urlPlaylistId,
          watchLater: urlWatchLater,
          openPlayer: true,
        });
        setAddUrlOpen(false);
        setUrlInput("");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to import URL");
    } finally {
      setAddingUrl(false);
    }
  };

  const handleMarkCompleted = async (video: SavedYouTubeVideo) => {
    if (!user) return;
    const res = await recordLearningCompletionAndSync({
      userId: user.id,
      video,
      existingHistory: history,
    });

    await loadHub();
    if (activeVideo?.id === video.id) {
      setActiveVideo((prev) =>
        prev ? { ...prev, is_completed: true, watch_progress_pct: 100 } : null
      );
    }

    if (res.alreadyCounted) {
      toast.info("Already recorded in Learning History (no duplicate counted).");
    } else if (res.habitSynced) {
      toast.success("Video completed! Synced to Habit Tracker & Discipline Score.");
    } else {
      toast.success("Video marked completed!");
    }
  };

  const handleToggleWatchLater = async (video: SavedYouTubeVideo) => {
    const next = !video.is_watch_later;
    const { data, error } = await supabase
      .from("saved_youtube_videos")
      .update({ is_watch_later: next })
      .eq("id", video.id)
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setVideos((prev) =>
      prev.map((v) => (v.id === video.id ? (data as SavedYouTubeVideo) : v))
    );
  };

  const handleUpdateVideoMeta = async (
    videoId: string,
    updates: Partial<SavedYouTubeVideo>
  ) => {
    const { data, error } = await supabase
      .from("saved_youtube_videos")
      .update(updates)
      .eq("id", videoId)
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    const updated = data as SavedYouTubeVideo;
    setVideos((prev) => prev.map((v) => (v.id === videoId ? updated : v)));
    if (activeVideo?.id === videoId) setActiveVideo(updated);
  };

  const handleDeleteVideo = async (video: SavedYouTubeVideo) => {
    const { error } = await supabase
      .from("saved_youtube_videos")
      .delete()
      .eq("id", video.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setVideos((prev) => prev.filter((v) => v.id !== video.id));
    if (activeVideo?.id === video.id) setActiveVideo(null);
    toast.success("Video removed from library.");
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !plTitle.trim()) return;
    let ytListId: string | null = null;
    if (plYoutubeUrl.trim()) {
      const parsed = parseYouTubeInput(plYoutubeUrl);
      if (parsed?.type === "playlist") ytListId = parsed.id;
    }

    setSavingPlaylist(true);
    const { data, error } = await supabase
      .from("youtube_playlists")
      .insert({
        user_id: user.id,
        title: plTitle.trim(),
        description: plDesc.trim(),
        category: plCategory,
        youtube_playlist_id: ytListId,
      })
      .select("*")
      .single();
    setSavingPlaylist(false);

    if (error) {
      toast.error(error.message);
      return;
    }
    setPlaylists((prev) => [data as YouTubePlaylist, ...prev]);
    setPlaylistOpen(false);
    setPlTitle("");
    setPlDesc("");
    setPlYoutubeUrl("");
    toast.success("Learning collection created.");
  };

  const handleDeletePlaylist = async (plId: string) => {
    const { error } = await supabase.from("youtube_playlists").delete().eq("id", plId);
    if (error) {
      toast.error(error.message);
      return;
    }
    setPlaylists((prev) => prev.filter((p) => p.id !== plId));
    if (activePlaylistEmbed?.id === plId) setActivePlaylistEmbed(null);
    toast.success("Collection removed.");
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newCategoryName.trim()) return;
    const name = newCategoryName.trim();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const { data, error } = await supabase
      .from("youtube_video_categories")
      .insert({
        user_id: user.id,
        name,
        slug,
        is_default: false,
      })
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setCustomCategories((prev) => [...prev, data as YouTubeVideoCategory]);
    setNewCategoryName("");
    toast.success(`Added category "${name}".`);
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !goalTitle.trim()) return;
    setSavingGoal(true);
    const { data, error } = await supabase
      .from("youtube_learning_goals")
      .insert({
        user_id: user.id,
        title: goalTitle.trim(),
        category: goalCategory,
        week_start: weekStartISO,
        week_end: weekEndISO,
        target_videos: Math.max(1, Number(goalTarget) || 5),
        status: "active",
      })
      .select("*")
      .single();
    setSavingGoal(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setGoals((prev) => [data as YouTubeLearningGoal, ...prev]);
    setGoalOpen(false);
    setGoalTitle("");
    toast.success("Weekly learning target created.");
  };

  const handleDeleteGoal = async (goalId: string) => {
    const { error } = await supabase
      .from("youtube_learning_goals")
      .delete()
      .eq("id", goalId);
    if (error) {
      toast.error(error.message);
      return;
    }
    setGoals((prev) => prev.filter((g) => g.id !== goalId));
  };

  const filteredVideos = useMemo(() => {
    return videos.filter((v) => {
      if (libraryFilter === "watch_later" && !v.is_watch_later) return false;
      if (libraryFilter === "completed" && !v.is_completed) return false;
      if (categoryFilter !== "all" && v.category !== categoryFilter) return false;
      if (playlistFilter !== "all" && v.playlist_id !== playlistFilter) return false;
      return true;
    });
  }, [videos, libraryFilter, categoryFilter, playlistFilter]);

  const summary = useMemo(() => {
    const watchLaterCount = videos.filter((v) => v.is_watch_later).length;
    const completedCount = history.length;
    const activeWeekGoals = goals.filter(
      (g) => g.week_start <= todayISO && g.week_end >= todayISO
    );
    const weeklyPct =
      activeWeekGoals.length > 0
        ? Math.round(
            activeWeekGoals.reduce(
              (sum, g) => sum + computeWeeklyLearningGoalProgress(g, history).percent,
              0
            ) / activeWeekGoals.length
          )
        : 0;
    return {
      savedCount: videos.length,
      watchLaterCount,
      completedCount,
      weeklyPct,
    };
  }, [videos, history, goals, todayISO]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="YouTube Learning Hub"
        description="Embed videos & playlists, organize focused collections, and sync completed learning to your Discipline Score."
        actions={
          <>
            {connection ? (
              <Button variant="outline" size="sm" onClick={handleDisconnectYouTube}>
                <Unlink className="h-3.5 w-3.5" /> Disconnect YouTube
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={handleConnectYouTube}
                disabled={connectingOAuth}
              >
                {connectingOAuth ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Youtube className="h-3.5 w-3.5 text-red-500" />
                )}
                Connect YouTube
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setGoalOpen(true)}>
              <Target className="h-3.5 w-3.5" /> Weekly Target
            </Button>
            <Button size="sm" onClick={() => setAddUrlOpen(true)}>
              <Plus className="h-4 w-4" /> Embed URL
            </Button>
            <Button asChild variant="outline" size="sm">
              <a
                href="https://www.youtube.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open YouTube
              </a>
            </Button>
          </>
        }
      />

      {/* Authenticated YouTube Channel Banner */}
      {connection && (
        <div className="surface-card flex flex-col gap-3 rounded-md border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {connection.channel_thumbnail_url ? (
              <img
                src={connection.channel_thumbnail_url}
                alt={connection.channel_title}
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-full border border-border object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary">
                <Youtube className="h-5 w-5 text-red-500" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-foreground">
                  {connection.channel_title}
                </p>
                <Badge variant="success">Authorized</Badge>
              </div>
              <p className="font-mono text-[11px] text-muted-foreground">
                {connection.subscriber_count.toLocaleString()} subscribers ·{" "}
                {connection.video_count.toLocaleString()} videos
              </p>
            </div>
          </div>
          {oauthToken && (
            <Button variant="outline" size="sm" onClick={handleImportMyPlaylists}>
              <ListVideo className="h-3.5 w-3.5" /> Sync Channel Playlists
            </Button>
          )}
        </div>
      )}

      {/* Unified Learning Metric Strip */}
      <div className="surface-card grid divide-y divide-border rounded-md border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Saved Videos</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {summary.savedCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Watch Later</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {summary.watchLaterCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Completed Videos</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {summary.completedCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Weekly Target Progress
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {summary.weeklyPct}%
          </p>
        </div>
      </div>

      {/* Active Embedded Theater (YouTube IFrame Player API) */}
      {(activeVideo || activePlaylistEmbed) && (
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-base">
                  {activeVideo ? activeVideo.title : activePlaylistEmbed?.title}
                </CardTitle>
                <Badge variant="default">
                  {activeVideo ? activeVideo.category : activePlaylistEmbed?.category}
                </Badge>
                {activeVideo?.is_completed && (
                  <Badge variant="success">Completed</Badge>
                )}
              </div>
              <CardDescription className="mt-1">
                {activeVideo
                  ? activeVideo.channel_title || "YouTube Video"
                  : `Embedded Playlist · ${activePlaylistEmbed?.youtube_playlist_id}`}
              </CardDescription>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {activeVideo && !activeVideo.is_completed && (
                <Button size="sm" onClick={() => handleMarkCompleted(activeVideo)}>
                  <Check className="h-3.5 w-3.5" /> Mark Completed
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setActiveVideo(null);
                  setActivePlaylistEmbed(null);
                }}
              >
                Close
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <YouTubePlayer
              videoId={activeVideo?.video_id}
              playlistId={activePlaylistEmbed?.youtube_playlist_id || undefined}
              onProgress={(pct) => {
                if (activeVideo && pct > activeVideo.watch_progress_pct) {
                  void handleUpdateVideoMeta(activeVideo.id, {
                    watch_progress_pct: pct,
                  });
                }
              }}
              onEnded={() => {
                if (activeVideo && !activeVideo.is_completed) {
                  void handleMarkCompleted(activeVideo);
                }
              }}
            />

            {activeVideo && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-xs">Learning Notes</Label>
                  <Textarea
                    rows={3}
                    value={videoNotesDraft}
                    onChange={(e) => setVideoNotesDraft(e.target.value)}
                    placeholder="Key takeaways from this video..."
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await handleUpdateVideoMeta(activeVideo.id, {
                        notes: videoNotesDraft,
                      });
                      toast.success("Learning notes saved.");
                    }}
                  >
                    Save Notes
                  </Button>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Category</Label>
                    <Select
                      value={activeVideo.category}
                      onValueChange={(v) =>
                        void handleUpdateVideoMeta(activeVideo.id, { category: v })
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {allCategories.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Collection / Playlist</Label>
                    <Select
                      value={activeVideo.playlist_id || "none"}
                      onValueChange={(v) =>
                        void handleUpdateVideoMeta(activeVideo.id, {
                          playlist_id: v === "none" ? null : v,
                        })
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No collection</SelectItem>
                        {playlists.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="home">YouTube Home</TabsTrigger>
          <TabsTrigger value="library">Library ({videos.length})</TabsTrigger>
          <TabsTrigger value="search">Search YouTube</TabsTrigger>
          <TabsTrigger value="playlists">Collections ({playlists.length})</TabsTrigger>
          <TabsTrigger value="targets">Weekly Targets ({goals.length})</TabsTrigger>
          <TabsTrigger value="history">Learning History ({history.length})</TabsTrigger>
        </TabsList>

        {/* 0. YouTube Home Feed */}
        <TabsContent value="home" className="space-y-4">
          <form
            onSubmit={async (e) => {
              await handleSearch(e);
              setActiveTab("search");
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search YouTube..."
                className="pl-9"
              />
            </div>
            <Button type="submit" disabled={searching}>
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
            </Button>
          </form>

          {/* YouTube-style Category Chip Strip */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              "All",
              ...(connection ? ["Subscriptions"] : []),
              ...allCategories,
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setHomeCategory(chip)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  homeCategory === chip
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                {chip}
              </button>
            ))}
          </div>

          {!isYouTubeApiConfigured && (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              Add <code className="font-mono">VITE_YOUTUBE_API_KEY</code> in{" "}
              <code className="font-mono">.env</code> to load the live YouTube Home feed.
            </div>
          )}

          {homeError && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              {homeError}
            </div>
          )}

          {homeLoading ? (
            <div className="flex h-48 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : homeVideos.length === 0 ? (
            <EmptyState
              icon={Youtube}
              title="No videos loaded yet"
              description="Select a category chip above or search YouTube to browse videos."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {homeVideos.map((item) => {
                const targetCategory =
                  homeCategory === "All" || homeCategory === "Subscriptions"
                    ? YOUTUBE_CATEGORIES[0]
                    : homeCategory;
                return (
                  <div
                    key={item.videoId}
                    className="surface-card flex flex-col justify-between overflow-hidden rounded-md border border-border bg-card"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          saveVideoRecord(item, {
                            category: targetCategory,
                            openPlayer: true,
                          })
                        }
                        className="group relative block aspect-video w-full overflow-hidden bg-black text-left"
                      >
                        <img
                          src={item.thumbnailUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
                            <Play className="h-4 w-4 fill-current" />
                          </span>
                        </div>
                        {item.durationSeconds && (
                          <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] text-white">
                            {formatDuration(item.durationSeconds)}
                          </span>
                        )}
                      </button>
                      <div className="space-y-1 p-3.5">
                        <h3 className="line-clamp-2 text-[13px] font-medium text-foreground">
                          {item.title}
                        </h3>
                        <p className="text-[11px] text-muted-foreground">
                          {item.channelTitle}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 border-t border-border p-2.5">
                      <Button
                        size="sm"
                        className="h-7 flex-1 text-xs"
                        onClick={() =>
                          saveVideoRecord(item, {
                            category: targetCategory,
                            openPlayer: true,
                          })
                        }
                      >
                        <Play className="h-3 w-3" /> Watch
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() =>
                          saveVideoRecord(item, { category: targetCategory })
                        }
                      >
                        <Bookmark className="h-3 w-3" /> Save
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() =>
                          saveVideoRecord(item, {
                            category: targetCategory,
                            watchLater: true,
                          })
                        }
                      >
                        <Clock className="h-3 w-3" /> Later
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* 1. Library & Watch Later */}
        <TabsContent value="library" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "all" as const, label: "All" },
                { id: "watch_later" as const, label: "Watch Later" },
                { id: "completed" as const, label: "Completed" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLibraryFilter(tab.id)}
                  className={cn(
                    "rounded border px-2.5 py-1 text-xs font-medium transition-colors",
                    libraryFilter === tab.id
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="h-8 w-44 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {allCategories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={playlistFilter} onValueChange={setPlaylistFilter}>
                <SelectTrigger className="h-8 w-44 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All collections</SelectItem>
                  {playlists.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {filteredVideos.length === 0 ? (
            <EmptyState
              icon={Youtube}
              title="No saved videos in this view"
              description="Search public YouTube videos or paste any YouTube video/playlist link to start building your learning library."
              action={
                <Button size="sm" onClick={() => setAddUrlOpen(true)}>
                  <Link2 className="h-4 w-4" /> Embed Video or Playlist URL
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredVideos.map((vid) => (
                <div
                  key={vid.id}
                  className="surface-card flex flex-col justify-between overflow-hidden rounded-md border border-border bg-card"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePlaylistEmbed(null);
                        setActiveVideo(vid);
                        setVideoNotesDraft(vid.notes || "");
                      }}
                      className="group relative block aspect-video w-full overflow-hidden bg-black text-left"
                    >
                      <img
                        src={
                          vid.thumbnail_url ||
                          `https://i.ytimg.com/vi/${vid.video_id}/hqdefault.jpg`
                        }
                        alt={vid.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
                          <Play className="h-4 w-4 fill-current" />
                        </span>
                      </div>
                      {vid.duration_seconds && (
                        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] text-white">
                          {formatDuration(vid.duration_seconds)}
                        </span>
                      )}
                    </button>

                    <div className="space-y-1.5 p-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline">{vid.category}</Badge>
                        {vid.is_completed && <Badge variant="success">Completed</Badge>}
                        {vid.is_watch_later && <Badge variant="default">Watch Later</Badge>}
                      </div>
                      <h3 className="line-clamp-2 text-[13px] font-medium text-foreground">
                        {vid.title}
                      </h3>
                      {vid.channel_title && (
                        <p className="truncate text-[11px] text-muted-foreground">
                          {vid.channel_title}
                        </p>
                      )}
                      {vid.watch_progress_pct > 0 && !vid.is_completed && (
                        <Progress value={vid.watch_progress_pct} className="h-1" />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-border px-3 py-2">
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => handleMarkCompleted(vid)}
                        disabled={vid.is_completed}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {vid.is_completed ? "Done" : "Complete"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => handleToggleWatchLater(vid)}
                        title="Toggle Watch Later"
                      >
                        <Clock
                          className={cn(
                            "h-3.5 w-3.5",
                            vid.is_watch_later ? "text-primary" : "text-muted-foreground"
                          )}
                        />
                      </Button>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => handleDeleteVideo(vid)}
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 2. Search Public YouTube */}
        <TabsContent value="search" className="space-y-4">
          {!isYouTubeApiConfigured && (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              <strong>YouTube Data API key not configured:</strong> Add{" "}
              <code className="rounded bg-black/30 px-1 py-0.5 font-mono">
                VITE_YOUTUBE_API_KEY
              </code>{" "}
              to your <code className="font-mono">.env</code> file to search public YouTube videos live. You can already embed any YouTube video or playlist right now via{" "}
              <button
                type="button"
                onClick={() => setAddUrlOpen(true)}
                className="underline underline-offset-2"
              >
                Embed URL
              </button>
              .
            </div>
          )}

          <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search YouTube lectures, tutorials, podcasts..."
                className="pl-9"
              />
            </div>
            <Select value={searchCategory} onValueChange={setSearchCategory}>
              <SelectTrigger className="w-full sm:w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allCategories.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="submit" disabled={searching}>
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
            </Button>
          </form>

          {searchError && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              {searchError}
            </div>
          )}

          {searchResults.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {searchResults.map((item) => (
                <div
                  key={item.videoId}
                  className="surface-card flex flex-col justify-between overflow-hidden rounded-md border border-border bg-card"
                >
                  <div>
                    <div className="relative aspect-video w-full bg-black">
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                      {item.durationSeconds && (
                        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] text-white">
                          {formatDuration(item.durationSeconds)}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1 p-3.5">
                      <h3 className="line-clamp-2 text-[13px] font-medium text-foreground">
                        {item.title}
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        {item.channelTitle}
                      </p>
                      {item.description && (
                        <p className="line-clamp-2 text-[11px] text-muted-foreground/80">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 border-t border-border p-2.5">
                    <Button
                      size="sm"
                      className="h-7 flex-1 text-xs"
                      onClick={() =>
                        saveVideoRecord(item, {
                          category: searchCategory,
                          openPlayer: true,
                        })
                      }
                    >
                      <Play className="h-3 w-3" /> Watch
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() =>
                        saveVideoRecord(item, { category: searchCategory })
                      }
                    >
                      <Bookmark className="h-3 w-3" /> Save
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() =>
                        saveVideoRecord(item, {
                          category: searchCategory,
                          watchLater: true,
                        })
                      }
                    >
                      <Clock className="h-3 w-3" /> Later
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 3. Collections, Playlists & Custom Categories */}
        <TabsContent value="playlists" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-medium">Personal Collections & Playlists</h3>
              <p className="text-xs text-muted-foreground">
                Group saved videos or embed full YouTube playlists.
              </p>
            </div>
            <Button size="sm" onClick={() => setPlaylistOpen(true)}>
              <FolderPlus className="h-4 w-4" /> New Collection
            </Button>
          </div>

          {playlists.length === 0 ? (
            <EmptyState
              icon={ListVideo}
              title="No collections or playlists yet"
              description="Create a personal learning collection or embed a YouTube playlist URL."
              action={
                <Button size="sm" onClick={() => setPlaylistOpen(true)}>
                  <Plus className="h-4 w-4" /> Create Collection
                </Button>
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {playlists.map((pl) => {
                const count = videos.filter((v) => v.playlist_id === pl.id).length;
                return (
                  <Card key={pl.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle>{pl.title}</CardTitle>
                          <CardDescription>{pl.category}</CardDescription>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() => handleDeletePlaylist(pl.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {pl.description && (
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {pl.description}
                        </p>
                      )}
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-muted-foreground">
                          {count} saved video{count === 1 ? "" : "s"}
                        </span>
                        {pl.youtube_playlist_id && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => {
                              setActiveVideo(null);
                              setActivePlaylistEmbed(pl);
                            }}
                          >
                            <Play className="h-3 w-3" /> Play Playlist
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Custom Category Manager */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Categories</CardTitle>
              <CardDescription>
                Default learning tracks plus your custom categories
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {allCategories.map((c) => (
                  <Badge key={c} variant="outline">
                    {c}
                  </Badge>
                ))}
              </div>
              <form onSubmit={handleAddCategory} className="flex max-w-sm gap-2">
                <Input
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Add custom category..."
                  className="h-8 text-xs"
                />
                <Button type="submit" variant="outline" size="sm" className="h-8 text-xs">
                  Add
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. Weekly Learning Targets */}
        <TabsContent value="targets" className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-medium">Weekly Learning Targets</h3>
              <p className="text-xs text-muted-foreground">
                Progress updates automatically from unique completed videos (never double-counted).
              </p>
            </div>
            <Button size="sm" onClick={() => setGoalOpen(true)}>
              <Plus className="h-4 w-4" /> New Target
            </Button>
          </div>

          {goals.length === 0 ? (
            <EmptyState
              icon={Target}
              title="No weekly learning targets"
              description="Commit to completing a target number of educational videos this week."
              action={
                <Button size="sm" onClick={() => setGoalOpen(true)}>
                  <Plus className="h-4 w-4" /> Create Weekly Target
                </Button>
              }
            />
          ) : (
            <div className="surface-card divide-y divide-border rounded-md border border-border bg-card">
              {goals.map((g) => {
                const prog = computeWeeklyLearningGoalProgress(g, history);
                return (
                  <div key={g.id} className="space-y-2 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-medium">{g.title}</span>
                        <Badge variant="outline">{g.category}</Badge>
                        {prog.percent >= 100 && <Badge variant="success">Achieved</Badge>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">
                          {prog.completedCount}/{prog.target} ({prog.percent}%)
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() => handleDeleteGoal(g.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <Progress value={prog.percent} className="h-1.5" />
                    <p className="font-mono text-[10px] text-muted-foreground">
                      Week: {g.week_start} → {g.week_end}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* 5. Learning History */}
        <TabsContent value="history">
          {history.length === 0 ? (
            <EmptyState
              icon={History}
              title="No completed learning videos yet"
              description="Mark any saved video as completed or finish watching it to log learning history and boost your Discipline Score."
            />
          ) : (
            <div className="surface-card divide-y divide-border rounded-md border border-border bg-card">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{item.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.channel_title || "YouTube"} · {item.category}
                        {item.duration_minutes > 0 ? ` · ${item.duration_minutes}m` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {item.habit_synced && (
                      <Badge variant="outline">Habit & Discipline Synced</Badge>
                    )}
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {format(new Date(item.completed_at), "MMM d, yyyy")}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Embed Video / Playlist URL Dialog */}
      <Dialog open={addUrlOpen} onOpenChange={setAddUrlOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Embed YouTube Video or Playlist</DialogTitle>
            <DialogDescription>
              Paste any YouTube watch URL, short link, video ID, or playlist URL.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddByUrl} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="yt-url">YouTube URL or ID</Label>
              <Input
                id="yt-url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... or playlist?list=..."
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={urlCategory} onValueChange={setUrlCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allCategories.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Collection (optional)</Label>
                <Select value={urlPlaylistId} onValueChange={setUrlPlaylistId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No collection</SelectItem>
                    {playlists.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={urlWatchLater}
                onChange={(e) => setUrlWatchLater(e.target.checked)}
              />
              <span>Add to Watch Later queue</span>
            </label>

            {!isGoogleOAuthConfigured && (
              <p className="text-[11px] text-muted-foreground">
                Tip: Add <code className="font-mono">VITE_GOOGLE_CLIENT_ID</code> in <code className="font-mono">.env</code> to connect your YouTube channel via Google OAuth 2.0.
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddUrlOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={addingUrl}>
                {addingUrl ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save & Embed"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Collection / Playlist Dialog */}
      <Dialog open={playlistOpen} onOpenChange={setPlaylistOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Learning Collection</DialogTitle>
            <DialogDescription>
              Create a personal collection or attach a public YouTube playlist URL.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePlaylist} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Collection Name</Label>
              <Input
                value={plTitle}
                onChange={(e) => setPlTitle(e.target.value)}
                placeholder="System Design Deep Dive"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={plCategory} onValueChange={setPlCategory}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {allCategories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>YouTube Playlist URL or ID (optional)</Label>
              <Input
                value={plYoutubeUrl}
                onChange={(e) => setPlYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/playlist?list=PL..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={2}
                value={plDesc}
                onChange={(e) => setPlDesc(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPlaylistOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingPlaylist}>
                {savingPlaylist ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Create Collection"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Weekly Learning Target Dialog */}
      <Dialog open={goalOpen} onOpenChange={setGoalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set Weekly Learning Target</DialogTitle>
            <DialogDescription>
              Week of {weekStartISO} → {weekEndISO}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateGoal} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Target Title</Label>
              <Input
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="Complete 5 AI engineering lectures"
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Category Filter</Label>
                <Select value={goalCategory} onValueChange={setGoalCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All categories</SelectItem>
                    {allCategories.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Target Videos</Label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setGoalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingGoal}>
                {savingGoal ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Target"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
