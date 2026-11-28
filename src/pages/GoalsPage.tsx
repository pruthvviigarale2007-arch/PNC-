import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Edit2,
  GitBranch,
  Loader2,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import {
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
import { addDaysISO, daysBetweenISO, formatDisplayDate, toISODate } from "@/lib/date";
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
import type { Goal, GoalMilestone, GoalTimeframe } from "@/types/database";
import { cn } from "@/lib/utils";

const META: Record<
  GoalTimeframe,
  { title: string; subtitle: string; defaultDays: number }
> = {
  weekly: {
    title: "Weekly Goals",
    subtitle: "Plan measurable weekly targets, link to monthly/90-day objectives, and track execution.",
    defaultDays: 6,
  },
  monthly: {
    title: "Monthly Goals",
    subtitle: "Define monthly outcomes, break them into weekly actions, and review monthly progress.",
    defaultDays: 29,
  },
  "90_day": {
    title: "90-Day Goals",
    subtitle: "Architect major 90-day objectives across three monthly phases with weekly milestones.",
    defaultDays: 89,
  },
};

export function GoalsPage({ timeframe }: { timeframe: GoalTimeframe }) {
  const { user } = useAuth();
  const todayISO = toISODate();
  const meta = META[timeframe];

  const [loading, setLoading] = useState(true);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [allGoals, setAllGoals] = useState<Goal[]>([]);
  const [milestones, setMilestones] = useState<GoalMilestone[]>([]);
  const [milestoneDrafts, setMilestoneDrafts] = useState<Record<string, string>>({});
  const [milestonePhaseDrafts, setMilestonePhaseDrafts] = useState<Record<string, string>>({});

  // Goal modal
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetValue, setTargetValue] = useState("100");
  const [currentValue, setCurrentValue] = useState("0");
  const [unit, setUnit] = useState("%");
  const [startDate, setStartDate] = useState(todayISO);
  const [deadline, setDeadline] = useState(addDaysISO(todayISO, meta.defaultDays));
  const [parentGoalId, setParentGoalId] = useState<string>("none");
  const [reviewNotes, setReviewNotes] = useState("");

  // Quick weekly action modal from Monthly Goals
  const [actionModalGoal, setActionModalGoal] = useState<Goal | null>(null);
  const [weeklyActionTitle, setWeeklyActionTitle] = useState("");

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [gRes, mRes] = await Promise.all([
      supabase
        .from("goals")
        .select("*")
        .eq("user_id", user.id)
        .order("deadline", { ascending: true }),
      supabase
        .from("goal_milestones")
        .select("*")
        .eq("user_id", user.id)
        .order("sort_order", { ascending: true }),
    ]);

    if (gRes.error) toast.error(gRes.error.message);
    const all = (gRes.data || []) as Goal[];
    setAllGoals(all);
    setGoals(all.filter((g) => g.timeframe === timeframe));
    setMilestones((mRes.data || []) as GoalMilestone[]);
    setLoading(false);
  }, [user, timeframe]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const parentCandidates = useMemo(() => {
    if (timeframe === "weekly") {
      return allGoals.filter(
        (g) => (g.timeframe === "monthly" || g.timeframe === "90_day") && g.status !== "archived"
      );
    }
    if (timeframe === "monthly") {
      return allGoals.filter((g) => g.timeframe === "90_day" && g.status !== "archived");
    }
    return [];
  }, [allGoals, timeframe]);

  const openCreate = () => {
    setEditingGoal(null);
    setTitle("");
    setDescription("");
    setTargetValue("100");
    setCurrentValue("0");
    setUnit("%");
    setStartDate(todayISO);
    setDeadline(addDaysISO(todayISO, meta.defaultDays));
    setParentGoalId("none");
    setReviewNotes("");
    setDialogOpen(true);
  };

  const openEdit = (goal: Goal) => {
    setEditingGoal(goal);
    setTitle(goal.title);
    setDescription(goal.description || "");
    setTargetValue(String(goal.target_value));
    setCurrentValue(String(goal.current_value));
    setUnit(goal.unit || "%");
    setStartDate(goal.start_date);
    setDeadline(goal.deadline);
    setParentGoalId(goal.parent_goal_id || "none");
    setReviewNotes(goal.review_notes || "");
    setDialogOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!title.trim()) {
      toast.error("Goal title is required.");
      return;
    }

    const tVal = Math.max(1, Number(targetValue) || 100);
    const cVal = Math.max(0, Number(currentValue) || 0);
    const isComplete = cVal >= tVal;

    const payload = {
      user_id: user.id,
      timeframe,
      parent_goal_id: parentGoalId === "none" ? null : parentGoalId,
      title: title.trim(),
      description: description.trim(),
      target_value: tVal,
      current_value: cVal,
      unit: unit.trim() || "%",
      start_date: startDate || todayISO,
      deadline: deadline || addDaysISO(todayISO, meta.defaultDays),
      status: isComplete ? ("completed" as const) : ("active" as const),
      completed_at: isComplete ? new Date().toISOString() : null,
      review_notes: reviewNotes.trim(),
    };

    setSaving(true);
    if (editingGoal) {
      const { data, error } = await supabase
        .from("goals")
        .update(payload)
        .eq("id", editingGoal.id)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      const updated = data as Goal;
      setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      setAllGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      toast.success("Goal updated.");
    } else {
      const { data, error } = await supabase
        .from("goals")
        .insert(payload)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      const created = data as Goal;
      setGoals((prev) => [created, ...prev]);
      setAllGoals((prev) => [created, ...prev]);
      toast.success("Goal created.");
    }

    setDialogOpen(false);
    await recalculateDisciplineAndAchievements(user.id, `goal_${timeframe}_saved`);
  };

  const toggleGoalComplete = async (goal: Goal) => {
    if (!user) return;
    const nextDone = goal.status !== "completed";
    const { data, error } = await supabase
      .from("goals")
      .update({
        status: nextDone ? "completed" : "active",
        current_value: nextDone ? goal.target_value : Math.min(goal.current_value, goal.target_value - 1),
        completed_at: nextDone ? new Date().toISOString() : null,
      })
      .eq("id", goal.id)
      .select("*")
      .single();

    if (error) {
      toast.error(error.message);
      return;
    }
    const updated = data as Goal;
    setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
    setAllGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
    await recalculateDisciplineAndAchievements(user.id, `goal_${timeframe}_toggled`);
  };

  const updateGoalProgressValue = async (goal: Goal, nextValue: number) => {
    if (!user) return;
    const clamped = Math.max(0, nextValue);
    const done = clamped >= goal.target_value;
    const { data, error } = await supabase
      .from("goals")
      .update({
        current_value: clamped,
        status: done ? "completed" : "active",
        completed_at: done ? new Date().toISOString() : null,
      })
      .eq("id", goal.id)
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    const updated = data as Goal;
    setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
    await recalculateDisciplineAndAchievements(user.id, "goal_progress_updated");
  };

  const deleteGoal = async (goal: Goal) => {
    if (!user) return;
    const { error } = await supabase.from("goals").delete().eq("id", goal.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setGoals((prev) => prev.filter((g) => g.id !== goal.id));
    setAllGoals((prev) => prev.filter((g) => g.id !== goal.id));
    toast.success("Goal deleted.");
    await recalculateDisciplineAndAchievements(user.id, "goal_deleted");
  };

  const addMilestone = async (goalId: string) => {
    if (!user) return;
    const mTitle = (milestoneDrafts[goalId] || "").trim();
    if (!mTitle) return;

    const phase =
      timeframe === "90_day"
        ? Number(milestonePhaseDrafts[goalId] || "1")
        : null;

    const { data, error } = await supabase
      .from("goal_milestones")
      .insert({
        user_id: user.id,
        goal_id: goalId,
        title: mTitle,
        phase_number: phase,
        sort_order: milestones.filter((m) => m.goal_id === goalId).length,
      })
      .select("*")
      .single();

    if (error) {
      toast.error(error.message);
      return;
    }
    setMilestones((prev) => [...prev, data as GoalMilestone]);
    setMilestoneDrafts((prev) => ({ ...prev, [goalId]: "" }));
  };

  const toggleMilestone = async (milestone: GoalMilestone) => {
    const next = !milestone.completed;
    const { data, error } = await supabase
      .from("goal_milestones")
      .update({
        completed: next,
        completed_at: next ? new Date().toISOString() : null,
      })
      .eq("id", milestone.id)
      .select("*")
      .single();

    if (error) {
      toast.error(error.message);
      return;
    }
    setMilestones((prev) =>
      prev.map((m) => (m.id === milestone.id ? (data as GoalMilestone) : m))
    );
  };

  const createLinkedWeeklyAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !actionModalGoal || !weeklyActionTitle.trim()) return;

    const { error } = await supabase.from("goals").insert({
      user_id: user.id,
      timeframe: "weekly",
      parent_goal_id: actionModalGoal.id,
      title: weeklyActionTitle.trim(),
      description: `Weekly action supporting monthly goal: ${actionModalGoal.title}`,
      target_value: 100,
      current_value: 0,
      unit: "%",
      start_date: todayISO,
      deadline: addDaysISO(todayISO, 6),
      status: "active",
    });

    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Linked weekly action created.");
    setActionModalGoal(null);
    setWeeklyActionTitle("");
    await loadData();
  };

  const activeGoals = useMemo(
    () => goals.filter((g) => g.status === "active" && g.deadline >= todayISO),
    [goals, todayISO]
  );

  const historyGoals = useMemo(
    () => goals.filter((g) => g.status === "completed" || g.deadline < todayISO),
    [goals, todayISO]
  );

  const overallPerformance = useMemo(() => {
    if (goals.length === 0) return 0;
    const sum = goals.reduce((acc, g) => {
      if (g.status === "completed") return acc + 100;
      if (g.target_value <= 0) return acc;
      return acc + Math.min(100, (g.current_value / g.target_value) * 100);
    }, 0);
    return Math.round(sum / goals.length);
  }, [goals]);

  const monthlyChartData = useMemo(
    () =>
      goals.slice(0, 8).map((g) => ({
        name: g.title.length > 16 ? `${g.title.slice(0, 16)}…` : g.title,
        progress:
          g.status === "completed"
            ? 100
            : g.target_value > 0
              ? Math.min(100, Math.round((g.current_value / g.target_value) * 100))
              : 0,
      })),
    [goals]
  );

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  const renderGoalCard = (goal: Goal) => {
    const goalMilestones = milestones.filter((m) => m.goal_id === goal.id);
    const pct =
      goal.status === "completed"
        ? 100
        : goal.target_value > 0
          ? Math.min(100, Math.round((goal.current_value / goal.target_value) * 100))
          : 0;
    const parent = goal.parent_goal_id
      ? allGoals.find((g) => g.id === goal.parent_goal_id)
      : null;
    const daysRemaining = Math.max(0, daysBetweenISO(todayISO, goal.deadline));
    const totalSpan = Math.max(1, daysBetweenISO(goal.start_date, goal.deadline) + 1);
    const elapsedDays = Math.min(
      totalSpan,
      Math.max(0, daysBetweenISO(goal.start_date, todayISO) + 1)
    );

    return (
      <Card key={goal.id} className="border-border">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleGoalComplete(goal)}
                  className="text-muted-foreground hover:text-primary"
                >
                  {goal.status === "completed" ? (
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                  ) : (
                    <Circle className="h-4 w-4" />
                  )}
                </button>
                <CardTitle
                  className={cn(
                    "text-base",
                    goal.status === "completed" && "text-muted-foreground line-through"
                  )}
                >
                  {goal.title}
                </CardTitle>
                <Badge variant={goal.status === "completed" ? "success" : "default"}>
                  {goal.status === "completed" ? "Completed" : `${pct}%`}
                </Badge>
                {parent && (
                  <Badge variant="outline" className="gap-1 text-[10px]">
                    <GitBranch className="h-3 w-3" /> {parent.title}
                  </Badge>
                )}
              </div>
              {goal.description && (
                <CardDescription>{goal.description}</CardDescription>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {timeframe === "monthly" && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setActionModalGoal(goal)}
                >
                  + Weekly Action
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={() => openEdit(goal)}>
                <Edit2 className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive"
                onClick={() => deleteGoal(goal)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono text-muted-foreground">
                Target: <strong className="text-foreground">{goal.current_value}</strong> /{" "}
                {goal.target_value} {goal.unit}
              </span>
              <span className="font-mono text-muted-foreground">
                {formatDisplayDate(goal.start_date, "MMM d")} →{" "}
                {formatDisplayDate(goal.deadline, "MMM d, yyyy")} ({daysRemaining}d left)
              </span>
            </div>
            <Progress value={pct} />
            <div className="flex items-center gap-2 pt-1">
              <Label className="text-[11px]">Update progress:</Label>
              <Input
                type="number"
                className="h-7 w-24 font-mono text-xs"
                defaultValue={goal.current_value}
                onBlur={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isNaN(val) && val !== goal.current_value) {
                    void updateGoalProgressValue(goal, val);
                  }
                }}
              />
              <span className="text-[11px] text-muted-foreground">{goal.unit}</span>
            </div>
          </div>

          {/* Visual 90-Day 3-Phase Timeline */}
          {timeframe === "90_day" && (
            <div className="rounded-md border border-border bg-background/50 p-3">
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="font-medium text-foreground">90-Day Phase Timeline</span>
                <span className="font-mono text-muted-foreground">
                  Day {elapsedDays} of {totalSpan}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { phase: 1, label: "Phase 1 · Days 1–30", start: 0, end: 30 },
                  { phase: 2, label: "Phase 2 · Days 31–60", start: 30, end: 60 },
                  { phase: 3, label: "Phase 3 · Days 61–90", start: 60, end: 90 },
                ].map((p) => {
                  const phaseActive = elapsedDays > p.start;
                  const phaseProgress = Math.min(
                    100,
                    Math.max(0, Math.round(((elapsedDays - p.start) / 30) * 100))
                  );
                  return (
                    <div
                      key={p.phase}
                      className={cn(
                        "rounded border p-2",
                        phaseActive ? "border-primary/40 bg-primary/5" : "border-border"
                      )}
                    >
                      <p className="text-[10px] font-medium">{p.label}</p>
                      <Progress value={phaseProgress} className="mt-1.5 h-1" />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Milestones */}
          <div className="space-y-2 border-t border-border/70 pt-3">
            <p className="text-xs font-medium text-muted-foreground">
              Milestones ({goalMilestones.filter((m) => m.completed).length}/
              {goalMilestones.length})
            </p>
            {goalMilestones.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-md border border-border/60 bg-background/40 px-2.5 py-1.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => toggleMilestone(m)}
                  className="flex items-center gap-2 text-left"
                >
                  {m.completed ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                  <span className={cn(m.completed && "text-muted-foreground line-through")}>
                    {m.title}
                  </span>
                </button>
                {m.phase_number && (
                  <Badge variant="outline" className="text-[10px]">
                    Phase {m.phase_number}
                  </Badge>
                )}
              </div>
            ))}

            <div className="flex gap-2">
              <Input
                value={milestoneDrafts[goal.id] || ""}
                onChange={(e) =>
                  setMilestoneDrafts((prev) => ({ ...prev, [goal.id]: e.target.value }))
                }
                placeholder="Add milestone..."
                className="h-8 text-xs"
              />
              {timeframe === "90_day" && (
                <Select
                  value={milestonePhaseDrafts[goal.id] || "1"}
                  onValueChange={(v) =>
                    setMilestonePhaseDrafts((prev) => ({ ...prev, [goal.id]: v }))
                  }
                >
                  <SelectTrigger className="h-8 w-28 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Phase 1</SelectItem>
                    <SelectItem value="2">Phase 2</SelectItem>
                    <SelectItem value="3">Phase 3</SelectItem>
                  </SelectContent>
                </Select>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => addMilestone(goal.id)}
              >
                Add
              </Button>
            </div>
          </div>

          {goal.review_notes && (
            <div className="rounded-md border border-border bg-background/40 p-2.5 text-xs">
              <span className="font-medium text-muted-foreground">Review notes: </span>
              {goal.review_notes}
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={meta.title}
        description={meta.subtitle}
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Goal
          </Button>
        }
      />

      {/* Summary Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Overall Performance</p>
            <p className="mt-1 font-mono text-2xl font-semibold">{overallPerformance}%</p>
            <Progress value={overallPerformance} className="mt-2" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Active Goals</p>
            <p className="mt-1 font-mono text-2xl font-semibold">{activeGoals.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Completed / Past</p>
            <p className="mt-1 font-mono text-2xl font-semibold">{historyGoals.length}</p>
          </CardContent>
        </Card>
      </div>

      {timeframe === "monthly" && goals.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Monthly Progress Overview</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="progress" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active">Active ({activeGoals.length})</TabsTrigger>
          <TabsTrigger value="history">History ({historyGoals.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="active" className="space-y-4">
          {activeGoals.length === 0 ? (
            <EmptyState
              icon={Target}
              title={`No active ${meta.title.toLowerCase()}`}
              description="Define a measurable target, deadline, and milestones to track execution."
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" /> Create Goal
                </Button>
              }
            />
          ) : (
            activeGoals.map(renderGoalCard)
          )}
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          {historyGoals.length === 0 ? (
            <EmptyState
              icon={Target}
              title="No historical goals yet"
              description="Completed goals and past cycles will appear here for review."
            />
          ) : (
            historyGoals.map(renderGoalCard)
          )}
        </TabsContent>
      </Tabs>

      {/* Goal Create/Edit Modal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingGoal ? "Edit Goal" : `New ${meta.title.slice(0, -1)}`}</DialogTitle>
            <DialogDescription>Set measurable targets, dates, and optional parent linkage.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveGoal} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="g-title">Objective title</Label>
              <Input
                id="g-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Complete 12 deep work sessions"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="g-desc">Description</Label>
              <Textarea
                id="g-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="g-curr">Current</Label>
                <Input
                  id="g-curr"
                  type="number"
                  value={currentValue}
                  onChange={(e) => setCurrentValue(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-targ">Target</Label>
                <Input
                  id="g-targ"
                  type="number"
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-unit">Unit</Label>
                <Input
                  id="g-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="%, sessions, kg"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="g-start">Start date</Label>
                <Input
                  id="g-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-dead">Deadline</Label>
                <Input
                  id="g-dead"
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </div>
            </div>

            {parentCandidates.length > 0 && (
              <div className="space-y-1.5">
                <Label>Connect to larger objective (optional)</Label>
                <Select value={parentGoalId} onValueChange={setParentGoalId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Standalone goal</SelectItem>
                    {parentCandidates.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.title} ({p.timeframe})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="g-rev">Review / reflection notes</Label>
              <Textarea
                id="g-rev"
                rows={2}
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder="Lessons learned or adjustments..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Goal"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Linked Weekly Action Dialog (Monthly -> Weekly) */}
      <Dialog
        open={Boolean(actionModalGoal)}
        onOpenChange={(open) => !open && setActionModalGoal(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Break Monthly Goal into Weekly Action</DialogTitle>
            <DialogDescription>
              Linked to: {actionModalGoal?.title}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={createLinkedWeeklyAction} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="wa-title">Weekly action objective</Label>
              <Input
                id="wa-title"
                value={weeklyActionTitle}
                onChange={(e) => setWeeklyActionTitle(e.target.value)}
                placeholder="Complete first 25% milestone this week"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setActionModalGoal(null)}
              >
                Cancel
              </Button>
              <Button type="submit">Create Weekly Goal</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
