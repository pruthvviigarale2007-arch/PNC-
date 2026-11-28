import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Crown,
  Dumbbell,
  Flag,
  Flame,
  ListChecks,
  Loader2,
  Lock,
  ShieldCheck,
  Target,
  Trophy,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { toISODate } from "@/lib/date";
import { calculateHabitStreaks } from "@/lib/discipline";
import { getAchievementProgress, type AchievementMetrics } from "@/lib/achievements";
import { recalculateDisciplineAndAchievements } from "@/lib/sync";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type {
  Achievement,
  HabitCompletion,
  NoZeroDay,
  UserAchievement,
} from "@/types/database";
import { cn } from "@/lib/utils";

const ICON_MAP: Record<string, LucideIcon> = {
  CheckCircle2,
  Flame,
  Zap,
  BookOpen,
  Dumbbell,
  Target,
  Flag,
  Trophy,
  ShieldCheck,
  ListChecks,
  Award,
  Crown,
};

export function AchievementsPage() {
  const { user } = useAuth();
  const todayISO = toISODate();

  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [userAchievements, setUserAchievements] = useState<UserAchievement[]>([]);
  const [metrics, setMetrics] = useState<AchievementMetrics>({
    habitCompletionsCount: 0,
    maxStreakDays: 0,
    journalEntriesCount: 0,
    workoutsCount: 0,
    weeklyGoalsCompleted: 0,
    monthlyGoalsCompleted: 0,
    challengesCompleted: 0,
    noZeroDaysCount: 0,
    tasksCompleted: 0,
    maxDisciplineScore: 0,
  });

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [aRes, uaRes, hcRes, jRes, wRes, gRes, cRes, nzdRes, tRes, dsRes] =
      await Promise.all([
        supabase.from("achievements").select("*").order("sort_order", { ascending: true }),
        supabase.from("user_achievements").select("*").eq("user_id", user.id),
        supabase.from("habit_completions").select("*").eq("user_id", user.id),
        supabase
          .from("journal_entries")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id),
        supabase
          .from("workout_sessions")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id),
        supabase
          .from("goals")
          .select("timeframe,status")
          .eq("user_id", user.id)
          .eq("status", "completed"),
        supabase
          .from("transformation_challenges")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("status", "completed"),
        supabase.from("no_zero_days").select("*").eq("user_id", user.id),
        supabase
          .from("tasks")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("completed", true),
        supabase
          .from("discipline_daily_scores")
          .select("total_score")
          .eq("user_id", user.id),
      ]);

    const completions = (hcRes.data || []) as HabitCompletion[];
    const nzd = (nzdRes.data || []) as NoZeroDay[];
    const completedGoals = (gRes.data || []) as { timeframe: string; status: string }[];
    const scores = (dsRes.data || []) as { total_score: number }[];

    const byHabit = new Map<string, string[]>();
    for (const c of completions) {
      const list = byHabit.get(c.habit_id) || [];
      list.push(c.completed_date);
      byHabit.set(c.habit_id, list);
    }

    let maxStreak = calculateHabitStreaks(
      nzd.filter((n) => n.completed).map((n) => n.action_date),
      todayISO
    ).longestStreak;

    for (const dates of byHabit.values()) {
      maxStreak = Math.max(
        maxStreak,
        calculateHabitStreaks(dates, todayISO).longestStreak
      );
    }

    setAchievements((aRes.data || []) as Achievement[]);
    setUserAchievements((uaRes.data || []) as UserAchievement[]);
    setMetrics({
      habitCompletionsCount: completions.length,
      maxStreakDays: maxStreak,
      journalEntriesCount: jRes.count || 0,
      workoutsCount: wRes.count || 0,
      weeklyGoalsCompleted: completedGoals.filter((g) => g.timeframe === "weekly").length,
      monthlyGoalsCompleted: completedGoals.filter((g) => g.timeframe === "monthly").length,
      challengesCompleted: cRes.count || 0,
      noZeroDaysCount: nzd.filter((n) => n.completed).length,
      tasksCompleted: tRes.count || 0,
      maxDisciplineScore: Math.max(0, ...scores.map((s) => Number(s.total_score || 0))),
    });
    setLoading(false);
  }, [user, todayISO]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleVerifyUnlocks = async () => {
    if (!user) return;
    setChecking(true);
    await recalculateDisciplineAndAchievements(user.id, "manual_achievement_sync");
    await loadData();
    setChecking(false);
  };

  const unlockedMap = useMemo(
    () => new Map(userAchievements.map((ua) => [ua.achievement_id, ua])),
    [userAchievements]
  );

  const unlockedCount = userAchievements.length;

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
        title="Achievements & Rewards"
        description="Milestones unlock strictly when verified database criteria are satisfied."
        actions={
          <Button variant="outline" size="sm" onClick={handleVerifyUnlocks} disabled={checking}>
            {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify Unlocks"}
          </Button>
        }
      />

      <Card>
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Unlocked Milestones</p>
            <p className="mt-1 font-mono text-2xl font-semibold">
              {unlockedCount} <span className="text-sm font-normal text-muted-foreground">/ {achievements.length}</span>
            </p>
          </div>
          <div className="w-full max-w-xs">
            <Progress
              value={
                achievements.length > 0
                  ? Math.round((unlockedCount / achievements.length) * 100)
                  : 0
              }
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {achievements.map((ach) => {
          const unlocked = unlockedMap.get(ach.id);
          const progress = getAchievementProgress(ach, metrics);
          const Icon = ICON_MAP[ach.icon] || Trophy;

          return (
            <Card
              key={ach.id}
              className={cn(
                "transition-colors",
                unlocked
                  ? "border-primary/45 bg-primary/5"
                  : "border-border opacity-85"
              )}
            >
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-md border",
                      unlocked
                        ? "border-primary/40 bg-primary/15 text-primary"
                        : "border-border bg-secondary text-muted-foreground"
                    )}
                  >
                    {unlocked ? <Icon className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                  </div>
                  <Badge variant={unlocked ? "default" : "outline"}>
                    {unlocked ? "Unlocked" : ach.category}
                  </Badge>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-foreground">{ach.title}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{ach.description}</p>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
                    <span>
                      Progress: {Math.min(progress.current, progress.target)}/{progress.target}
                    </span>
                    <span>{progress.percent}%</span>
                  </div>
                  <Progress value={progress.percent} />
                </div>

                {unlocked && (
                  <p className="font-mono text-[10px] text-primary">
                    Unlocked {format(new Date(unlocked.unlocked_at), "MMM d, yyyy")}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
