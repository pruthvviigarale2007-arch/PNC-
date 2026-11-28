import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckSquare,
  Edit2,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { formatDisplayDate, toISODate } from "@/lib/date";
import { recalculateDisciplineAndAchievements } from "@/lib/sync";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { Goal, Task, TaskPriority } from "@/types/database";
import { cn } from "@/lib/utils";

type TaskView = "today" | "upcoming" | "overdue" | "completed" | "all";

export function TasksPage() {
  const { user } = useAuth();
  const todayISO = toISODate();

  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [view, setView] = useState<TaskView>("today");
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [category, setCategory] = useState("General");
  const [dueDate, setDueDate] = useState(todayISO);
  const [goalId, setGoalId] = useState<string>("none");

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [tRes, gRes] = await Promise.all([
      supabase
        .from("tasks")
        .select("*")
        .eq("user_id", user.id)
        .order("completed", { ascending: true })
        .order("due_date", { ascending: true }),
      supabase
        .from("goals")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "active"),
    ]);

    if (tRes.error) toast.error(tRes.error.message);
    setTasks((tRes.data || []) as Task[]);
    setGoals((gRes.data || []) as Goal[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingTask(null);
    setTitle("");
    setDescription("");
    setPriority("medium");
    setCategory("General");
    setDueDate(todayISO);
    setGoalId("none");
    setDialogOpen(true);
  };

  const openEdit = (task: Task) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description || "");
    setPriority(task.priority);
    setCategory(task.category || "General");
    setDueDate(task.due_date || "");
    setGoalId(task.goal_id || "none");
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!title.trim()) {
      toast.error("Task title is required.");
      return;
    }

    const payload = {
      user_id: user.id,
      title: title.trim(),
      description: description.trim(),
      priority,
      category: category.trim() || "General",
      due_date: dueDate || null,
      goal_id: goalId === "none" ? null : goalId,
    };

    setSaving(true);
    if (editingTask) {
      const { data, error } = await supabase
        .from("tasks")
        .update(payload)
        .eq("id", editingTask.id)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setTasks((prev) =>
        prev.map((t) => (t.id === editingTask.id ? (data as Task) : t))
      );
      toast.success("Task updated.");
    } else {
      const { data, error } = await supabase
        .from("tasks")
        .insert(payload)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setTasks((prev) => [data as Task, ...prev]);
      toast.success("Task added.");
    }

    setDialogOpen(false);
    await recalculateDisciplineAndAchievements(user.id, "task_saved");
  };

  const toggleCompleted = async (task: Task) => {
    if (!user) return;
    const next = !task.completed;
    const { data, error } = await supabase
      .from("tasks")
      .update({
        completed: next,
        completed_at: next ? new Date().toISOString() : null,
      })
      .eq("id", task.id)
      .select("*")
      .single();

    if (error) {
      toast.error(error.message);
      return;
    }
    setTasks((prev) => prev.map((t) => (t.id === task.id ? (data as Task) : t)));
    await recalculateDisciplineAndAchievements(user.id, "task_toggled");
  };

  const deleteTask = async (task: Task) => {
    if (!user) return;
    const { error } = await supabase.from("tasks").delete().eq("id", task.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setTasks((prev) => prev.filter((t) => t.id !== task.id));
    toast.success("Task deleted.");
    await recalculateDisciplineAndAchievements(user.id, "task_deleted");
  };

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.completed).length;
    const overdue = tasks.filter(
      (t) => !t.completed && t.due_date && t.due_date < todayISO
    ).length;
    const highOpen = tasks.filter(
      (t) => !t.completed && t.priority === "high"
    ).length;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, overdue, highOpen, rate };
  }, [tasks, todayISO]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (view === "today") {
        if (t.completed || t.due_date !== todayISO) return false;
      } else if (view === "upcoming") {
        if (t.completed || (t.due_date && t.due_date <= todayISO)) return false;
      } else if (view === "overdue") {
        if (t.completed || !t.due_date || t.due_date >= todayISO) return false;
      } else if (view === "completed") {
        if (!t.completed) return false;
      }

      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [tasks, view, search, priorityFilter, todayISO]);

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
        title="My Tasks"
        description="Execute high-leverage tasks with priorities, deadlines, and goal linkage."
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Task
          </Button>
        }
      />

      {/* Unified Task Metric Strip */}
      <div className="surface-card grid divide-y divide-border rounded-md border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Completion Rate</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{stats.rate}%</p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Completed</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {stats.completed}
            <span className="text-xs font-normal text-muted-foreground">/{stats.total}</span>
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Overdue</p>
          <p
            className={cn(
              "mt-1 font-mono text-2xl font-semibold tabular-nums",
              stats.overdue > 0 && "text-destructive"
            )}
          >
            {stats.overdue}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">High Priority Open</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {stats.highOpen}
          </p>
        </div>
      </div>

      {/* Views & Filters */}
      <div className="space-y-3">
        <Tabs value={view} onValueChange={(v) => setView(v as TaskView)}>
          <TabsList className="flex-wrap">
            <TabsTrigger value="today">Today</TabsTrigger>
            <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
            <TabsTrigger value="overdue">
              Overdue {stats.overdue > 0 ? `(${stats.overdue})` : ""}
            </TabsTrigger>
            <TabsTrigger value="completed">Completed</TabsTrigger>
            <TabsTrigger value="all">All ({tasks.length})</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter tasks..."
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="h-8 w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All priorities</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="low">Low</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks in this view"
          description="Create a task with priority, deadline, and category to stay focused."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Create Task
            </Button>
          }
        />
      ) : (
        <div className="surface-card divide-y divide-border rounded-md border border-border bg-card">
          {filteredTasks.map((task) => {
            const isOverdue = !task.completed && task.due_date && task.due_date < todayISO;
            const linkedGoal = task.goal_id
              ? goals.find((g) => g.id === task.goal_id)
              : null;
            return (
              <div
                key={task.id}
                className="group flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-secondary/30"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <button
                    type="button"
                    onClick={() => toggleCompleted(task)}
                    className={cn(
                      "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors",
                      task.completed
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border hover:border-muted-foreground"
                    )}
                    aria-label={`Mark ${task.title} complete`}
                  >
                    {task.completed && <Check className="h-2.5 w-2.5 stroke-[2.5]" />}
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "text-[13px] font-medium",
                          task.completed && "text-muted-foreground line-through"
                        )}
                      >
                        {task.title}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] capitalize text-muted-foreground">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            task.priority === "high"
                              ? "bg-destructive"
                              : task.priority === "medium"
                                ? "bg-amber-400"
                                : "bg-muted-foreground/50"
                          )}
                        />
                        {task.priority}
                      </span>
                      <Badge variant="outline">{task.category}</Badge>
                      {linkedGoal && (
                        <Badge variant="default" className="text-[10px]">
                          {linkedGoal.title}
                        </Badge>
                      )}
                    </div>
                    {task.description && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {task.description}
                      </p>
                    )}
                    {task.due_date && (
                      <p
                        className={cn(
                          "mt-1 font-mono text-[11px]",
                          isOverdue ? "text-destructive" : "text-muted-foreground"
                        )}
                      >
                        Due {formatDisplayDate(task.due_date, "MMM d, yyyy")}
                        {isOverdue ? " · Overdue" : ""}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => openEdit(task)}
                    aria-label="Edit task"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => deleteTask(task)}
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    aria-label="Delete task"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task Modal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingTask ? "Edit Task" : "Create Task"}</DialogTitle>
            <DialogDescription>Set priority, category, and deadline.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="t-title">Title</Label>
              <Input
                id="t-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ship landing page copy"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="t-desc">Description</Label>
              <Textarea
                id="t-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Context or acceptance criteria..."
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <Select
                  value={priority}
                  onValueChange={(v) => setPriority(v as TaskPriority)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="t-cat">Category</Label>
                <Input
                  id="t-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Work, Health..."
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="t-due">Deadline</Label>
                <Input
                  id="t-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
            </div>

            {goals.length > 0 && (
              <div className="space-y-1.5">
                <Label>Link to Goal (optional)</Label>
                <Select value={goalId} onValueChange={setGoalId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No linked goal</SelectItem>
                    {goals.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.title} ({g.timeframe})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Task"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
