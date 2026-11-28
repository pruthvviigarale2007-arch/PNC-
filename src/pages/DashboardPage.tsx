import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckSquare,
  Dumbbell,
  Loader2,
  Plus,
  Repeat,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import {
  daysBetweenISO,
  getMonthBounds,
  getTimeGreeting,
  getWeekBounds,
  toISODate,
} from "@/lib/date";
import { getDailyQuote } from "@/lib/quotes";
import {
  calculateDisciplineScore,
  calculateHabitStreaks,
  isHabitScheduledOnDate,
} from "@/lib/discipline";
import { recalculateDisciplineAndAchievements } from "@/lib/sync";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ProgressRing } from "@/components/ui/progress-ring";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  DailyFocusItem,
  Goal,
  Habit,
  HabitCompletion,
  JournalEntry,
  NoZeroDay,
  Task,
  TransformationChallenge,
  WorkoutRoutine,
  WorkoutSession,
} from "@/types/database";
import { cn } from "@/lib/utils";

export function DashboardPage() {
  const { user, profile } = useAuth();
  const todayISO = toISODate();
  const quote = useMemo(() => getDailyQuote(), []);

  const [loading, setLoading] = useState(true);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<HabitCompletion[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [focusItems, setFocusItems] = useState<DailyFocusItem[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [challenges, setChallenges] = useState<TransformationChallenge[]>([]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [routines, setRoutines] = useState<WorkoutRoutine[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [noZeroDays, setNoZeroDays] = useState<NoZeroDay[]>([]);

  const [editingSlot, setEditingSlot] = useState<1 | 2 | 3 | null>(null);
  const [slotInput, setSlotInput] = useState("");
  const [slotTaskId, setSlotTaskId] = useState<string>("none");

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [
      habitsRes,
      compRes,
      tasksRes,
      focusRes,
      goalsRes,
      chalRes,
      sessRes,
      routRes,
      journalRes,
      nzdRes,
    ] = await Promise.all([
      supabase.from("habits").select("*").eq("user_id", user.id).eq("is_archived", false),
      supabase.from("habit_completions").select("*").eq("user_id", user.id),
      supabase.from("tasks").select("*").eq("user_id", user.id),
      supabase
        .from("daily_focus_items")
        .select("*")
        .eq("user_id", user.id)
        .eq("focus_date", todayISO)
        .order("slot", { ascending: true }),
      supabase.from("goals").select("*").eq("user_id", user.id),
      supabase
        .from("transformation_challenges")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "active")
        .limit(1),
      supabase.from("workout_sessions").select("*").eq("user_id", user.id),
      supabase.from("workout_routines").select("*").eq("user_id", user.id),
      supabase.from("journal_entries").select("*").eq("user_id", user.id),
      supabase.from("no_zero_days").select("*").eq("user_id", user.id),
    ]);

    setHabits((habitsRes.data || []) as Habit[]);
    setCompletions((compRes.data || []) as HabitCompletion[]);
    setTasks((tasksRes.data || []) as Task[]);
    setFocusItems((focusRes.data || []) as DailyFocusItem[]);
    setGoals((goalsRes.data || []) as Goal[]);
    setChallenges((chalRes.data || []) as TransformationChallenge[]);
    setSessions((sessRes.data || []) as WorkoutSession[]);
    setRoutines((routRes.data || []) as WorkoutRoutine[]);
    setJournalEntries((journalRes.data || []) as JournalEntry[]);
    setNoZeroDays((nzdRes.data || []) as NoZeroDay[]);
    setLoading(false);
  }, [user, todayISO]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const todaysHabits = useMemo(
    () => habits.filter((h) => isHabitScheduledOnDate(h, todayISO)),
    [habits, todayISO]
  );

  const completedTodayHabitIds = useMemo(
    () =>
      new Set(
        completions
          .filter((c) => c.completed_date === todayISO)
          .map((c) => c.habit_id)
      ),
    [completions, todayISO]
  );

  const todaysTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.due_date === todayISO ||
          (!t.completed && t.due_date && t.due_date < todayISO)
      ),
    [tasks, todayISO]
  );

  const weeklyGoals = useMemo(
    () => goals.filter((g) => g.timeframe === "weekly" && g.status !== "archived"),
    [goals]
  );

  const monthlyGoals = useMemo(
    () => goals.filter((g) => g.timeframe === "monthly" && g.status !== "archived"),
    [goals]
  );

  const discipline = useMemo(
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

  const currentStreak = useMemo(() => {
    const allDates = Array.from(
      new Set([
        ...completions.map((c) => c.completed_date),
        ...noZeroDays.filter((n) => n.completed).map((n) => n.action_date),
      ])
    );
    return calculateHabitStreaks(allDates, todayISO).currentStreak;
  }, [completions, noZeroDays, todayISO]);

  const dailyCompletionPct = useMemo(() => {
    const totalPlanned = todaysHabits.length + todaysTasks.length;
    if (totalPlanned === 0) return 0;
    const completedHabitsCount = todaysHabits.filter((h) =>
      completedTodayHabitIds.has(h.id)
    ).length;
    const completedTasksCount = todaysTasks.filter((t) => t.completed).length;
    return Math.round(((completedHabitsCount + completedTasksCount) / totalPlanned) * 100);
  }, [todaysHabits, todaysTasks, completedTodayHabitIds]);

  const weeklyProgressPct = useMemo(() => {
    const { startISO, endISO } = getWeekBounds();
    const weekCompletions = completions.filter(
      (c) => c.completed_date >= startISO && c.completed_date <= endISO
    ).length;
    const weekTarget = habits.reduce((sum, h) => sum + h.target_per_week, 0);
    const habitPct = weekTarget > 0 ? Math.min(100, (weekCompletions / weekTarget) * 100) : null;

    const goalPct =
      weeklyGoals.length > 0
        ? weeklyGoals.reduce(
            (sum, g) =>
              sum +
              (g.status === "completed"
                ? 100
                : g.target_value > 0
                  ? Math.min(100, (g.current_value / g.target_value) * 100)
                  : 0),
            0
          ) / weeklyGoals.length
        : null;

    const parts = [habitPct, goalPct].filter((v): v is number => v !== null);
    if (parts.length === 0) return 0;
    return Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
  }, [completions, habits, weeklyGoals]);

  const monthlyPerformancePct = useMemo(() => {
    const { startISO, endISO } = getMonthBounds();
    const monthTasks = tasks.filter(
      (t) => t.due_date && t.due_date >= startISO && t.due_date <= endISO
    );
    const taskPct =
      monthTasks.length > 0
        ? (monthTasks.filter((t) => t.completed).length / monthTasks.length) * 100
        : null;
    const goalPct =
      monthlyGoals.length > 0
        ? monthlyGoals.reduce(
            (sum, g) =>
              sum +
              (g.status === "completed"
                ? 100
                : g.target_value > 0
                  ? Math.min(100, (g.current_value / g.target_value) * 100)
                  : 0),
            0
          ) / monthlyGoals.length
        : null;
    const parts = [taskPct, goalPct].filter((v): v is number => v !== null);
    if (parts.length === 0) return 0;
    return Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
  }, [tasks, monthlyGoals]);

  const activeChallenge = challenges[0] ?? null;
  const challengeStats = useMemo(() => {
    if (!activeChallenge) return null;
    const totalDays = 90;
    const elapsed = Math.max(
      1,
      Math.min(totalDays, daysBetweenISO(activeChallenge.start_date, todayISO) + 1)
    );
    const remaining = Math.max(0, totalDays - elapsed);
    return { elapsed, remaining };
  }, [activeChallenge, todayISO]);

  const saveFocusSlot = async (slot: 1 | 2 | 3) => {
    if (!user) return;
    const linkedTask =
      slotTaskId !== "none" ? tasks.find((t) => t.id === slotTaskId) : null;
    const title = (slotInput || linkedTask?.title || "").trim();
    if (!title) {
      toast.error("Enter a focus priority or select a task.");
      return;
    }

    const { data, error } = await supabase
      .from("daily_focus_items")
      .upsert(
        {
          user_id: user.id,
          focus_date: todayISO,
          slot,
          title,
          task_id: linkedTask?.id ?? null,
          completed: linkedTask?.completed ?? false,
        },
        { onConflict: "user_id,focus_date,slot" }
      )
      .select("*")
      .single();

    if (error) {
      toast.error(error.message);
      return;
    }

    setFocusItems((prev) => {
      const filtered = prev.filter((item) => item.slot !== slot);
      return [...filtered, data as DailyFocusItem].sort((a, b) => a.slot - b.slot);
    });
    setEditingSlot(null);
    setSlotInput("");
    setSlotTaskId("none");
    toast.success(`Focus #${slot} saved.`);
  };

  const toggleFocusItem = async (item: DailyFocusItem) => {
    if (!user) return;
    const nextCompleted = !item.completed;
    const { data, error } = await supabase
      .from("daily_focus_items")
      .update({ completed: nextCompleted })
      .eq("id", item.id)
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setFocusItems((prev) =>
      prev.map((f) => (f.id === item.id ? (data as DailyFocusItem) : f))
    );
    if (item.task_id) {
      await supabase
        .from("tasks")
        .update({
          completed: nextCompleted,
          completed_at: nextCompleted ? new Date().toISOString() : null,
        })
        .eq("id", item.task_id);
      await recalculateDisciplineAndAchievements(user.id, "dashboard_focus_toggle");
    }
  };

  const displayName =
    profile?.full_name || user?.email?.split("@")[0] || "Builder";

  const { startISO: weekStart, endISO: weekEnd } = getWeekBounds();
  const weeklyWorkouts = sessions.filter(
    (s) => s.workout_date >= weekStart && s.workout_date <= weekEnd
  ).length;
  const activeGoalsCount = goals.filter((g) => g.status === "active").length;
  const openTasksCount = tasks.filter((t) => !t.completed).length;
  const habitsDoneToday = todaysHabits.filter((h) =>
    completedTodayHabitIds.has(h.id)
  ).length;

  const moduleLinks = [
    {
      to: "/habits",
      icon: Repeat,
      label: "Habits",
      meta:
        todaysHabits.length > 0
          ? `${habitsDoneToday}/${todaysHabits.length} done today`
          : `${habits.length} tracked`,
    },
    {
      to: "/tasks",
      icon: CheckSquare,
      label: "My Tasks",
      meta: `${openTasksCount} open`,
    },
    {
      to: "/goals/weekly",
      icon: Target,
      label: "Goals",
      meta: `${activeGoalsCount} active`,
    },
    {
      to: "/gym",
      icon: Dumbbell,
      label: "Gym Tracker",
      meta: `${weeklyWorkouts} this week`,
    },
    {
      to: "/journal",
      icon: BookOpen,
      label: "Journal",
      meta: `${journalEntries.length} entries`,
    },
  ];

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      {/* Editorial Greeting Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            {format(new Date(), "EEEE · MMM d, yyyy")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {getTimeGreeting()}, {displayName}
          </h1>
          <p className="max-w-xl text-xs text-muted-foreground">
            “{quote.text}” — {quote.author}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/no-zero-days">No Zero Day</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/journal">Daily Reflection</Link>
          </Button>
        </div>
      </div>

      {/* Unified 4-Metric Strip */}
      <div className="surface-card grid divide-y divide-border rounded-md border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <Link
          to="/discipline"
          className="flex items-center justify-between p-4 transition-colors hover:bg-secondary/30"
        >
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Discipline Score
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums">
                {discipline.totalScore}
              </span>
              <span className="text-xs font-medium text-primary">
                {discipline.level}
              </span>
            </div>
          </div>
          <ProgressRing
            value={discipline.totalScore}
            size={44}
            strokeWidth={4}
            label={`${Math.round(discipline.totalScore)}`}
          />
        </Link>

        <div className="p-4">
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span>Today's Completion</span>
            <span className="font-mono">
              {habitsDoneToday + todaysTasks.filter((t) => t.completed).length}/
              {todaysHabits.length + todaysTasks.length}
            </span>
          </div>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {dailyCompletionPct}%
          </p>
          <Progress value={dailyCompletionPct} className="mt-2 h-1" />
        </div>

        <Link
          to="/no-zero-days"
          className="block p-4 transition-colors hover:bg-secondary/30"
        >
          <p className="text-[11px] font-medium text-muted-foreground">
            Current Streak
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {currentStreak}d
          </p>
          <p className="mt-1.5 font-mono text-[11px] text-muted-foreground">
            Wk {weeklyProgressPct}% · Mo {monthlyPerformancePct}%
          </p>
        </Link>

        <Link
          to="/challenge"
          className="block p-4 transition-colors hover:bg-secondary/30"
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span>90-Day Challenge</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </div>
          {activeChallenge && challengeStats ? (
            <>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                Day {challengeStats.elapsed}
                <span className="text-xs font-normal text-muted-foreground">/90</span>
              </p>
              <p className="mt-1.5 truncate text-[11px] text-muted-foreground">
                {challengeStats.remaining} days remaining
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              Start a 90-day sprint →
            </p>
          )}
        </Link>
      </div>

      {/* Today's Focus (Top 3 Priorities) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-medium text-foreground">Today's Focus</h2>
            <p className="text-xs text-muted-foreground">
              Lock in the three outcomes that win your day.
            </p>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {focusItems.filter((f) => f.completed).length}/3
          </span>
        </div>

        <div className="surface-card divide-y divide-border rounded-md border border-border bg-card">
          {([1, 2, 3] as const).map((slot) => {
            const existing = focusItems.find((f) => f.slot === slot);
            const isEditing = editingSlot === slot;

            return (
              <div key={slot} className="px-4 py-3.5">
                {isEditing ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        value={slotInput}
                        onChange={(e) => setSlotInput(e.target.value)}
                        placeholder={`Priority 0${slot}...`}
                        className="h-8 text-xs"
                        autoFocus
                      />
                      <Select
                        value={slotTaskId}
                        onValueChange={(val) => {
                          setSlotTaskId(val);
                          const found = tasks.find((t) => t.id === val);
                          if (found && !slotInput) setSlotInput(found.title);
                        }}
                      >
                        <SelectTrigger className="h-8 w-full text-xs sm:w-48">
                          <SelectValue placeholder="Link task" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Custom priority</SelectItem>
                          {tasks
                            .filter((t) => !t.completed)
                            .slice(0, 15)
                            .map((t) => (
                              <SelectItem key={t.id} value={t.id}>
                                {t.title}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => {
                          setEditingSlot(null);
                          setSlotInput("");
                          setSlotTaskId("none");
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => saveFocusSlot(slot)}
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                ) : existing ? (
                  <div className="group flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => toggleFocusItem(existing)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                          existing.completed
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border group-hover:border-muted-foreground"
                        )}
                      >
                        {existing.completed && <Check className="h-3 w-3 stroke-[2.5]" />}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        0{slot}
                      </span>
                      <span
                        className={cn(
                          "truncate text-[13px] font-medium",
                          existing.completed && "text-muted-foreground line-through"
                        )}
                      >
                        {existing.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSlot(slot);
                        setSlotInput(existing.title);
                        setSlotTaskId(existing.task_id ?? "none");
                      }}
                      className="text-xs text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100"
                    >
                      Edit
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSlot(slot);
                      setSlotInput("");
                      setSlotTaskId("none");
                    }}
                    className="flex w-full items-center gap-3 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span className="font-mono text-[11px]">0{slot}</span>
                    <span>Set priority #{slot}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Clean Compact Workspace Directory */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-medium text-foreground">Modules</h2>
        <div className="surface-card divide-y divide-border rounded-md border border-border bg-card">
          {moduleLinks.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center justify-between px-4 py-3 text-xs transition-colors hover:bg-secondary/35"
            >
              <div className="flex items-center gap-3">
                <item.icon className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium text-foreground">{item.label}</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <span className="font-mono text-[11px]">{item.meta}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
