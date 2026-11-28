import { useCallback, useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { Download, Loader2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import {
  getDaysAgoISO,
  getMonthBounds,
  getWeekBounds,
  toISODate,
} from "@/lib/date";
import { calculateDisciplineScore, calculateHabitStreaks } from "@/lib/discipline";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  DisciplineDailyScore,
  Goal,
  Habit,
  HabitCompletion,
  JournalEntry,
  NoZeroDay,
  Task,
  WorkoutRoutine,
  WorkoutSession,
} from "@/types/database";

export function AnalyticsPage() {
  const { user } = useAuth();
  const todayISO = toISODate();

  const [loading, setLoading] = useState(true);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<HabitCompletion[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [routines, setRoutines] = useState<WorkoutRoutine[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [noZeroDays, setNoZeroDays] = useState<NoZeroDay[]>([]);
  const [dailyScores, setDailyScores] = useState<DisciplineDailyScore[]>([]);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [hRes, cRes, tRes, gRes, sRes, rRes, jRes, nRes, dsRes] =
      await Promise.all([
        supabase.from("habits").select("*").eq("user_id", user.id),
        supabase.from("habit_completions").select("*").eq("user_id", user.id),
        supabase.from("tasks").select("*").eq("user_id", user.id),
        supabase.from("goals").select("*").eq("user_id", user.id),
        supabase.from("workout_sessions").select("*").eq("user_id", user.id),
        supabase.from("workout_routines").select("*").eq("user_id", user.id),
        supabase.from("journal_entries").select("*").eq("user_id", user.id),
        supabase.from("no_zero_days").select("*").eq("user_id", user.id),
        supabase
          .from("discipline_daily_scores")
          .select("*")
          .eq("user_id", user.id)
          .order("score_date", { ascending: true }),
      ]);

    setHabits((hRes.data || []) as Habit[]);
    setCompletions((cRes.data || []) as HabitCompletion[]);
    setTasks((tRes.data || []) as Task[]);
    setGoals((gRes.data || []) as Goal[]);
    setSessions((sRes.data || []) as WorkoutSession[]);
    setRoutines((rRes.data || []) as WorkoutRoutine[]);
    setJournalEntries((jRes.data || []) as JournalEntry[]);
    setNoZeroDays((nRes.data || []) as NoZeroDay[]);
    setDailyScores((dsRes.data || []) as DisciplineDailyScore[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const liveDiscipline = useMemo(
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

  const summary = useMemo(() => {
    const { startISO: weekStart, endISO: weekEnd } = getWeekBounds();
    const { startISO: monthStart, endISO: monthEnd } = getMonthBounds();

    const habitWeekDone = completions.filter(
      (c) => c.completed_date >= weekStart && c.completed_date <= weekEnd
    ).length;
    const habitWeekTarget = habits
      .filter((h) => !h.is_archived)
      .reduce((sum, h) => sum + h.target_per_week, 0);
    const habitConsistency =
      habitWeekTarget > 0 ? Math.min(100, Math.round((habitWeekDone / habitWeekTarget) * 100)) : 0;

    const taskCompletion =
      tasks.length > 0
        ? Math.round((tasks.filter((t) => t.completed).length / tasks.length) * 100)
        : 0;

    const goalAchievement =
      goals.length > 0
        ? Math.round((goals.filter((g) => g.status === "completed").length / goals.length) * 100)
        : 0;

    const gymWeekSessions = sessions.filter(
      (s) => s.workout_date >= weekStart && s.workout_date <= weekEnd
    ).length;
    const gymMonthSessions = sessions.filter(
      (s) => s.workout_date >= monthStart && s.workout_date <= monthEnd
    ).length;
    const gymConsistency = Math.min(100, Math.round((gymWeekSessions / 3) * 100));

    const journalMonthCount = journalEntries.filter(
      (j) => j.entry_date >= monthStart && j.entry_date <= monthEnd
    ).length;

    const nzdStreak = calculateHabitStreaks(
      noZeroDays.filter((n) => n.completed).map((n) => n.action_date),
      todayISO
    ).currentStreak;

    return {
      habitConsistency,
      taskCompletion,
      goalAchievement,
      gymConsistency,
      gymWeekSessions,
      gymMonthSessions,
      journalMonthCount,
      nzdStreak,
      habitWeekDone,
      tasksWeekDone: tasks.filter(
        (t) => t.completed && t.completed_at && t.completed_at.slice(0, 10) >= weekStart
      ).length,
      tasksMonthDone: tasks.filter(
        (t) => t.completed && t.completed_at && t.completed_at.slice(0, 10) >= monthStart
      ).length,
      habitsMonthDone: completions.filter(
        (c) => c.completed_date >= monthStart && c.completed_date <= monthEnd
      ).length,
    };
  }, [habits, completions, tasks, goals, sessions, journalEntries, noZeroDays, todayISO]);

  const fourteenDayData = useMemo(() => {
    const scoreMap = new Map(dailyScores.map((s) => [s.score_date, Number(s.total_score)]));
    scoreMap.set(todayISO, liveDiscipline.totalScore);

    const rows = [];
    for (let i = 13; i >= 0; i--) {
      const iso = getDaysAgoISO(i);
      const habitsCount = completions.filter((c) => c.completed_date === iso).length;
      const tasksCount = tasks.filter(
        (t) => t.completed && t.completed_at?.slice(0, 10) === iso
      ).length;
      rows.push({
        day: format(parseISO(iso), "MMM d"),
        discipline: scoreMap.get(iso) ?? 0,
        habits: habitsCount,
        tasks: tasksCount,
      });
    }
    return rows;
  }, [dailyScores, liveDiscipline.totalScore, completions, tasks, todayISO]);

  const habitCategoryData = useMemo(() => {
    const habitCat = new Map(habits.map((h) => [h.id, h.category]));
    const counts = new Map<string, number>();
    for (const c of completions) {
      const cat = habitCat.get(c.habit_id) || "Other";
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([category, count]) => ({
      category,
      count,
    }));
  }, [habits, completions]);

  const exportGrowthReport = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      disciplineScore: liveDiscipline.totalScore,
      disciplineLevel: liveDiscipline.level,
      summary,
      totals: {
        habits: habits.length,
        habitCompletions: completions.length,
        tasks: tasks.length,
        goals: goals.length,
        workouts: sessions.length,
        journalEntries: journalEntries.length,
        noZeroDays: noZeroDays.length,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pnc-growth-report-${todayISO}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Personal growth report exported.");
  };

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
        title="Analytics & Personal Growth"
        description="Cross-pillar performance metrics, consistency trends, and weekly/monthly growth reports."
        actions={
          <Button variant="outline" size="sm" onClick={exportGrowthReport}>
            <Download className="h-3.5 w-3.5" /> Export Growth Report
          </Button>
        }
      />

      {/* Core Metric Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Discipline Score</p>
            <p className="mt-1 font-mono text-2xl font-semibold">
              {liveDiscipline.totalScore}{" "}
              <span className="text-xs font-normal text-primary">
                ({liveDiscipline.level})
              </span>
            </p>
            <Progress value={liveDiscipline.totalScore} className="mt-2" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Habit Consistency (Wk)</p>
            <p className="mt-1 font-mono text-2xl font-semibold">{summary.habitConsistency}%</p>
            <Progress value={summary.habitConsistency} className="mt-2" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Task Completion</p>
            <p className="mt-1 font-mono text-2xl font-semibold">{summary.taskCompletion}%</p>
            <Progress value={summary.taskCompletion} className="mt-2" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">No Zero Days Streak</p>
            <p className="mt-1 font-mono text-2xl font-semibold">{summary.nzdStreak}d</p>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Goal achievement rate: {summary.goalAchievement}%
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">14-Day Discipline & Output Trend</CardTitle>
            <CardDescription>Daily Discipline Score trajectory</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={fourteenDayData}>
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
                <Line
                  type="monotone"
                  dataKey="discipline"
                  name="Discipline"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Habit Completions by Category</CardTitle>
            <CardDescription>Cumulative completions across life pillars</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {habitCategoryData.length === 0 ? (
              <p className="py-16 text-center text-xs text-muted-foreground">
                Complete habits to visualize category distribution.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={habitCategoryData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="category" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Weekly & Monthly Personal Growth Reports */}
      <Tabs defaultValue="weekly">
        <TabsList>
          <TabsTrigger value="weekly">Weekly Growth Report</TabsTrigger>
          <TabsTrigger value="monthly">Monthly Growth Report</TabsTrigger>
        </TabsList>

        <TabsContent value="weekly">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Weekly Performance Summary</CardTitle>
              <CardDescription>Metrics for the current week (Mon–Sun)</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md border border-border bg-background/50 p-3.5">
                <p className="text-xs text-muted-foreground">Habits Completed</p>
                <p className="mt-1 font-mono text-xl font-semibold">{summary.habitWeekDone}</p>
              </div>
              <div className="rounded-md border border-border bg-background/50 p-3.5">
                <p className="text-xs text-muted-foreground">Tasks Completed</p>
                <p className="mt-1 font-mono text-xl font-semibold">{summary.tasksWeekDone}</p>
              </div>
              <div className="rounded-md border border-border bg-background/50 p-3.5">
                <p className="text-xs text-muted-foreground">Gym Workouts</p>
                <p className="mt-1 font-mono text-xl font-semibold">
                  {summary.gymWeekSessions} ({summary.gymConsistency}%)
                </p>
              </div>
              <div className="rounded-md border border-border bg-background/50 p-3.5">
                <p className="text-xs text-muted-foreground">Weekly Goal Completion</p>
                <p className="mt-1 font-mono text-xl font-semibold">{summary.goalAchievement}%</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="monthly">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                {format(new Date(), "MMMM yyyy")} Growth Report
              </CardTitle>
              <CardDescription>Cumulative monthly personal development output</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md border border-border bg-background/50 p-3.5">
                <p className="text-xs text-muted-foreground">Habit Check-Ins</p>
                <p className="mt-1 font-mono text-xl font-semibold">{summary.habitsMonthDone}</p>
              </div>
              <div className="rounded-md border border-border bg-background/50 p-3.5">
                <p className="text-xs text-muted-foreground">Tasks Completed</p>
                <p className="mt-1 font-mono text-xl font-semibold">{summary.tasksMonthDone}</p>
              </div>
              <div className="rounded-md border border-border bg-background/50 p-3.5">
                <p className="text-xs text-muted-foreground">Gym Sessions</p>
                <p className="mt-1 font-mono text-xl font-semibold">{summary.gymMonthSessions}</p>
              </div>
              <div className="rounded-md border border-border bg-background/50 p-3.5">
                <p className="text-xs text-muted-foreground">Journal Entries</p>
                <p className="mt-1 font-mono text-xl font-semibold">{summary.journalMonthCount}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
