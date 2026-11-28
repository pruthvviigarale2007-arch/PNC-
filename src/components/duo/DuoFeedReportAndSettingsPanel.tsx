import { useMemo } from "react";
import {
  Activity,
  Award,
  Bell,
  CheckCheck,
  Download,
  FileCheck2,
  Lock,
  Shield,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import type {
  DuoAchievement,
  DuoActivityFeedItem,
  DuoChallenge,
  DuoFeedReaction,
  DuoNotification,
  DuoNotificationPreferences,
  DuoPrivacySettings,
  DuoPublicProfile,
  DuoReactionEmoji,
  DuoUserAchievement,
} from "@/types/database";
import {
  buildChallengeCompletionReport,
  completeDuoChallenge,
  formatCompletionReportMarkdown,
  toggleFeedReaction,
  updateDuoNotificationPrefs,
  updateDuoPrivacySettings,
  type ParticipantChallengeSummary,
} from "@/lib/duo";
import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

const REACTION_EMOJIS: DuoReactionEmoji[] = ["🔥", "👏", "💪", "🏆"];

interface DuoFeedReportAndSettingsPanelProps {
  mode: "feed" | "settings";
  userId: string;
  challenge: DuoChallenge | null;
  myProfile: DuoPublicProfile | null;
  friendProfile: DuoPublicProfile | null;
  mySummary: ParticipantChallengeSummary | null;
  friendSummary: ParticipantChallengeSummary | null;
  feedItems: DuoActivityFeedItem[];
  reactions: DuoFeedReaction[];
  achievements: DuoAchievement[];
  userAchievements: DuoUserAchievement[];
  privacySettings: DuoPrivacySettings | null;
  notificationPrefs: DuoNotificationPreferences | null;
  notifications: DuoNotification[];
  onRefresh: () => Promise<void>;
}

export function DuoFeedReportAndSettingsPanel({
  mode,
  userId,
  challenge,
  myProfile,
  friendProfile,
  mySummary,
  friendSummary,
  feedItems,
  reactions,
  achievements,
  userAchievements,
  privacySettings,
  notificationPrefs,
  notifications,
  onRefresh,
}: DuoFeedReportAndSettingsPanelProps) {
  const unlockedIds = useMemo(
    () => new Set(userAchievements.map((u) => u.achievement_id)),
    [userAchievements]
  );

  const unlockedAchObjects = useMemo(
    () => achievements.filter((a) => unlockedIds.has(a.id)),
    [achievements, unlockedIds]
  );

  const report = useMemo(() => {
    if (!challenge || !mySummary || !friendSummary) return null;
    return buildChallengeCompletionReport({
      challenge,
      myName: myProfile?.display_name || "You",
      friendName: friendProfile?.display_name || "Friend",
      mySummary,
      friendSummary,
      sharedAchievements: unlockedAchObjects,
    });
  }, [challenge, myProfile, friendProfile, mySummary, friendSummary, unlockedAchObjects]);

  const handleReaction = async (feedId: string, emoji: DuoReactionEmoji) => {
    await toggleFeedReaction({ feedId, userId, emoji });
    await onRefresh();
  };

  const handleCompleteChallenge = async () => {
    if (!challenge) return;
    const { error } = await completeDuoChallenge(challenge);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success("Challenge marked completed! Completion report ready.");
    await onRefresh();
  };

  const handleDownloadReport = () => {
    if (!report) return;
    const md = formatCompletionReportMarkdown(report);
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pnc-duo-report-${report.challenge.start_date}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded Duo Challenge Completion Report.");
  };

  const handlePrivacyToggle = async (
    key: keyof Omit<DuoPrivacySettings, "id" | "user_id" | "updated_at">,
    val: boolean
  ) => {
    await updateDuoPrivacySettings(userId, { [key]: val });
    toast.success("Privacy sharing setting updated.");
    await onRefresh();
  };

  const handleNotifPrefToggle = async (
    key: keyof Omit<DuoNotificationPreferences, "id" | "user_id" | "updated_at">,
    val: boolean
  ) => {
    await updateDuoNotificationPrefs(userId, { [key]: val });
    toast.success("Notification preference saved.");
    await onRefresh();
  };

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    for (const n of unread) {
      await supabase.from("duo_notifications").update({ read: true }).eq("id", n.id);
    }
    toast.success("All Duo notifications marked read.");
    await onRefresh();
  };

  if (mode === "settings") {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Privacy & Permissions */}
          <Card className="border-violet-500/30">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Shield className="h-4 w-4 text-violet-400" />
                Privacy &amp; Sharing Permissions
              </CardTitle>
              <CardDescription className="text-xs">
                Private journal entries, financial records, sticky notes, and passwords are NEVER shared. Control your Duo metrics below:
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {(
                [
                  { key: "share_discipline_score", label: "Discipline Score" },
                  { key: "share_habits", label: "Habit completion status" },
                  { key: "share_workouts", label: "Workout completion" },
                  { key: "share_goals", label: "Goal & 90-day progress" },
                  { key: "share_checkins", label: "Challenge check-ins & reflections" },
                  { key: "share_streak", label: "Current streak" },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-md border border-border bg-secondary/30 px-3 py-2"
                >
                  <Label className="flex items-center gap-2 text-xs">
                    <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                    {item.label}
                  </Label>
                  <Switch
                    checked={privacySettings?.[item.key] ?? true}
                    onCheckedChange={(v) => handlePrivacyToggle(item.key, v)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Notification Preferences */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Bell className="h-4 w-4 text-violet-400" />
                Duo Notification Preferences
              </CardTitle>
              <CardDescription className="text-xs">
                Choose which friend &amp; challenge alerts appear in your Duo inbox.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {(
                [
                  { key: "friend_requests", label: "Friend requests" },
                  { key: "challenge_invitations", label: "Challenge invitations" },
                  { key: "challenge_acceptance", label: "Challenge & request acceptance" },
                  { key: "daily_checkin_reminders", label: "Daily check-in reminders" },
                  { key: "friend_target_completed", label: "Friend completing daily targets" },
                  { key: "new_achievements", label: "New Duo achievements" },
                  { key: "challenge_completion", label: "Challenge completion" },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-md border border-border bg-secondary/30 px-3 py-2"
                >
                  <Label className="text-xs">{item.label}</Label>
                  <Switch
                    checked={notificationPrefs?.[item.key] ?? true}
                    onCheckedChange={(v) => handleNotifPrefToggle(item.key, v)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Notifications Inbox */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">
                In-App Duo Notifications ({notifications.length})
              </CardTitle>
              {notifications.some((n) => !n.read) && (
                <Button size="sm" variant="ghost" onClick={handleMarkAllRead} className="h-7 text-xs">
                  <CheckCheck className="mr-1.5 h-3.5 w-3.5" />
                  Mark all read
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {notifications.length === 0 ? (
              <p className="text-xs text-muted-foreground">No notifications yet.</p>
            ) : (
              <div className="space-y-2">
                {notifications.slice(0, 15).map((n) => (
                  <div
                    key={n.id}
                    className={`flex items-start justify-between gap-2 rounded-md border px-3 py-2.5 text-xs ${
                      n.read
                        ? "border-border bg-secondary/20 text-muted-foreground"
                        : "border-violet-500/40 bg-violet-500/10 text-foreground"
                    }`}
                  >
                    <div>
                      <p className="font-semibold">{n.title}</p>
                      <p className="mt-0.5 text-[11px]">{n.body}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[10px]">
                      {n.created_at.slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Shared Friend Activity Feed */}
        <Card className="lg:col-span-6">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Activity className="h-4 w-4 text-violet-400" />
              Friend Activity Feed
            </CardTitle>
            <CardDescription className="text-xs">
              Celebrate milestones together with encouragement reactions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {feedItems.length === 0 ? (
              <div className="rounded-md border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                Complete today&apos;s targets or finish a workout in a Duo Challenge to see shared activity highlights.
              </div>
            ) : (
              <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
                {feedItems.slice(0, 20).map((item) => {
                  const itemReactions = reactions.filter((r) => r.feed_id === item.id);
                  return (
                    <div
                      key={item.id}
                      className="space-y-2 rounded-md border border-border bg-secondary/30 p-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium text-foreground">{item.message}</p>
                        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                          {item.created_at.slice(0, 10)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {REACTION_EMOJIS.map((emoji) => {
                          const count = itemReactions.filter((r) => r.emoji === emoji).length;
                          const reacted = itemReactions.some(
                            (r) => r.emoji === emoji && r.user_id === userId
                          );
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => handleReaction(item.id, emoji)}
                              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] transition-colors ${
                                reacted
                                  ? "border-violet-400 bg-violet-500/20 text-white"
                                  : "border-border bg-background/40 text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <span>{emoji}</span>
                              {count > 0 && <span className="font-mono">{count}</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Duo Achievements */}
        <Card className="lg:col-span-6">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Award className="h-4 w-4 text-violet-400" />
              Duo Challenge Achievements ({unlockedIds.size}/{achievements.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Unlocked only when verified Duo Challenge requirements are satisfied.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {achievements.map((ach) => {
              const unlocked = unlockedIds.has(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-xs ${
                    unlocked
                      ? "border-violet-400/50 bg-violet-500/15"
                      : "border-border bg-secondary/25 opacity-75"
                  }`}
                >
                  <div>
                    <p className="font-semibold text-foreground">{ach.title}</p>
                    <p className="text-[11px] text-muted-foreground">{ach.description}</p>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      unlocked
                        ? "border-emerald-400/50 text-emerald-300 font-mono text-[10px]"
                        : "font-mono text-[10px]"
                    }
                  >
                    {unlocked ? "UNLOCKED" : "LOCKED"}
                  </Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Challenge Completion Report */}
      {report && (
        <Card className="border-violet-500/35 bg-gradient-to-br from-violet-950/30 via-card to-card">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <FileCheck2 className="h-4 w-4 text-violet-400" />
                  Challenge Completion Report
                </CardTitle>
                <CardDescription className="text-xs">
                  {challenge?.status === "completed"
                    ? "Official completed challenge summary"
                    : "Live report preview — finalize when the challenge period ends"}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                {challenge?.status === "active" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleCompleteChallenge}
                    className="h-8 border-violet-400/50 text-xs"
                  >
                    <Trophy className="mr-1.5 h-3.5 w-3.5 text-violet-400" />
                    Finalize Challenge
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={handleDownloadReport}
                  className="h-8 bg-violet-600 text-xs text-white hover:bg-violet-500"
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Download Summary
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-violet-500/30 bg-violet-500/10 px-3.5 py-2.5">
              <span className="font-medium">Outcome Status</span>
              <Badge className="bg-violet-600 font-mono text-xs text-white">
                {report.winnerLabel}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded border border-border bg-secondary/35 p-3">
                <p className="text-[11px] text-muted-foreground">Final Scores</p>
                <p className="mt-1 font-mono font-semibold">
                  {report.mySummary.totalPoints} vs {report.friendSummary.totalPoints}
                </p>
              </div>
              <div className="rounded border border-border bg-secondary/35 p-3">
                <p className="text-[11px] text-muted-foreground">Habit Consistency</p>
                <p className="mt-1 font-mono font-semibold">
                  {report.myHabitConsistencyPct}% vs {report.friendHabitConsistencyPct}%
                </p>
              </div>
              <div className="rounded border border-border bg-secondary/35 p-3">
                <p className="text-[11px] text-muted-foreground">Workout Consistency</p>
                <p className="mt-1 font-mono font-semibold">
                  {report.myWorkoutConsistencyPct}% vs {report.friendWorkoutConsistencyPct}%
                </p>
              </div>
              <div className="rounded border border-border bg-secondary/35 p-3">
                <p className="text-[11px] text-muted-foreground">Discipline Gain</p>
                <p className="mt-1 font-mono font-semibold">
                  {report.myDisciplineDelta >= 0 ? "+" : ""}
                  {report.myDisciplineDelta} vs{" "}
                  {report.friendDisciplineDelta >= 0 ? "+" : ""}
                  {report.friendDisciplineDelta}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
