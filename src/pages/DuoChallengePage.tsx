import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  Shield,
  Swords,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { daysBetweenISO, toISODate } from "@/lib/date";
import {
  buildDuoLeaderboard,
  buildParticipantSummary,
  ensureDuoPublicProfile,
  evaluateDuoAchievements,
  fetchAllDuoFeed,
  fetchAuditLogsForChallenge,
  fetchFriendships,
  fetchOrCreateDuoNotificationPrefs,
  fetchOrCreateDuoPrivacySettings,
  fetchPublicProfilesByIds,
  fetchUserDuoNotifications,
  respondToChallengeInvite,
  syncDuoDailySnapshot,
} from "@/lib/duo";
import type {
  DuoAchievement,
  DuoActivityFeedItem,
  DuoChallenge,
  DuoCheckinAuditLog,
  DuoDailyActivitySnapshot,
  DuoDailyCheckin,
  DuoFeedReaction,
  DuoFriendship,
  DuoNotification,
  DuoNotificationPreferences,
  DuoPrivacySettings,
  DuoPublicProfile,
  DuoUserAchievement,
} from "@/types/database";
import { PageHeader } from "@/components/layout/PageHeader";
import { DuoFriendsPanel } from "@/components/duo/DuoFriendsPanel";
import { DuoChallengeBuilderModal } from "@/components/duo/DuoChallengeBuilderModal";
import { DuoSideBySidePanel } from "@/components/duo/DuoSideBySidePanel";
import { DuoCheckinAndAuditPanel } from "@/components/duo/DuoCheckinAndAuditPanel";
import { DuoComparisonAndCalendarPanel } from "@/components/duo/DuoComparisonAndCalendarPanel";
import { DuoFeedReportAndSettingsPanel } from "@/components/duo/DuoFeedReportAndSettingsPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

type DuoTab =
  | "dashboard"
  | "checkin"
  | "compare"
  | "feed"
  | "friends"
  | "settings";

export function DuoChallengePage() {
  const { user, profile } = useAuth();
  const todayISO = toISODate();
  const displayName =
    profile?.full_name || user?.email?.split("@")[0] || "Builder";

  const [tab, setTab] = useState<DuoTab>("dashboard");
  const [loading, setLoading] = useState(true);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [invitePartnerId, setInvitePartnerId] = useState<string | null>(null);

  const [myPublicProfile, setMyPublicProfile] =
    useState<DuoPublicProfile | null>(null);
  const [friendships, setFriendships] = useState<DuoFriendship[]>([]);
  const [profilesMap, setProfilesMap] = useState<
    Record<string, DuoPublicProfile>
  >({});
  const [challenges, setChallenges] = useState<DuoChallenge[]>([]);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string>("");
  const [checkins, setCheckins] = useState<DuoDailyCheckin[]>([]);
  const [snapshots, setSnapshots] = useState<DuoDailyActivitySnapshot[]>([]);
  const [auditLogs, setAuditLogs] = useState<DuoCheckinAuditLog[]>([]);
  const [feedItems, setFeedItems] = useState<DuoActivityFeedItem[]>([]);
  const [reactions, setReactions] = useState<DuoFeedReaction[]>([]);
  const [achievements, setAchievements] = useState<DuoAchievement[]>([]);
  const [userAchievements, setUserAchievements] = useState<
    DuoUserAchievement[]
  >([]);
  const [privacySettings, setPrivacySettings] =
    useState<DuoPrivacySettings | null>(null);
  const [friendPrivacy, setFriendPrivacy] = useState<DuoPrivacySettings | null>(
    null
  );
  const [notificationPrefs, setNotificationPrefs] =
    useState<DuoNotificationPreferences | null>(null);
  const [notifications, setNotifications] = useState<DuoNotification[]>([]);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);

    const [pub, fList, myPriv, myNotifPrefs] = await Promise.all([
      ensureDuoPublicProfile({
        userId: user.id,
        displayName,
        avatarUrl: profile?.avatar_url || null,
        pncUsername: profile?.pnc_username ?? null,
      }),
      fetchFriendships(user.id),
      fetchOrCreateDuoPrivacySettings(user.id),
      fetchOrCreateDuoNotificationPrefs(user.id),
    ]);

    await syncDuoDailySnapshot(user.id, todayISO);

    const relatedIds = new Set<string>([user.id]);
    for (const f of fList) {
      relatedIds.add(f.requester_id);
      relatedIds.add(f.recipient_id);
    }

    const [
      chalRes,
      ckRes,
      snapRes,
      feedList,
      reactRes,
      achRes,
      uaRes,
      notifList,
    ] = await Promise.all([
      supabase
        .from("duo_challenges")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase.from("duo_daily_checkins").select("*"),
      supabase.from("duo_daily_activity_snapshots").select("*"),
      fetchAllDuoFeed(user.id),
      supabase.from("duo_feed_reactions").select("*"),
      supabase
        .from("duo_achievements")
        .select("*")
        .order("sort_order", { ascending: true }),
      supabase.from("duo_user_achievements").select("*").eq("user_id", user.id),
      fetchUserDuoNotifications(user.id),
    ]);

    const userChallenges = ((chalRes.data || []) as DuoChallenge[]).filter(
      (c) => c.creator_id === user.id || c.partner_id === user.id
    );
    for (const c of userChallenges) {
      relatedIds.add(c.creator_id);
      relatedIds.add(c.partner_id);
    }

    const pMap = await fetchPublicProfilesByIds(Array.from(relatedIds));

    setMyPublicProfile(pub);
    setFriendships(fList);
    setProfilesMap(pMap);
    setChallenges(userChallenges);
    setCheckins((ckRes.data || []) as DuoDailyCheckin[]);
    setSnapshots((snapRes.data || []) as DuoDailyActivitySnapshot[]);
    setFeedItems(feedList);
    setReactions((reactRes.data || []) as DuoFeedReaction[]);
    setAchievements((achRes.data || []) as DuoAchievement[]);
    setUserAchievements((uaRes.data || []) as DuoUserAchievement[]);
    setPrivacySettings(myPriv);
    setNotificationPrefs(myNotifPrefs);
    setNotifications(notifList);

    const activeFirst =
      userChallenges.find((c) => c.status === "active") ||
      userChallenges.find((c) => c.status === "completed") ||
      userChallenges[0];
    setSelectedChallengeId((prev) =>
      prev && userChallenges.some((c) => c.id === prev)
        ? prev
        : activeFirst?.id || ""
    );

    await evaluateDuoAchievements(user.id);
    setLoading(false);
  }, [user, displayName, profile?.avatar_url, profile?.pnc_username, todayISO]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeChallenge = useMemo(
    () => challenges.find((c) => c.id === selectedChallengeId) || null,
    [challenges, selectedChallengeId]
  );

  const friendId = useMemo(() => {
    if (!activeChallenge || !user) return null;
    return activeChallenge.creator_id === user.id
      ? activeChallenge.partner_id
      : activeChallenge.creator_id;
  }, [activeChallenge, user]);

  useEffect(() => {
    if (!activeChallenge || !friendId) {
      setAuditLogs([]);
      setFriendPrivacy(null);
      return;
    }
    let active = true;
    Promise.all([
      fetchAuditLogsForChallenge(activeChallenge.id),
      supabase
        .from("duo_privacy_settings")
        .select("*")
        .eq("user_id", friendId)
        .maybeSingle(),
    ]).then(([logs, privRes]) => {
      if (!active) return;
      setAuditLogs(logs);
      setFriendPrivacy((privRes.data as DuoPrivacySettings | null) ?? null);
    });
    return () => {
      active = false;
    };
  }, [activeChallenge, friendId]);

  const connectedFriends = useMemo(() => {
    if (!user) return [];
    return friendships
      .filter((f) => f.status === "accepted")
      .map((f) => {
        const fid = f.requester_id === user.id ? f.recipient_id : f.requester_id;
        return profilesMap[fid];
      })
      .filter((p): p is DuoPublicProfile => Boolean(p));
  }, [friendships, profilesMap, user]);

  const incomingChallengeInvites = useMemo(() => {
    if (!user) return [];
    return challenges.filter(
      (c) =>
        c.status === "pending_acceptance" &&
        c.partner_id === user.id &&
        !c.partner_accepted
    );
  }, [challenges, user]);

  const mySummary = useMemo(() => {
    if (!user || !activeChallenge) return null;
    return buildParticipantSummary({
      userId: user.id,
      challenge: activeChallenge,
      snapshots,
      checkins,
      privacy: privacySettings,
      isSelf: true,
    });
  }, [user, activeChallenge, snapshots, checkins, privacySettings]);

  const friendSummary = useMemo(() => {
    if (!friendId || !activeChallenge) return null;
    return buildParticipantSummary({
      userId: friendId,
      challenge: activeChallenge,
      snapshots,
      checkins,
      privacy: friendPrivacy,
      isSelf: false,
    });
  }, [friendId, activeChallenge, snapshots, checkins, friendPrivacy]);

  const leaderboard = useMemo(() => {
    if (!mySummary || !friendSummary) return null;
    return buildDuoLeaderboard(mySummary, friendSummary);
  }, [mySummary, friendSummary]);

  const myTodayCheckin = useMemo(() => {
    if (!user || !activeChallenge) return null;
    return (
      checkins.find(
        (c) =>
          c.challenge_id === activeChallenge.id &&
          c.user_id === user.id &&
          c.checkin_date === todayISO
      ) || null
    );
  }, [checkins, activeChallenge, user, todayISO]);

  const friendTodayCheckin = useMemo(() => {
    if (!friendId || !activeChallenge) return null;
    return (
      checkins.find(
        (c) =>
          c.challenge_id === activeChallenge.id &&
          c.user_id === friendId &&
          c.checkin_date === todayISO
      ) || null
    );
  }, [checkins, activeChallenge, friendId, todayISO]);

  const daysRemaining = useMemo(() => {
    if (!activeChallenge) return 0;
    if (todayISO > activeChallenge.end_date) return 0;
    const base =
      todayISO < activeChallenge.start_date
        ? activeChallenge.duration_days
        : daysBetweenISO(todayISO, activeChallenge.end_date) + 1;
    return Math.max(0, base);
  }, [activeChallenge, todayISO]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleRespondInvite = async (ch: DuoChallenge, accept: boolean) => {
    if (!user) return;
    const { error } = await respondToChallengeInvite({
      challenge: ch,
      responderId: user.id,
      responderName: displayName,
      accept,
    });
    if (error) {
      toast.error(error);
      return;
    }
    toast.success(accept ? "Duo Challenge activated!" : "Challenge declined.");
    await loadAll();
  };

  if (loading && !myPublicProfile) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="DUO CHALLENGE"
        description="Compete Together. Grow Together."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setTab("settings")}
              className="h-8 border-violet-500/30 text-xs"
            >
              <Bell className="mr-1.5 h-3.5 w-3.5 text-violet-400" />
              Alerts
              {unreadNotificationsCount > 0 && (
                <Badge className="ml-1.5 h-4 bg-violet-600 px-1.5 font-mono text-[10px] text-white">
                  {unreadNotificationsCount}
                </Badge>
              )}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setTab("friends")}
              className="h-8 text-xs"
            >
              <Users className="mr-1.5 h-3.5 w-3.5" />
              Friends ({connectedFriends.length})
            </Button>
            <Button
              size="sm"
              onClick={() => {
                if (connectedFriends.length === 0) {
                  setTab("friends");
                  toast.info("Connect with a friend first to start a Duo Challenge.");
                  return;
                }
                setInvitePartnerId(connectedFriends[0].user_id);
                setBuilderOpen(true);
              }}
              className="h-8 bg-violet-600 text-xs text-white hover:bg-violet-500"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Challenge
            </Button>
          </div>
        }
      />

      {/* Incoming Pending Challenge Invitations */}
      {incomingChallengeInvites.length > 0 && (
        <div className="space-y-2">
          {incomingChallengeInvites.map((inv) => {
            const creator = profilesMap[inv.creator_id];
            return (
              <Card
                key={inv.id}
                className="border-violet-400/50 bg-violet-950/25"
              >
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Challenge Invite: {inv.title}
                    </p>
                    <p className="text-[11px] text-violet-200/80">
                      From {creator?.display_name || "Friend"} · {inv.category} ·{" "}
                      {inv.duration_days} days ({inv.start_date} → {inv.end_date})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleRespondInvite(inv, true)}
                      className="h-7 bg-emerald-600 text-xs text-white hover:bg-emerald-500"
                    >
                      <Check className="mr-1 h-3.5 w-3.5" />
                      Accept Challenge
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleRespondInvite(inv, false)}
                      className="h-7 text-xs text-rose-300 hover:bg-rose-500/15"
                    >
                      <X className="mr-1 h-3.5 w-3.5" />
                      Decline
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "dashboard", label: "Dashboard", icon: Swords },
              { id: "checkin", label: "Daily Check-In", icon: CheckCircle2 },
              { id: "compare", label: "Compare & Calendar", icon: CalendarDays },
              { id: "feed", label: "Feed & Reports", icon: Activity },
              { id: "friends", label: "Friends", icon: Users },
              { id: "settings", label: "Privacy & Alerts", icon: Shield },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  tab === item.id
                    ? "bg-violet-600 text-white"
                    : "border border-border bg-secondary/40 text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {challenges.length > 0 && (
          <Select value={selectedChallengeId} onValueChange={setSelectedChallengeId}>
            <SelectTrigger className="h-8 w-64 text-xs">
              <SelectValue placeholder="Select challenge" />
            </SelectTrigger>
            <SelectContent>
              {challenges.map((ch) => (
                <SelectItem key={ch.id} value={ch.id}>
                  {ch.title} ({ch.status.replace("_", " ")})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Active Challenge Summary Strip */}
      {activeChallenge &&
        mySummary &&
        friendSummary &&
        tab !== "friends" &&
        tab !== "settings" && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Card className="border-violet-500/25 bg-card/80">
              <CardContent className="p-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Challenge
                </p>
                <p className="mt-1 truncate text-xs font-semibold">
                  {activeChallenge.title}
                </p>
                <p className="font-mono text-[10px] text-violet-300">
                  {activeChallenge.category} · {activeChallenge.status.replace("_", " ")}
                </p>
              </CardContent>
            </Card>

            <Card className="border-violet-500/25 bg-card/80">
              <CardContent className="p-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Timeline
                </p>
                <p className="mt-1 font-mono text-xs font-semibold">
                  {activeChallenge.start_date}
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">
                  Ends {activeChallenge.end_date} · {daysRemaining}d left
                </p>
              </CardContent>
            </Card>

            <Card className="border-violet-500/25 bg-card/80">
              <CardContent className="p-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  My Progress
                </p>
                <p className="mt-1 font-mono text-base font-bold text-violet-300">
                  {mySummary.completionPct}%
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">
                  Score {mySummary.latestDisciplineScore}/100
                </p>
              </CardContent>
            </Card>

            <Card className="border-sky-500/25 bg-card/80">
              <CardContent className="p-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Friend Progress
                </p>
                <p className="mt-1 font-mono text-base font-bold text-sky-300">
                  {friendSummary.completionPct}%
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">
                  Score{" "}
                  {friendSummary.visible.disciplineScore
                    ? `${friendSummary.latestDisciplineScore}/100`
                    : "Private"}
                </p>
              </CardContent>
            </Card>

            <Card className="border-violet-500/25 bg-card/80">
              <CardContent className="p-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Position
                </p>
                <p className="mt-1 font-mono text-base font-bold text-foreground">
                  {leaderboard?.isTie
                    ? "TIED"
                    : leaderboard?.myRank === 1
                      ? "#1 LEADING"
                      : "#2 CHASING"}
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">
                  {mySummary.totalPoints} vs {friendSummary.totalPoints} pts
                </p>
              </CardContent>
            </Card>
          </div>
        )}

      {/* Tab Content */}
      {tab === "friends" && user && (
        <DuoFriendsPanel
          currentUserId={user.id}
          currentDisplayName={displayName}
          myPublicProfile={myPublicProfile}
          friendships={friendships}
          profilesMap={profilesMap}
          onRefresh={loadAll}
          onInviteFriendToChallenge={(fid) => {
            setInvitePartnerId(fid);
            setBuilderOpen(true);
          }}
        />
      )}

      {tab === "settings" && user && (
        <DuoFeedReportAndSettingsPanel
          mode="settings"
          userId={user.id}
          challenge={activeChallenge}
          myProfile={myPublicProfile}
          friendProfile={friendId ? profilesMap[friendId] || null : null}
          mySummary={mySummary}
          friendSummary={friendSummary}
          feedItems={feedItems}
          reactions={reactions}
          achievements={achievements}
          userAchievements={userAchievements}
          privacySettings={privacySettings}
          notificationPrefs={notificationPrefs}
          notifications={notifications}
          onRefresh={loadAll}
        />
      )}

      {(tab === "dashboard" ||
        tab === "checkin" ||
        tab === "compare" ||
        tab === "feed") &&
        (!activeChallenge || !mySummary || !friendSummary || !leaderboard ? (
          <Card className="border-dashed border-violet-500/35">
            <CardContent className="space-y-3 py-10 text-center">
              <Swords className="mx-auto h-8 w-8 text-violet-400" />
              <h3 className="text-sm font-semibold">No Duo Challenge Selected</h3>
              <p className="mx-auto max-w-md text-xs text-muted-foreground">
                Connect with a friend using your unique PNC invite code or username, then launch a 21-day, 30-day, 90-day, or custom challenge together.
              </p>
              <div className="flex justify-center gap-2 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setTab("friends")}
                >
                  Connect a Friend
                </Button>
                {connectedFriends.length > 0 && (
                  <Button
                    size="sm"
                    onClick={() => setBuilderOpen(true)}
                    className="bg-violet-600 text-white hover:bg-violet-500"
                  >
                    Create Duo Challenge
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ) : tab === "dashboard" ? (
          <DuoSideBySidePanel
            challenge={activeChallenge}
            myProfile={myPublicProfile}
            friendProfile={friendId ? profilesMap[friendId] || null : null}
            mySummary={mySummary}
            friendSummary={friendSummary}
            leaderboard={leaderboard}
            myTodayCheckin={myTodayCheckin}
            friendTodayCheckin={friendTodayCheckin}
          />
        ) : tab === "checkin" && user ? (
          <DuoCheckinAndAuditPanel
            challenge={activeChallenge}
            todayISO={todayISO}
            userId={user.id}
            userName={displayName}
            friendProfile={friendId ? profilesMap[friendId] || null : null}
            myTodayCheckin={myTodayCheckin}
            friendTodayCheckin={friendTodayCheckin}
            friendCheckinsVisible={friendPrivacy?.share_checkins ?? true}
            auditLogs={auditLogs}
            onRefresh={loadAll}
          />
        ) : tab === "compare" && user && friendId ? (
          <DuoComparisonAndCalendarPanel
            challenge={activeChallenge}
            todayISO={todayISO}
            myId={user.id}
            friendId={friendId}
            myProfile={myPublicProfile}
            friendProfile={friendId ? profilesMap[friendId] || null : null}
            snapshots={snapshots}
            checkins={checkins}
            myPrivacy={privacySettings}
            friendPrivacy={friendPrivacy}
          />
        ) : (
          user && (
            <DuoFeedReportAndSettingsPanel
              mode="feed"
              userId={user.id}
              challenge={activeChallenge}
              myProfile={myPublicProfile}
              friendProfile={friendId ? profilesMap[friendId] || null : null}
              mySummary={mySummary}
              friendSummary={friendSummary}
              feedItems={feedItems}
              reactions={reactions}
              achievements={achievements}
              userAchievements={userAchievements}
              privacySettings={privacySettings}
              notificationPrefs={notificationPrefs}
              notifications={notifications}
              onRefresh={loadAll}
            />
          )
        ))}

      {user && (
        <DuoChallengeBuilderModal
          open={builderOpen}
          onOpenChange={setBuilderOpen}
          creatorId={user.id}
          creatorName={displayName}
          connectedFriends={connectedFriends}
          initialPartnerId={invitePartnerId}
          onCreated={loadAll}
        />
      )}
    </div>
  );
}
