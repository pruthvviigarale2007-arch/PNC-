import { useCallback, useEffect, useMemo, useState } from "react";
import { eachDayOfInterval, endOfMonth, format, startOfMonth } from "date-fns";
import { Check, Flame, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { getMonthBounds, toISODate } from "@/lib/date";
import { calculateHabitStreaks } from "@/lib/discipline";
import { recalculateDisciplineAndAchievements } from "@/lib/sync";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import type { NoZeroDay } from "@/types/database";
import { cn } from "@/lib/utils";

const CATEGORIES = [
  "Fitness",
  "Learning",
  "Productivity",
  "Mindset",
  "Health",
  "Personal development",
];

export function NoZeroDaysPage() {
  const { user } = useAuth();
  const todayISO = toISODate();

  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<NoZeroDay[]>([]);
  const [actionDate, setActionDate] = useState(todayISO);
  const [meaningfulAction, setMeaningfulAction] = useState("");
  const [category, setCategory] = useState("Personal development");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("no_zero_days")
      .select("*")
      .eq("user_id", user.id)
      .order("action_date", { ascending: false });

    if (error) toast.error(error.message);
    setEntries((data || []) as NoZeroDay[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRecordAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!meaningfulAction.trim()) {
      toast.error("Describe the meaningful action you took.");
      return;
    }

    setSaving(true);
    const { data, error } = await supabase
      .from("no_zero_days")
      .upsert(
        {
          user_id: user.id,
          action_date: actionDate || todayISO,
          meaningful_action: meaningfulAction.trim(),
          category,
          completed: true,
        },
        { onConflict: "user_id,action_date" }
      )
      .select("*")
      .single();

    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }

    setEntries((prev) => {
      const rest = prev.filter((item) => item.action_date !== (actionDate || todayISO));
      return [data as NoZeroDay, ...rest].sort((a, b) =>
        b.action_date.localeCompare(a.action_date)
      );
    });
    setMeaningfulAction("");
    toast.success("No Zero Day locked in!");
    await recalculateDisciplineAndAchievements(user.id, "no_zero_day_logged");
  };

  const deleteEntry = async (id: string) => {
    if (!user) return;
    const { error } = await supabase.from("no_zero_days").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setEntries((prev) => prev.filter((e) => e.id !== id));
    toast.success("Entry removed.");
    await recalculateDisciplineAndAchievements(user.id, "no_zero_day_deleted");
  };

  const stats = useMemo(() => {
    const completedDates = entries.filter((e) => e.completed).map((e) => e.action_date);
    const streaks = calculateHabitStreaks(completedDates, todayISO);
    const { startISO, endISO } = getMonthBounds();
    const monthDaysElapsed = Math.max(1, new Date().getDate());
    const monthDone = completedDates.filter(
      (d) => d >= startISO && d <= endISO
    ).length;
    const monthlyRate = Math.min(100, Math.round((monthDone / monthDaysElapsed) * 100));
    const doneToday = completedDates.includes(todayISO);

    return {
      total: completedDates.length,
      currentStreak: streaks.currentStreak,
      longestStreak: streaks.longestStreak,
      monthlyRate,
      doneToday,
    };
  }, [entries, todayISO]);

  const calendarDays = useMemo(() => {
    const start = startOfMonth(new Date());
    const end = endOfMonth(new Date());
    const entryMap = new Map(entries.map((e) => [e.action_date, e]));
    return eachDayOfInterval({ start, end }).map((d) => {
      const iso = toISODate(d);
      return {
        iso,
        day: format(d, "d"),
        entry: entryMap.get(iso) || null,
      };
    });
  }, [entries]);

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
        title="No Zero Days"
        description="One meaningful action every single day—even on low-energy days—keeps your momentum unbroken."
      />

      {/* Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Consecutive Streak</p>
            <p className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-semibold">
              <Flame className="h-5 w-5 text-amber-400" />
              {stats.currentStreak}d
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Longest Streak</p>
            <p className="mt-1 font-mono text-2xl font-semibold">{stats.longestStreak}d</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Monthly Completion Rate</p>
            <p className="mt-1 font-mono text-2xl font-semibold">{stats.monthlyRate}%</p>
            <Progress value={stats.monthlyRate} className="mt-2" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Today's Status</p>
            <div className="mt-2">
              <Badge variant={stats.doneToday ? "success" : "warning"}>
                {stats.doneToday ? "Non-Zero Day Secured" : "Action Pending Today"}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Log Action + Monthly Calendar */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Record Meaningful Action
            </CardTitle>
            <CardDescription>
              Read 5 pages, did 15 push-ups, drafted 100 words, or took a recovery walk—it counts.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRecordAction} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="nzd-date">Date</Label>
                  <Input
                    id="nzd-date"
                    type="date"
                    value={actionDate}
                    onChange={(e) => setActionDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Select value={category} onValueChange={setCategory}>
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
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="nzd-action">What meaningful action did you take?</Label>
                <Input
                  id="nzd-action"
                  value={meaningfulAction}
                  onChange={(e) => setMeaningfulAction(e.target.value)}
                  placeholder="e.g., Walked 4km and reviewed tomorrow's sprint"
                  required
                />
              </div>

              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Check className="h-4 w-4" /> Mark Day Completed
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              {format(new Date(), "MMMM yyyy")} Consistency Calendar
            </CardTitle>
            <CardDescription>
              {stats.total} total No Zero Days logged
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-2">
              {calendarDays.map((d) => (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setActionDate(d.iso)}
                  title={d.entry ? `${d.iso}: ${d.entry.meaningful_action}` : d.iso}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-md border py-2 font-mono text-xs transition-colors",
                    d.entry
                      ? "border-primary bg-primary/20 text-foreground"
                      : "border-border bg-background/40 text-muted-foreground hover:border-primary/40"
                  )}
                >
                  <span>{d.day}</span>
                  {d.entry && <Check className="mt-0.5 h-3 w-3 text-primary" />}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* History List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Recorded Actions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {entries.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No No Zero Days recorded yet. Log your first action above!
            </p>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between rounded-md border border-border bg-background/50 px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{entry.meaningful_action}</p>
                    <p className="text-[11px] text-muted-foreground">{entry.category}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-mono text-muted-foreground">{entry.action_date}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => deleteEntry(entry.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
