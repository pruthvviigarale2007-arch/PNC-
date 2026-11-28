import { Crown, Dumbbell, Flame, Lock, Repeat, ShieldCheck, Target, Trophy } from "lucide-react";
import type {
  DuoChallenge,
  DuoDailyCheckin,
  DuoPublicProfile,
} from "@/types/database";
import type {
  LeaderboardComparisonResult,
  ParticipantChallengeSummary,
} from "@/lib/duo";
import { AchievementLevelBadge } from "@/components/profile/AchievementLevelBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface DuoSideBySidePanelProps {
  challenge: DuoChallenge;
  myProfile: DuoPublicProfile | null;
  friendProfile: DuoPublicProfile | null;
  mySummary: ParticipantChallengeSummary;
  friendSummary: ParticipantChallengeSummary;
  leaderboard: LeaderboardComparisonResult;
  myTodayCheckin: DuoDailyCheckin | null;
  friendTodayCheckin: DuoDailyCheckin | null;
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    completed: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
    partially_completed: "border-amber-500/40 bg-amber-500/15 text-amber-300",
    missed: "border-rose-500/40 bg-rose-500/15 text-rose-300",
    not_submitted: "border-slate-500/40 bg-slate-500/15 text-slate-300",
  };
  return (
    <Badge
      variant="outline"
      className={cn("font-mono text-[10px] uppercase", styles[status] || styles.not_submitted)}
    >
      {status.replace("_", " ")}
    </Badge>
  );
}

export function DuoSideBySidePanel({
  challenge,
  myProfile,
  friendProfile,
  mySummary,
  friendSummary,
  leaderboard,
  myTodayCheckin,
  friendTodayCheckin,
}: DuoSideBySidePanelProps) {
  const renderParticipantCard = (
    roleLabel: string,
    profile: DuoPublicProfile | null,
    summary: ParticipantChallengeSummary,
    todayCheckin: DuoDailyCheckin | null,
    rank: 1 | 2,
    accentClass: string
  ) => {
    const isRankOne = rank === 1 && !leaderboard.isTie;
    return (
      <Card className={cn("relative overflow-hidden border", accentClass)}>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-secondary text-sm font-semibold">
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.display_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (profile?.display_name || roleLabel)[0]?.toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <CardTitle className="truncate text-sm font-semibold">
                    {profile?.display_name || roleLabel}
                  </CardTitle>
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {roleLabel}
                  </Badge>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] text-muted-foreground">
                    @{profile?.pnc_username || "builder"}
                  </span>
                  {profile?.achievement_level && (
                    <AchievementLevelBadge level={profile.achievement_level} size="sm" />
                  )}
                </div>
              </div>
            </div>

            <div className="text-right">
              <Badge
                variant="outline"
                className={cn(
                  "font-mono text-[11px]",
                  isRankOne
                    ? "border-violet-400 bg-violet-500/20 text-violet-200"
                    : "border-border text-muted-foreground"
                )}
              >
                {leaderboard.isTie ? "TIED" : `#${rank}`}
              </Badge>
              <p className="mt-1 font-mono text-sm font-bold text-foreground tabular-nums">
                {summary.totalPoints} pts
              </p>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Challenge Completion Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Challenge Completion</span>
              <span className="font-mono font-semibold tabular-nums">
                {summary.completionPct}% ({summary.completedDays}/{challenge.duration_days}d)
              </span>
            </div>
            <Progress value={summary.completionPct} className="h-2" />
          </div>

          {/* Real DB Verified Metrics */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-md border border-border bg-secondary/35 p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-violet-400" />
                <span>Discipline Score</span>
              </div>
              {summary.visible.disciplineScore ? (
                <p className="mt-1 font-mono text-base font-semibold tabular-nums">
                  {summary.latestDisciplineScore}/100
                </p>
              ) : (
                <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Lock className="h-3 w-3" /> Private
                </p>
              )}
            </div>

            <div className="rounded-md border border-border bg-secondary/35 p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Flame className="h-3.5 w-3.5 text-amber-400" />
                <span>Current Streak</span>
              </div>
              {summary.visible.streak ? (
                <p className="mt-1 font-mono text-base font-semibold tabular-nums">
                  {summary.currentStreak} days
                </p>
              ) : (
                <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Lock className="h-3 w-3" /> Private
                </p>
              )}
            </div>

            <div className="rounded-md border border-border bg-secondary/35 p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Repeat className="h-3.5 w-3.5 text-emerald-400" />
                <span>Habits Completed</span>
              </div>
              {summary.visible.habits ? (
                <p className="mt-1 font-mono text-base font-semibold tabular-nums">
                  {summary.habitsCompletedTotal}
                </p>
              ) : (
                <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Lock className="h-3 w-3" /> Private
                </p>
              )}
            </div>

            <div className="rounded-md border border-border bg-secondary/35 p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Dumbbell className="h-3.5 w-3.5 text-sky-400" />
                <span>Workouts</span>
              </div>
              {summary.visible.workouts ? (
                <p className="mt-1 font-mono text-base font-semibold tabular-nums">
                  {summary.workoutsCompletedTotal}
                </p>
              ) : (
                <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Lock className="h-3 w-3" /> Private
                </p>
              )}
            </div>
          </div>

          {/* Goals & 90-Day Progress + Today Check-in */}
          <div className="space-y-2 rounded-md border border-border/80 bg-secondary/25 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <Target className="h-3.5 w-3.5 text-violet-400" />
                Weekly / Monthly Goals
              </span>
              {summary.visible.goals ? (
                <span className="font-mono text-[11px] text-foreground">
                  W: {summary.weeklyGoalsCompleted}/{summary.weeklyGoalsTotal} · M:{" "}
                  {summary.monthlyGoalsCompleted}/{summary.monthlyGoalsTotal}
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Lock className="h-3 w-3" /> Private
                </span>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">90-Day Challenge</span>
              {summary.visible.goals ? (
                <span className="font-mono text-[11px]">{summary.challenge90dPct}%</span>
              ) : (
                <span className="text-[11px] text-muted-foreground">Private</span>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-border/60 pt-2">
              <span className="text-muted-foreground">Today&apos;s Check-In</span>
              {summary.visible.checkins ? (
                <StatusPill status={todayCheckin?.status || "not_submitted"} />
              ) : (
                <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Lock className="h-3 w-3" /> Private
                </span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-4">
      {/* Live Leaderboard Banner */}
      <Card className="border-violet-500/35 bg-gradient-to-r from-violet-950/35 via-card to-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Trophy className="h-4 w-4 text-violet-400" />
                Live Duo Leaderboard
              </CardTitle>
              <CardDescription className="text-xs text-violet-200/80">
                {leaderboard.encouragementMessage}
              </CardDescription>
            </div>
            <Badge
              variant="outline"
              className="border-violet-400/50 bg-violet-500/15 font-mono text-[11px] text-violet-200"
            >
              {challenge.completion_criteria === "competitive"
                ? leaderboard.isTie
                  ? "Tied Match"
                  : `You are #${leaderboard.myRank}`
                : "Collaborative Mode"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-2">
            {[leaderboard.first, leaderboard.second].map((entry, idx) => {
              const isMe = entry.userId === mySummary.userId;
              const p = isMe ? myProfile : friendProfile;
              const pos = idx === 0 ? 1 : 2;
              return (
                <div
                  key={entry.userId}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-lg border px-3.5 py-3",
                    pos === 1 && !leaderboard.isTie
                      ? "border-violet-400/60 bg-violet-500/15"
                      : "border-border bg-secondary/35"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-md font-mono text-xs font-bold",
                        pos === 1 && !leaderboard.isTie
                          ? "bg-violet-500 text-white"
                          : "bg-secondary text-muted-foreground"
                      )}
                    >
                      {pos === 1 && !leaderboard.isTie ? (
                        <Crown className="h-4 w-4" />
                      ) : (
                        `#${pos}`
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-semibold">
                        {p?.display_name || (isMe ? "You" : "Friend")}
                        {isMe ? " (You)" : ""}
                      </p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        {entry.completionPct}% complete · {entry.completedDays} check-ins ·{" "}
                        {entry.visible.streak ? `${entry.currentStreak}d streak` : "streak private"}
                      </p>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <p className="text-sm font-bold text-foreground">{entry.totalPoints} pts</p>
                    <p className="text-[10px] text-muted-foreground">
                      Score {entry.visible.disciplineScore ? entry.latestDisciplineScore : "—"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Side-by-Side Comparison Cards */}
      <div className="grid gap-4 lg:grid-cols-2">
        {renderParticipantCard(
          "You",
          myProfile,
          mySummary,
          myTodayCheckin,
          leaderboard.myRank,
          "border-violet-500/40"
        )}
        {renderParticipantCard(
          "Friend",
          friendProfile,
          friendSummary,
          friendTodayCheckin,
          leaderboard.myRank === 1 ? 2 : 1,
          "border-sky-500/35"
        )}
      </div>
    </div>
  );
}
