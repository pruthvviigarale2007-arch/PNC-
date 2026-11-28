import { useCallback, useEffect, useMemo, useState } from "react";
import { eachDayOfInterval, endOfMonth, format, startOfMonth, subDays } from "date-fns";
import {
  Bell,
  Check,
  Edit2,
  Loader2,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { getWeekBounds, toISODate } from "@/lib/date";
import { calculateHabitStreaks, isHabitScheduledOnDate } from "@/lib/discipline";
import { recalculateDisciplineAndAchievements } from "@/lib/sync";
import { PageHeader } from "@/components/layout/PageHeader";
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
  Habit,
  HabitCategory,
  HabitCompletion,
  HabitFrequencyType,
} from "@/types/database";
import { cn } from "@/lib/utils";

const CATEGORIES: HabitCategory[] = [
  "Fitness",
  "Health",
  "Learning",
  "Productivity",
  "Personal development",
  "Lifestyle",
];

const WEEKDAYS = [
  { label: "Sun", value: 0 },
  { label: "Mon", value: 1 },
  { label: "Tue", value: 2 },
  { label: "Wed", value: 3 },
  { label: "Thu", value: 4 },
  { label: "Fri", value: 5 },
  { label: "Sat", value: 6 },
];

export function HabitsPage() {
  const { user } = useAuth();
  const todayISO = toISODate();

  const [loading, setLoading] = useState(true);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<HabitCompletion[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<HabitCategory>("Productivity");
  const [frequencyType, setFrequencyType] = useState<HabitFrequencyType>("daily");
  const [frequencyDays, setFrequencyDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [targetPerWeek, setTargetPerWeek] = useState<number>(7);
  const [startDate, setStartDate] = useState(todayISO);
  const [endDate, setEndDate] = useState("");
  const [reminderTime, setReminderTime] = useState("");

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [hRes, cRes] = await Promise.all([
      supabase
        .from("habits")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_archived", false)
        .order("created_at", { ascending: true }),
      supabase
        .from("habit_completions")
        .select("*")
        .eq("user_id", user.id)
        .order("completed_date", { ascending: false }),
    ]);

    if (hRes.error) toast.error(hRes.error.message);
    if (cRes.error) toast.error(cRes.error.message);

    setHabits((hRes.data || []) as Habit[]);
    setCompletions((cRes.data || []) as HabitCompletion[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingHabit(null);
    setTitle("");
    setDescription("");
    setCategory("Productivity");
    setFrequencyType("daily");
    setFrequencyDays([0, 1, 2, 3, 4, 5, 6]);
    setTargetPerWeek(7);
    setStartDate(todayISO);
    setEndDate("");
    setReminderTime("");
    setDialogOpen(true);
  };

  const openEditModal = (habit: Habit) => {
    setEditingHabit(habit);
    setTitle(habit.title);
    setDescription(habit.description || "");
    setCategory(habit.category);
    setFrequencyType(habit.frequency_type);
    setFrequencyDays(habit.frequency_days);
    setTargetPerWeek(habit.target_per_week);
    setStartDate(habit.start_date);
    setEndDate(habit.end_date || "");
    setReminderTime(habit.reminder_time || "");
    setDialogOpen(true);
  };

  const handleSaveHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!title.trim()) {
      toast.error("Habit title is required.");
      return;
    }

    const days =
      frequencyType === "daily"
        ? [0, 1, 2, 3, 4, 5, 6]
        : frequencyType === "custom"
          ? frequencyDays.length > 0
            ? frequencyDays
            : [1, 3, 5]
          : [0, 1, 2, 3, 4, 5, 6];

    const weeklyTarget =
      frequencyType === "daily"
        ? 7
        : frequencyType === "custom"
          ? days.length
          : Math.min(7, Math.max(1, targetPerWeek));

    setSaving(true);
    const payload = {
      user_id: user.id,
      title: title.trim(),
      description: description.trim(),
      category,
      frequency_type: frequencyType,
      frequency_days: days,
      target_per_week: weeklyTarget,
      start_date: startDate || todayISO,
      end_date: endDate || null,
      reminder_time: reminderTime || null,
    };

    if (editingHabit) {
      const { data, error } = await supabase
        .from("habits")
        .update(payload)
        .eq("id", editingHabit.id)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setHabits((prev) => prev.map((h) => (h.id === editingHabit.id ? (data as Habit) : h)));
      toast.success("Habit updated.");
    } else {
      const { data, error } = await supabase
        .from("habits")
        .insert(payload)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setHabits((prev) => [...prev, data as Habit]);
      toast.success("Habit created.");
    }

    setDialogOpen(false);
    await recalculateDisciplineAndAchievements(user.id, "habit_saved");
  };

  const handleDeleteHabit = async (habit: Habit) => {
    if (!user) return;
    const { error } = await supabase.from("habits").delete().eq("id", habit.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setHabits((prev) => prev.filter((h) => h.id !== habit.id));
    setCompletions((prev) => prev.filter((c) => c.habit_id !== habit.id));
    toast.success("Habit deleted.");
    await recalculateDisciplineAndAchievements(user.id, "habit_deleted");
  };

  const toggleCompletion = async (habitId: string, dateISO: string) => {
    if (!user) return;
    const existing = completions.find(
      (c) => c.habit_id === habitId && c.completed_date === dateISO
    );

    if (existing) {
      const { error } = await supabase
        .from("habit_completions")
        .delete()
        .eq("id", existing.id);
      if (error) {
        toast.error(error.message);
        return;
      }
      setCompletions((prev) => prev.filter((c) => c.id !== existing.id));
    } else {
      const { data, error } = await supabase
        .from("habit_completions")
        .insert({
          user_id: user.id,
          habit_id: habitId,
          completed_date: dateISO,
        })
        .select("*")
        .single();
      if (error) {
        toast.error(error.message);
        return;
      }
      setCompletions((prev) => [data as HabitCompletion, ...prev]);
    }
    await recalculateDisciplineAndAchievements(user.id, "habit_completion_toggled", dateISO);
  };

  const requestNotificationPermission = async () => {
    if (!("Notification" in window)) {
      toast.error("Browser notifications are not supported on this device.");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      toast.success("Daily habit reminders enabled in browser.");
    } else {
      toast.info("Notification permission was not granted.");
    }
  };

  const filteredHabits = useMemo(
    () =>
      categoryFilter === "all"
        ? habits
        : habits.filter((h) => h.category === categoryFilter),
    [habits, categoryFilter]
  );

  const completionsByHabit = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const c of completions) {
      if (!map.has(c.habit_id)) map.set(c.habit_id, new Set());
      map.get(c.habit_id)!.add(c.completed_date);
    }
    return map;
  }, [completions]);

  const weekDays = useMemo(() => {
    const { start, end } = getWeekBounds();
    return eachDayOfInterval({ start, end }).map((d) => ({
      date: d,
      iso: toISODate(d),
      label: format(d, "EEE"),
      dayNum: format(d, "d"),
    }));
  }, []);

  const monthDays = useMemo(() => {
    const start = startOfMonth(new Date());
    const end = endOfMonth(new Date());
    return eachDayOfInterval({ start, end }).map((d) => ({
      iso: toISODate(d),
      dayNum: format(d, "d"),
    }));
  }, []);

  const analytics = useMemo(() => {
    const { startISO, endISO } = getWeekBounds();
    let bestCurrent = 0;
    let bestLongest = 0;
    let weeklyDone = 0;
    let weeklyTarget = 0;

    for (const h of habits) {
      const dates = Array.from(completionsByHabit.get(h.id) || []);
      const streaks = calculateHabitStreaks(dates, todayISO);
      bestCurrent = Math.max(bestCurrent, streaks.currentStreak);
      bestLongest = Math.max(bestLongest, streaks.longestStreak);

      weeklyTarget += h.target_per_week;
      weeklyDone += dates.filter((d) => d >= startISO && d <= endISO).length;
    }

    const last30Start = toISODate(subDays(new Date(), 29));
    const scheduledLast30 = habits.reduce((sum, h) => {
      let count = 0;
      for (let i = 0; i < 30; i++) {
        const d = toISODate(subDays(new Date(), i));
        if (isHabitScheduledOnDate(h, d)) count++;
      }
      return sum + count;
    }, 0);
    const doneLast30 = completions.filter(
      (c) => c.completed_date >= last30Start && c.completed_date <= todayISO
    ).length;

    const completionRate30 =
      scheduledLast30 > 0 ? Math.min(100, Math.round((doneLast30 / scheduledLast30) * 100)) : 0;
    const weeklyConsistency =
      weeklyTarget > 0 ? Math.min(100, Math.round((weeklyDone / weeklyTarget) * 100)) : 0;

    return {
      bestCurrent,
      bestLongest,
      completionRate30,
      weeklyConsistency,
    };
  }, [habits, completions, completionsByHabit, todayISO]);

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
        title="Habit Tracker"
        description="Build non-negotiable daily systems with streaks, custom schedules, and heatmaps."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={requestNotificationPermission}>
              <Bell className="h-3.5 w-3.5" /> Reminders
            </Button>
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" /> New Habit
            </Button>
          </>
        }
      />

      {/* Unified Analytics Metric Strip */}
      <div className="surface-card grid divide-y divide-border rounded-md border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Best Current Streak</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{analytics.bestCurrent}d</p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Longest Streak</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{analytics.bestLongest}d</p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Weekly Consistency</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{analytics.weeklyConsistency}%</p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">30-Day Completion</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{analytics.completionRate30}%</p>
        </div>
      </div>

      {/* Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Category</Label>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <span className="font-mono text-xs text-muted-foreground">
          {filteredHabits.length} active
        </span>
      </div>

      {filteredHabits.length === 0 ? (
        <EmptyState
          icon={Repeat}
          title="No habits yet"
          description="Create your first habit to start building daily discipline streaks and tracking consistency."
          action={
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" /> Create Habit
            </Button>
          }
        />
      ) : (
        <Tabs defaultValue="daily">
          <TabsList>
            <TabsTrigger value="daily">Daily</TabsTrigger>
            <TabsTrigger value="weekly">Weekly Grid</TabsTrigger>
            <TabsTrigger value="monthly">Monthly Heatmap</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>

          {/* Daily Hairline List */}
          <TabsContent value="daily">
            <div className="surface-card divide-y divide-border rounded-md border border-border bg-card">
              {filteredHabits.map((habit) => {
                const dateSet = completionsByHabit.get(habit.id) || new Set<string>();
                const doneToday = dateSet.has(todayISO);
                const scheduledToday = isHabitScheduledOnDate(habit, todayISO);
                const streaks = calculateHabitStreaks(Array.from(dateSet), todayISO);
                const weekCount = weekDays.filter((d) => dateSet.has(d.iso)).length;

                return (
                  <div
                    key={habit.id}
                    className="group flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-secondary/30 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleCompletion(habit.id, todayISO)}
                        className={cn(
                          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                          doneToday
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border hover:border-muted-foreground"
                        )}
                        aria-label={`Toggle ${habit.title}`}
                      >
                        {doneToday && <Check className="h-3 w-3 stroke-[2.5]" />}
                      </button>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              "text-[13px] font-medium",
                              doneToday && "text-muted-foreground line-through"
                            )}
                          >
                            {habit.title}
                          </span>
                          <Badge variant="outline">{habit.category}</Badge>
                          {!scheduledToday && <Badge variant="secondary">Rest day</Badge>}
                          {habit.reminder_time && (
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {habit.reminder_time}
                            </span>
                          )}
                        </div>
                        {habit.description && (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {habit.description}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-4 font-mono text-[11px] text-muted-foreground">
                          <span>Streak {streaks.currentStreak}d</span>
                          <span>Best {streaks.longestStreak}d</span>
                          <span>
                            Week {weekCount}/{habit.target_per_week}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 self-end opacity-100 transition-opacity sm:self-center sm:opacity-0 sm:group-hover:opacity-100">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => openEditModal(habit)}
                        aria-label="Edit habit"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeleteHabit(habit)}
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        aria-label="Delete habit"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </TabsContent>

          {/* Weekly View */}
          <TabsContent value="weekly">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>Weekly Tracking Matrix</CardTitle>
                <CardDescription>Click any day cell to log or undo completion.</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-4 text-left font-medium">Habit</th>
                      {weekDays.map((d) => (
                        <th key={d.iso} className="px-2 py-2 text-center font-medium">
                          <div>{d.label}</div>
                          <div className="font-mono text-[10px]">{d.dayNum}</div>
                        </th>
                      ))}
                      <th className="pl-4 text-right font-medium">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHabits.map((habit) => {
                      const dateSet = completionsByHabit.get(habit.id) || new Set<string>();
                      const doneCount = weekDays.filter((d) => dateSet.has(d.iso)).length;
                      const pct = Math.min(
                        100,
                        Math.round((doneCount / Math.max(1, habit.target_per_week)) * 100)
                      );
                      return (
                        <tr key={habit.id} className="border-b border-border/60 last:border-0">
                          <td className="py-3 pr-4 font-medium">{habit.title}</td>
                          {weekDays.map((d) => {
                            const done = dateSet.has(d.iso);
                            const future = d.iso > todayISO;
                            return (
                              <td key={d.iso} className="px-2 py-2 text-center">
                                <button
                                  type="button"
                                  disabled={future}
                                  onClick={() => toggleCompletion(habit.id, d.iso)}
                                  className={cn(
                                    "mx-auto flex h-6 w-6 items-center justify-center rounded border transition-colors",
                                    done
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-border bg-background hover:border-muted-foreground",
                                    future && "cursor-not-allowed opacity-35"
                                  )}
                                >
                                  {done && <Check className="h-3 w-3 stroke-[2.5]" />}
                                </button>
                              </td>
                            );
                          })}
                          <td className="pl-4 text-right font-mono text-muted-foreground">
                            {pct}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Monthly Heatmap */}
          <TabsContent value="monthly">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>{format(new Date(), "MMMM yyyy")} Consistency Heatmap</CardTitle>
                <CardDescription>
                  Daily completions across your active habits.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-10 md:grid-cols-11">
                  {monthDays.map((d) => {
                    const count = filteredHabits.filter((h) =>
                      completionsByHabit.get(h.id)?.has(d.iso)
                    ).length;
                    const ratio =
                      filteredHabits.length > 0 ? count / filteredHabits.length : 0;
                    return (
                      <div
                        key={d.iso}
                        title={`${d.iso}: ${count}/${filteredHabits.length} completed`}
                        className={cn(
                          "flex flex-col items-center justify-center rounded border border-border py-2 font-mono text-xs",
                          ratio === 0 && "bg-background text-muted-foreground",
                          ratio > 0 && ratio < 0.5 && "border-primary/30 bg-primary/15 text-foreground",
                          ratio >= 0.5 && ratio < 1 && "border-primary/60 bg-primary/35 text-foreground",
                          ratio >= 1 && "border-primary bg-primary text-primary-foreground"
                        )}
                      >
                        <span>{d.dayNum}</span>
                        <span className="text-[10px] opacity-80">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Completion History */}
          <TabsContent value="history">
            <div className="surface-card divide-y divide-border rounded-md border border-border bg-card">
              {completions.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No completions logged yet.
                </p>
              ) : (
                completions.slice(0, 30).map((c) => {
                  const habit = habits.find((h) => h.id === c.habit_id);
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between px-4 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Check className="h-3.5 w-3.5 text-primary" />
                        <span className="font-medium">
                          {habit?.title || "Completed Habit"}
                        </span>
                        {habit && <Badge variant="outline">{habit.category}</Badge>}
                      </div>
                      <span className="font-mono text-muted-foreground">
                        {c.completed_date}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </TabsContent>
        </Tabs>
      )}

      {/* Create / Edit Habit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingHabit ? "Edit Habit" : "Create Custom Habit"}</DialogTitle>
            <DialogDescription>
              Configure your habit schedule, category, and dates.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveHabit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="h-title">Habit name</Label>
              <Input
                id="h-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., 45m Strength Workout"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="h-desc">Description (optional)</Label>
              <Textarea
                id="h-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Minimum viable standard or cue..."
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={category}
                  onValueChange={(v) => setCategory(v as HabitCategory)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Frequency</Label>
                <Select
                  value={frequencyType}
                  onValueChange={(v) => setFrequencyType(v as HabitFrequencyType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily (7x / week)</SelectItem>
                    <SelectItem value="weekly">Weekly target</SelectItem>
                    <SelectItem value="custom">Custom days</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {frequencyType === "weekly" && (
              <div className="space-y-1.5">
                <Label htmlFor="h-target">Target completions per week (1–7)</Label>
                <Input
                  id="h-target"
                  type="number"
                  min={1}
                  max={7}
                  value={targetPerWeek}
                  onChange={(e) => setTargetPerWeek(Number(e.target.value))}
                />
              </div>
            )}

            {frequencyType === "custom" && (
              <div className="space-y-1.5">
                <Label>Active Days</Label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((day) => {
                    const active = frequencyDays.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() =>
                          setFrequencyDays((prev) =>
                            active
                              ? prev.filter((d) => d !== day.value)
                              : [...prev, day.value]
                          )
                        }
                        className={cn(
                          "rounded border px-2.5 py-1 text-xs font-medium",
                          active
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border text-muted-foreground"
                        )}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="h-start">Start date</Label>
                <Input
                  id="h-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="h-end">End date (opt)</Label>
                <Input
                  id="h-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="h-rem">Reminder (opt)</Label>
                <Input
                  id="h-rem"
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Habit"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
