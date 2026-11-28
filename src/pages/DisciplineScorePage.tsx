import { useCallback, useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import {
  Activity,
  Award,
  Flame,
  Info,
  Loader2,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { getDaysAgoISO, toISODate } from "@/lib/date";
import { calculateDisciplineScore, calculateHabitStreaks } from "@/lib/discipline";
import { recalculateDisciplineAndAchievements } from "@/lib/sync";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ProgressRing } from "@/components/ui/progress-ring";
import type {
  Achievement,
  DisciplineDailyScore,
  DisciplineScoreHistory,
  Goal,
  Habit,
  HabitCompletion,
  JournalEntry,
  Task,
  UserAchievement,
  WorkoutRoutine,
  WorkoutSession,
} from "@/types/database";

const LEVEL_BANDS = [
  { range: "0–29", label: "Beginner", desc: "Building initial daily structure" },
  { range: "30–49", label: "Improving", desc: "Establishing repeatable routines" },
  { range: "50–69", label: "Consistent", desc: "Reliable multi-pillar execution" },
  { range: "70–89", label: "Disciplined", desc: "High consistency under pressure" },
  { range: "90–100", label: "Elite", desc: "Top-tier execution across every domain" },
];

export function DisciplineScorePage() {
  const { user } = useAuth();
  const todayISO = toISODate();

  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);

  const [dailyScores, setDailyScores] = useState<DisciplineDailyScore[]>([]);
  const [history, setHistory] = useState<DisciplineScoreHistory[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<HabitCompletion[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [routines, setRoutines] = useState<WorkoutRoutine[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [userAchievements, setUserAchievements] = useState<UserAchievement[]>([]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [
      dsRes,
      histRes,
      hRes,
      cRes,
      tRes,
      sRes,
      rRes,
      gRes,
      jRes,
      aRes,
      uaRes,
    ] = await Promise.all([
      supabase
        .from("discipline_daily_scores")
        .select("*")
        .eq("user_id", user.id)
        .order("score_date", { ascending: true }),
      supabase
        .from("discipline_score_history")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase.from("habits").select("*").eq("user_id", user.id),
      supabase.from("habit_completions").select("*").eq("user_id", user.id),
      supabase.from("tasks").select("*").eq("user_id", user.id),
      supabase.from("workout_sessions").select("*").eq("user_id", user.id),
      supabase.from("workout_routines").select("*").eq("user_id", user.id),
      supabase.from("goals").select("*").eq("user_id", user.id),
      supabase.from("journal_entries").select("*").eq("user_id", user.id),
      supabase.from("achievements").select("*").order("sort_order", { ascending: true }),
      supabase.from("user_achievements").select("*").eq("user_id", user.id),
    ]);

    setDailyScores((dsRes.data || []) as DisciplineDailyScore[]);
    setHistory((histRes.data || []) as DisciplineScoreHistory[]);
    setHabits((hRes.data || []) as Habit[]);
    setCompletions((cRes.data || []) as HabitCompletion[]);
    setTasks((tRes.data || []) as Task[]);
    setSessions((sRes.data || []) as WorkoutSession[]);
    setRoutines((rRes.data || []) as WorkoutRoutine[]);
    setGoals((gRes.data || []) as Goal[]);
    setJournalEntries((jRes.data || []) as JournalEntry[]);
    setAchievements((aRes.data || []) as Achievement[]);
    setUserAchievements((uaRes.data || []) as UserAchievement[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const liveScore = useMemo(
    () =>
      calculateDisciplineScore({
        scoreDate: todayISO,
        habits,
        habitCompletions: completions,
        tasks,
        workoutSessions: sessions,
        workoutRoutines: routines,
        goals,
        journalEntries,
      }),
    [todayISO, habits, completions, tasks, sessions, routines, goals, journalEntries]
  );

  const handleRecalculate = async () => {
    if (!user) return;
    setRecalculating(true);
    await recalculateDisciplineAndAchievements(user.id, "manual_recalculation", todayISO);
    await loadData();
    setRecalculating(false);
    toast.success("Discipline score recalculated and saved.");
  };

  const stats = useMemo(() => {
    const weekAgo = getDaysAgoISO(6);
    const monthAgo = getDaysAgoISO(29);

    const scoreMap = new Map(dailyScores.map((s) => [s.score_date, Number(s.total_score)]));
    scoreMap.set(todayISO, liveScore.totalScore);

    const weekValues = Array.from(scoreMap.entries())
      .filter(([d]) => d >= weekAgo && d <= todayISO)
      .map(([, v]) => v);
    const monthValues = Array.from(scoreMap.entries())
      .filter(([d]) => d >= monthAgo && d <= todayISO)
      .map(([, v]) => v);

    const weeklyAvg =
      weekValues.length > 0
        ? Math.round((weekValues.reduce((a, b) => a + b, 0) / weekValues.length) * 10) / 10
        : liveScore.totalScore;

    const monthlyAvg =
      monthValues.length > 0
        ? Math.round((monthValues.reduce((a, b) => a + b, 0) / monthValues.length) * 10) / 10
        : liveScore.totalScore;

    const qualifyingDates = Array.from(scoreMap.entries())
      .filter(([, v]) => v >= 50)
      .map(([d]) => d);
    const streaks = calculateHabitStreaks(qualifyingDates, todayISO);

    const prevWeekAgo = getDaysAgoISO(13);
    const prevWeekValues = Array.from(scoreMap.entries())
      .filter(([d]) => d >= prevWeekAgo && d < weekAgo)
      .map(([, v]) => v);
    const prevAvg =
      prevWeekValues.length > 0
        ? prevWeekValues.reduce((a, b) => a + b, 0) / prevWeekValues.length
        : weeklyAvg;
    const trend = Math.round((weeklyAvg - prevAvg) * 10) / 10;

    return { weeklyAvg, monthlyAvg, trend, streaks };
  }, [dailyScores, liveScore.totalScore, todayISO]);

  const weeklyChartData = useMemo(() => {
    const scoreMap = new Map(dailyScores.map((s) => [s.score_date, Number(s.total_score)]));
    scoreMap.set(todayISO, liveScore.totalScore);
    const rows = [];
    for (let i = 6; i >= 0; i--) {
      const iso = getDaysAgoISO(i);
      rows.push({
        day: format(parseISO(iso), "EEE"),
        score: scoreMap.get(iso) ?? 0,
      });
    }
    return rows;
  }, [dailyScores, liveScore.totalScore, todayISO]);

  const monthlyChartData = useMemo(() => {
    const scoreMap = new Map(dailyScores.map((s) => [s.score_date, Number(s.total_score)]));
    scoreMap.set(todayISO, liveScore.totalScore);
    const rows = [];
    for (let i = 29; i >= 0; i--) {
      const iso = getDaysAgoISO(i);
      rows.push({
        day: format(parseISO(iso), "MMM d"),
        score: scoreMap.get(iso) ?? 0,
      });
    }
    return rows;
  }, [dailyScores, liveScore.totalScore, todayISO]);

  const pillars = [
    { label: "Habit Completion (35%)", data: liveScore.breakdown.habits },
    { label: "Task Completion (20%)", data: liveScore.breakdown.tasks },
    { label: "Gym Consistency (20%)", data: liveScore.breakdown.gym },
    { label: "Goal Progress (15%)", data: liveScore.breakdown.goals },
    { label: "Journaling Consistency (10%)", data: liveScore.breakdown.journal },
  ];

  const unlockedBadgeIds = new Set(userAchievements.map((ua) => ua.achievement_id));
  const unlockedBadges = achievements.filter((a) => unlockedBadgeIds.has(a.id));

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
        title="Discipline Score"
        description="Weighted consistency score calculated strictly from your actual planned activities."
        actions={
          <Button size="sm" onClick={handleRecalculate} disabled={recalculating}>
            {recalculating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Sync & Recalculate
          </Button>
        }
      />

      {/* Hero Score & Stats */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col items-center justify-center p-6 text-center">
          <ProgressRing
            value={liveScore.totalScore}
            size={156}
            strokeWidth={11}
            label={`${liveScore.totalScore}`}
            sublabel={liveScore.level}
          />
          <p className="mt-4 text-sm font-semibold text-foreground">
            Current Level: <span className="text-primary">{liveScore.level}</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {liveScore.breakdown.normalizedNote}
          </p>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          <Card>
            <CardContent className="p-5">
              <p className="text-xs text-muted-foreground">Weekly Average</p>
              <p className="mt-1 font-mono text-2xl font-semibold">{stats.weeklyAvg}</p>
              <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                <TrendingUp className="h-3.5 w-3.5 text-primary" />
                Trend:{" "}
                <span className="font-mono text-foreground">
                  {stats.trend >= 0 ? `+${stats.trend}` : stats.trend} pts vs prior 7d
                </span>
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs text-muted-foreground">Monthly Average</p>
              <p className="mt-1 font-mono text-2xl font-semibold">{stats.monthlyAvg}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                30-day rolling consistency index
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs text-muted-foreground">Consistency Streaks (50+ score)</p>
              <div className="mt-2 flex items-center gap-6">
                <div>
                  <p className="flex items-center gap-1 font-mono text-xl font-semibold">
                    <Flame className="h-4 w-4 text-amber-400" />
                    {stats.streaks.currentStreak}d
                  </p>
                  <p className="text-[11px] text-muted-foreground">Current</p>
                </div>
                <div>
                  <p className="font-mono text-xl font-semibold">
                    {stats.streaks.longestStreak}d
                  </p>
                  <p className="text-[11px] text-muted-foreground">Longest</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs text-muted-foreground">Unlocked Badges</p>
              <p className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-semibold">
                <Award className="h-5 w-5 text-primary" />
                {unlockedBadges.length}{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  / {achievements.length}
                </span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1">
                {unlockedBadges.slice(0, 3).map((b) => (
                  <Badge key={b.id} variant="secondary" className="text-[10px]">
                    {b.title}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Category Breakdown & Exact Formula */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Category-Wise Breakdown (Today)</CardTitle>
            <CardDescription>
              Unplanned categories & rest days are excluded from the denominator so you are never penalized unfairly.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {pillars.map((p) => (
              <div key={p.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">{p.label}</span>
                  <div className="flex items-center gap-2 font-mono">
                    {p.data.active ? (
                      <>
                        <span className="text-primary">{p.data.rate}%</span>
                        <span className="text-muted-foreground">
                          ({p.data.weightedPoints}/{p.data.maxWeight} pts)
                        </span>
                      </>
                    ) : (
                      <Badge variant="outline" className="text-[10px]">
                        Rest / Inactive
                      </Badge>
                    )}
                  </div>
                </div>
                <Progress value={p.data.active ? p.data.rate : 0} />
                <p className="text-[11px] text-muted-foreground">{p.data.explanation}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Info className="h-4 w-4 text-primary" />
              How Your Score Is Calculated
            </CardTitle>
            <CardDescription>Transparent, zero-hardcoding formula</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="rounded-md border border-border bg-background/70 p-3 font-mono text-[11px] leading-relaxed">
              Discipline Score = (Habit × 0.35) + (Tasks × 0.20) + (Gym × 0.20) + (Goals × 0.15) + (Journal × 0.10)
              <div className="mt-2 text-muted-foreground">
                Active weight basis today: {liveScore.breakdown.activeWeightTotal}% · Raw weighted sum:{" "}
                {liveScore.breakdown.rawWeightedSum} → Normalized:{" "}
                <strong className="text-primary">{liveScore.totalScore}/100</strong>
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-medium text-foreground">Discipline Level Tiers</p>
              <div className="space-y-1.5">
                {LEVEL_BANDS.map((band) => {
                  const isCurrent = band.label === liveScore.level;
                  return (
                    <div
                      key={band.label}
                      className={`flex items-center justify-between rounded-md border px-3 py-1.5 ${
                        isCurrent
                          ? "border-primary/50 bg-primary/10 text-foreground"
                          : "border-border/60 text-muted-foreground"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px]">{band.range}</span>
                        <span className="font-medium">{band.label}</span>
                      </div>
                      <span className="text-[11px]">{band.desc}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">7-Day Score Trend</CardTitle>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="score" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">30-Day Score Trajectory</CardTitle>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="day" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="hsl(var(--primary))"
                  fill="hsl(var(--primary) / 0.2)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Score Recalculation Audit Log */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Activity className="h-4 w-4 text-primary" />
            Score History Log
          </CardTitle>
          <CardDescription>Automatic recalculations triggered by your actions</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {history.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              Click "Sync & Recalculate" or complete a habit/task/workout to record score history.
            </p>
          ) : (
            history.slice(0, 12).map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between rounded-md border border-border/60 bg-background/40 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <Badge variant="default" className="font-mono">
                    {Number(h.score)}
                  </Badge>
                  <span className="font-medium">{h.level}</span>
                  <span className="text-muted-foreground">
                    via {h.trigger_source.replace(/_/g, " ")}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {h.score_date} · {format(new Date(h.created_at), "h:mm a")}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
