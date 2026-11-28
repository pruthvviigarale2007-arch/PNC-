import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Download,
  Flame,
  Loader2,
  Plus,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { addDaysISO, daysBetweenISO, formatDisplayDate, toISODate } from "@/lib/date";
import { calculateHabitStreaks } from "@/lib/discipline";
import { recalculateDisciplineAndAchievements } from "@/lib/sync";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import type {
  ChallengeDailyCheckin,
  ChallengeObjective,
  ChallengeWeeklyMilestone,
  JournalMood,
  TransformationChallenge,
} from "@/types/database";
import { cn } from "@/lib/utils";

const PHASES = [
  {
    phase: 1 as const,
    name: "Phase 1: Foundation (Days 1–30)",
    focus: [
      "Establish core habits",
      "Improve sleep schedule",
      "Begin consistent workouts",
      "Reduce unnecessary screen time",
      "Start daily journaling",
      "Build a repeatable daily routine",
    ],
  },
  {
    phase: 2 as const,
    name: "Phase 2: Discipline (Days 31–60)",
    focus: [
      "Improve daily consistency",
      "Increase workout frequency & progressive overload",
      "Learn new high-value skills",
      "Complete weekly goals reliably",
      "Deepen focus & productivity",
    ],
  },
  {
    phase: 3 as const,
    name: "Phase 3: Transformation (Days 61–90)",
    focus: [
      "Maintain peak consistency",
      "Complete major 90-day objectives",
      "Review progress & metrics",
      "Reinforce weak areas",
      "Plan your next chapter",
    ],
  },
];

const CHALLENGE_CATEGORIES = [
  "Discipline",
  "Fitness",
  "Productivity",
  "Mindset",
  "Learning",
  "Lifestyle",
];

const MOODS: JournalMood[] = [
  "Happy",
  "Motivated",
  "Productive",
  "Neutral",
  "Sad",
  "Stressed",
];

export function ChallengePage() {
  const { user } = useAuth();
  const todayISO = toISODate();

  const [loading, setLoading] = useState(true);
  const [challenges, setChallenges] = useState<TransformationChallenge[]>([]);
  const [objectives, setObjectives] = useState<ChallengeObjective[]>([]);
  const [checkins, setCheckins] = useState<ChallengeDailyCheckin[]>([]);
  const [weeklyMilestones, setWeeklyMilestones] = useState<ChallengeWeeklyMilestone[]>([]);

  // Report aggregate counts from real DB tables
  const [reportMetrics, setReportMetrics] = useState({
    habitsCompleted: 0,
    tasksCompleted: 0,
    workouts: 0,
    goalsAchieved: 0,
    journalEntries: 0,
    finalDisciplineScore: 0,
  });

  // Create challenge dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [cName, setCName] = useState("90-Day Personal Transformation");
  const [cDesc, setCDesc] = useState("");
  const [cStart, setCStart] = useState(todayISO);
  const [cCategories, setCCategories] = useState<string[]>(["Discipline", "Fitness"]);
  const [cObjTitle, setCObjTitle] = useState("");

  // Daily check-in form
  const [completedHabits, setCompletedHabits] = useState(true);
  const [finishedMit, setFinishedMit] = useState(true);
  const [exercisedOrRecovered, setExercisedOrRecovered] = useState(true);
  const [learnedSomething, setLearnedSomething] = useState(true);
  const [dayRating, setDayRating] = useState(4);
  const [checkinMood, setCheckinMood] = useState<JournalMood>("Productive");
  const [checkinNotes, setCheckinNotes] = useState("");
  const [savingCheckin, setSavingCheckin] = useState(false);

  // New objective & weekly milestone inputs
  const [objPhase, setObjPhase] = useState<"1" | "2" | "3">("1");
  const [objTitle, setObjTitle] = useState("");
  const [objMetric, setObjMetric] = useState("");

  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [weekTitle, setWeekTitle] = useState("");
  const [weekTarget, setWeekTarget] = useState("");
  const [finalReflection, setFinalReflection] = useState("");

  const activeChallenge = useMemo(
    () => challenges.find((c) => c.status === "active") || challenges[0] || null,
    [challenges]
  );

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [cRes, oRes, chRes, wmRes, hcRes, tRes, wRes, gRes, jRes, dsRes] =
      await Promise.all([
        supabase
          .from("transformation_challenges")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
        supabase.from("challenge_objectives").select("*").eq("user_id", user.id),
        supabase
          .from("challenge_daily_checkins")
          .select("*")
          .eq("user_id", user.id)
          .order("checkin_date", { ascending: false }),
        supabase
          .from("challenge_weekly_milestones")
          .select("*")
          .eq("user_id", user.id)
          .order("week_number", { ascending: true }),
        supabase
          .from("habit_completions")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id),
        supabase
          .from("tasks")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("completed", true),
        supabase
          .from("workout_sessions")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id),
        supabase
          .from("goals")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("status", "completed"),
        supabase
          .from("journal_entries")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id),
        supabase
          .from("discipline_daily_scores")
          .select("total_score")
          .eq("user_id", user.id)
          .order("score_date", { ascending: false })
          .limit(1),
      ]);

    const cList = (cRes.data || []) as TransformationChallenge[];
    setChallenges(cList);
    setObjectives((oRes.data || []) as ChallengeObjective[]);
    setCheckins((chRes.data || []) as ChallengeDailyCheckin[]);
    setWeeklyMilestones((wmRes.data || []) as ChallengeWeeklyMilestone[]);
    setReportMetrics({
      habitsCompleted: hcRes.count || 0,
      tasksCompleted: tRes.count || 0,
      workouts: wRes.count || 0,
      goalsAchieved: gRes.count || 0,
      journalEntries: jRes.count || 0,
      finalDisciplineScore: Number(dsRes.data?.[0]?.total_score || 0),
    });
    if (cList[0]?.final_reflection) {
      setFinalReflection(cList[0].final_reflection);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const challengeEndDate = useMemo(() => addDaysISO(cStart || todayISO, 89), [cStart, todayISO]);

  const challengeStats = useMemo(() => {
    if (!activeChallenge) return null;
    const chCheckins = checkins.filter((c) => c.challenge_id === activeChallenge.id);
    const chObjs = objectives.filter((o) => o.challenge_id === activeChallenge.id);
    const daysElapsed = Math.max(
      1,
      Math.min(90, daysBetweenISO(activeChallenge.start_date, todayISO) + 1)
    );
    const daysRemaining = Math.max(0, 90 - daysElapsed);
    const currentPhase: 1 | 2 | 3 =
      daysElapsed <= 30 ? 1 : daysElapsed <= 60 ? 2 : 3;
    const checkedInToday = chCheckins.some((c) => c.checkin_date === todayISO);
    const checkinStreak = calculateHabitStreaks(
      chCheckins.map((c) => c.checkin_date),
      todayISO
    ).currentStreak;
    const pct = Math.round((chCheckins.length / 90) * 100);

    return {
      chCheckins,
      chObjs,
      daysElapsed,
      daysRemaining,
      currentPhase,
      checkedInToday,
      checkinStreak,
      pct,
    };
  }, [activeChallenge, checkins, objectives, todayISO]);

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !cName.trim()) return;

    setCreating(true);
    const start = cStart || todayISO;
    const end = addDaysISO(start, 89);

    const { data: created, error } = await supabase
      .from("transformation_challenges")
      .insert({
        user_id: user.id,
        name: cName.trim(),
        description: cDesc.trim(),
        start_date: start,
        end_date: end,
        categories: cCategories,
        status: "active",
        starting_discipline_score: reportMetrics.finalDisciplineScore,
      })
      .select("*")
      .single();

    if (error || !created) {
      setCreating(false);
      toast.error(error?.message || "Failed to create challenge.");
      return;
    }

    if (cObjTitle.trim()) {
      await supabase.from("challenge_objectives").insert({
        user_id: user.id,
        challenge_id: (created as TransformationChallenge).id,
        phase: 1,
        title: cObjTitle.trim(),
        target_metric: "100%",
        target_value: 100,
      });
    }

    setCreating(false);
    setCreateOpen(false);
    setCDesc("");
    setCObjTitle("");
    toast.success("90-Day Transformation Challenge started!");
    await loadData();
  };

  const handleDailyCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeChallenge || !challengeStats) return;

    setSavingCheckin(true);
    const { data, error } = await supabase
      .from("challenge_daily_checkins")
      .upsert(
        {
          user_id: user.id,
          challenge_id: activeChallenge.id,
          checkin_date: todayISO,
          day_number: challengeStats.daysElapsed,
          completed_habits: completedHabits,
          finished_mit: finishedMit,
          exercised_or_recovered: exercisedOrRecovered,
          learned_something: learnedSomething,
          day_rating: dayRating,
          mood: checkinMood,
          notes: checkinNotes.trim(),
        },
        { onConflict: "challenge_id,checkin_date" }
      )
      .select("*")
      .single();

    setSavingCheckin(false);
    if (error) {
      toast.error(error.message);
      return;
    }

    setCheckins((prev) => {
      const rest = prev.filter(
        (c) => !(c.challenge_id === activeChallenge.id && c.checkin_date === todayISO)
      );
      return [data as ChallengeDailyCheckin, ...rest];
    });
    toast.success(`Day ${challengeStats.daysElapsed} check-in recorded.`);
  };

  const addObjective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeChallenge || !objTitle.trim()) return;

    const { data, error } = await supabase
      .from("challenge_objectives")
      .insert({
        user_id: user.id,
        challenge_id: activeChallenge.id,
        phase: Number(objPhase) as 1 | 2 | 3,
        title: objTitle.trim(),
        target_metric: objMetric.trim() || "Completed",
      })
      .select("*")
      .single();

    if (error) {
      toast.error(error.message);
      return;
    }
    setObjectives((prev) => [...prev, data as ChallengeObjective]);
    setObjTitle("");
    setObjMetric("");
    toast.success("Objective added.");
  };

  const toggleObjective = async (obj: ChallengeObjective) => {
    const next = !obj.completed;
    const { data, error } = await supabase
      .from("challenge_objectives")
      .update({
        completed: next,
        current_progress: next ? obj.target_value : 0,
      })
      .eq("id", obj.id)
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setObjectives((prev) =>
      prev.map((o) => (o.id === obj.id ? (data as ChallengeObjective) : o))
    );
  };

  const addWeeklyMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeChallenge || !weekTitle.trim()) return;

    const { data, error } = await supabase
      .from("challenge_weekly_milestones")
      .insert({
        user_id: user.id,
        challenge_id: activeChallenge.id,
        week_number: selectedWeek,
        title: weekTitle.trim(),
        target_description: weekTarget.trim(),
      })
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setWeeklyMilestones((prev) => [...prev, data as ChallengeWeeklyMilestone]);
    setWeekTitle("");
    setWeekTarget("");
    toast.success(`Week ${selectedWeek} milestone added.`);
  };

  const toggleWeeklyMilestone = async (m: ChallengeWeeklyMilestone) => {
    const next = !m.completed;
    const { data, error } = await supabase
      .from("challenge_weekly_milestones")
      .update({
        completed: next,
        completed_at: next ? new Date().toISOString() : null,
      })
      .eq("id", m.id)
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setWeeklyMilestones((prev) =>
      prev.map((x) => (x.id === m.id ? (data as ChallengeWeeklyMilestone) : x))
    );
  };

  const completeChallenge = async () => {
    if (!user || !activeChallenge) return;
    const { data, error } = await supabase
      .from("transformation_challenges")
      .update({
        status: "completed",
        final_discipline_score: reportMetrics.finalDisciplineScore,
        final_reflection: finalReflection.trim(),
        completed_at: new Date().toISOString(),
      })
      .eq("id", activeChallenge.id)
      .select("*")
      .single();

    if (error) {
      toast.error(error.message);
      return;
    }
    setChallenges((prev) =>
      prev.map((c) => (c.id === activeChallenge.id ? (data as TransformationChallenge) : c))
    );
    toast.success("90-Day Transformation Challenge marked completed!");
    await recalculateDisciplineAndAchievements(user.id, "challenge_completed");
  };

  const exportTransformationReport = () => {
    if (!activeChallenge || !challengeStats) return;
    const report = {
      challenge: activeChallenge.name,
      startDate: activeChallenge.start_date,
      endDate: activeChallenge.end_date,
      startingDisciplineScore: activeChallenge.starting_discipline_score ?? 0,
      finalDisciplineScore:
        activeChallenge.final_discipline_score ?? reportMetrics.finalDisciplineScore,
      totalHabitsCompleted: reportMetrics.habitsCompleted,
      totalTasksCompleted: reportMetrics.tasksCompleted,
      totalWorkouts: reportMetrics.workouts,
      goalsAchieved: reportMetrics.goalsAchieved,
      journalEntriesWritten: reportMetrics.journalEntries,
      challengeCompletionPct: challengeStats.pct,
      completedObjectives: challengeStats.chObjs.filter((o) => o.completed).map((o) => o.title),
      personalReflection: finalReflection,
      exportedAt: new Date().toISOString(),
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pnc-90-day-report-${todayISO}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Transformation report exported.");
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
        title="90-Day Transformation Challenge"
        description="Three 30-day phases, daily check-ins, 13 weekly sprints, and a final transformation report."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New 90-Day Challenge
          </Button>
        }
      />

      {!activeChallenge || !challengeStats ? (
        <EmptyState
          icon={Flame}
          title="No 90-Day Transformation Challenge yet"
          description="Commit to a structured 90-day personal transformation across Foundation, Discipline, and Transformation phases."
          action={
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Start 90-Day Challenge
            </Button>
          }
        />
      ) : (
        <>
          {/* Challenge Overview Banner */}
          <Card>
            <CardContent className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-5">
              <div className="lg:col-span-2">
                <div className="flex items-center gap-2">
                  <Badge variant={activeChallenge.status === "completed" ? "success" : "default"}>
                    {activeChallenge.status}
                  </Badge>
                  <Badge variant="outline">Phase {challengeStats.currentPhase} of 3</Badge>
                </div>
                <h2 className="mt-2 text-lg font-semibold">{activeChallenge.name}</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDisplayDate(activeChallenge.start_date)} →{" "}
                  {formatDisplayDate(activeChallenge.end_date)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Days Elapsed / Left</p>
                <p className="mt-1 font-mono text-2xl font-semibold">
                  {challengeStats.daysElapsed}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    / {challengeStats.daysRemaining}d left
                  </span>
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Check-In Streak</p>
                <p className="mt-1 font-mono text-2xl font-semibold">
                  {challengeStats.checkinStreak}d
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Today: {challengeStats.checkedInToday ? "Completed" : "Pending"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Challenge Progress</p>
                <p className="mt-1 font-mono text-2xl font-semibold">{challengeStats.pct}%</p>
                <Progress value={challengeStats.pct} className="mt-2" />
              </div>
            </CardContent>
          </Card>

          <Tabs defaultValue="checkin">
            <TabsList className="flex-wrap">
              <TabsTrigger value="checkin">Daily Check-In</TabsTrigger>
              <TabsTrigger value="phases">3 Phases & Objectives</TabsTrigger>
              <TabsTrigger value="weekly">13 Weekly Periods</TabsTrigger>
              <TabsTrigger value="report">Transformation Report</TabsTrigger>
            </TabsList>

            {/* Daily Check-In */}
            <TabsContent value="checkin" className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">
                    Day {challengeStats.daysElapsed} Check-In ({todayISO})
                  </CardTitle>
                  <CardDescription>
                    Answer honestly to maintain your transformation momentum.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleDailyCheckin} className="space-y-4">
                    {[
                      {
                        label: "1. Did I complete my planned habits?",
                        checked: completedHabits,
                        onChange: setCompletedHabits,
                      },
                      {
                        label: "2. Did I finish my most important task?",
                        checked: finishedMit,
                        onChange: setFinishedMit,
                      },
                      {
                        label: "3. Did I exercise or follow my recovery plan?",
                        checked: exercisedOrRecovered,
                        onChange: setExercisedOrRecovered,
                      },
                      {
                        label: "4. Did I learn something today?",
                        checked: learnedSomething,
                        onChange: setLearnedSomething,
                      },
                    ].map((q) => (
                      <label
                        key={q.label}
                        className="flex cursor-pointer items-center gap-3 rounded-md border border-border bg-background/50 p-3 text-xs font-medium"
                      >
                        <Checkbox
                          checked={q.checked}
                          onCheckedChange={(v) => q.onChange(Boolean(v))}
                        />
                        <span>{q.label}</span>
                      </label>
                    ))}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>5. How was my day? (1–5)</Label>
                        <Select
                          value={String(dayRating)}
                          onValueChange={(v) => setDayRating(Number(v))}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="5">5 — Exceptional</SelectItem>
                            <SelectItem value="4">4 — Strong</SelectItem>
                            <SelectItem value="3">3 — Solid</SelectItem>
                            <SelectItem value="2">2 — Challenging</SelectItem>
                            <SelectItem value="1">1 — Tough</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>Mood</Label>
                        <Select
                          value={checkinMood}
                          onValueChange={(v) => setCheckinMood(v as JournalMood)}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {MOODS.map((m) => (
                              <SelectItem key={m} value={m}>
                                {m}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label>Daily notes</Label>
                      <Textarea
                        rows={2}
                        value={checkinNotes}
                        onChange={(e) => setCheckinNotes(e.target.value)}
                        placeholder="Key observation or adjustment for tomorrow..."
                      />
                    </div>

                    <Button type="submit" className="w-full" disabled={savingCheckin}>
                      {savingCheckin ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : challengeStats.checkedInToday ? (
                        "Update Today's Check-In"
                      ) : (
                        "Submit Daily Check-In"
                      )}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Recent Check-Ins</CardTitle>
                  <CardDescription>
                    {challengeStats.chCheckins.length} of 90 days checked in
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {challengeStats.chCheckins.length === 0 ? (
                    <p className="py-8 text-center text-xs text-muted-foreground">
                      Submit your Day 1 check-in to start logging daily momentum.
                    </p>
                  ) : (
                    challengeStats.chCheckins.slice(0, 10).map((ci) => (
                      <div
                        key={ci.id}
                        className="rounded-md border border-border bg-background/50 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold">
                            Day {ci.day_number} · {ci.checkin_date}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline">{ci.mood}</Badge>
                            <Badge variant="default">{ci.day_rating}/5</Badge>
                          </div>
                        </div>
                        {ci.notes && (
                          <p className="mt-1 text-muted-foreground">{ci.notes}</p>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* 3 Phases & Objectives */}
            <TabsContent value="phases" className="space-y-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Add Personal Objective</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={addObjective} className="grid gap-2 sm:grid-cols-12">
                    <Select
                      value={objPhase}
                      onValueChange={(v) => setObjPhase(v as "1" | "2" | "3")}
                    >
                      <SelectTrigger className="sm:col-span-3">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">Phase 1 (Days 1–30)</SelectItem>
                        <SelectItem value="2">Phase 2 (Days 31–60)</SelectItem>
                        <SelectItem value="3">Phase 3 (Days 61–90)</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      className="sm:col-span-5"
                      placeholder="Objective title..."
                      value={objTitle}
                      onChange={(e) => setObjTitle(e.target.value)}
                    />
                    <Input
                      className="sm:col-span-2"
                      placeholder="Target metric"
                      value={objMetric}
                      onChange={(e) => setObjMetric(e.target.value)}
                    />
                    <Button type="submit" className="sm:col-span-2">
                      Add
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <div className="grid gap-4 lg:grid-cols-3">
                {PHASES.map((p) => {
                  const phaseObjs = challengeStats.chObjs.filter((o) => o.phase === p.phase);
                  const isCurrent = challengeStats.currentPhase === p.phase;
                  return (
                    <Card
                      key={p.phase}
                      className={cn(isCurrent && "border-primary/50")}
                    >
                      <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-sm">{p.name}</CardTitle>
                          {isCurrent && <Badge variant="default">Active</Badge>}
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3 text-xs">
                        <ul className="space-y-1 text-muted-foreground">
                          {p.focus.map((item) => (
                            <li key={item}>• {item}</li>
                          ))}
                        </ul>
                        <div className="space-y-1.5 border-t border-border pt-3">
                          <p className="font-medium text-foreground">
                            Objectives ({phaseObjs.filter((o) => o.completed).length}/
                            {phaseObjs.length})
                          </p>
                          {phaseObjs.map((obj) => (
                            <button
                              key={obj.id}
                              type="button"
                              onClick={() => toggleObjective(obj)}
                              className="flex w-full items-center justify-between rounded border border-border/60 bg-background/50 px-2.5 py-1.5 text-left"
                            >
                              <div className="flex items-center gap-2">
                                {obj.completed ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                                ) : (
                                  <Circle className="h-3.5 w-3.5 text-muted-foreground" />
                                )}
                                <span className={cn(obj.completed && "line-through text-muted-foreground")}>
                                  {obj.title}
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {obj.target_metric}
                              </span>
                            </button>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </TabsContent>

            {/* 13 Weekly Periods */}
            <TabsContent value="weekly" className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: 13 }, (_, i) => i + 1).map((wk) => {
                  const wkItems = weeklyMilestones.filter(
                    (m) => m.challenge_id === activeChallenge.id && m.week_number === wk
                  );
                  return (
                    <button
                      key={wk}
                      type="button"
                      onClick={() => setSelectedWeek(wk)}
                      className={cn(
                        "rounded-md border px-3 py-1.5 font-mono text-xs transition-colors",
                        selectedWeek === wk
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      )}
                    >
                      W{wk} {wk === 13 ? "(6d)" : "(7d)"}
                      {wkItems.length > 0 ? ` · ${wkItems.filter((x) => x.completed).length}/${wkItems.length}` : ""}
                    </button>
                  );
                })}
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">
                    Week {selectedWeek} Review & Milestones{" "}
                    {selectedWeek === 13 ? "(Final 6-Day Sprint: Days 85–90)" : `(Days ${(selectedWeek - 1) * 7 + 1}–${selectedWeek * 7})`}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form onSubmit={addWeeklyMilestone} className="grid gap-2 sm:grid-cols-12">
                    <Input
                      className="sm:col-span-5"
                      placeholder="Weekly milestone title..."
                      value={weekTitle}
                      onChange={(e) => setWeekTitle(e.target.value)}
                    />
                    <Input
                      className="sm:col-span-5"
                      placeholder="Target / review criteria..."
                      value={weekTarget}
                      onChange={(e) => setWeekTarget(e.target.value)}
                    />
                    <Button type="submit" className="sm:col-span-2">
                      Add Target
                    </Button>
                  </form>

                  <div className="space-y-2">
                    {weeklyMilestones
                      .filter(
                        (m) =>
                          m.challenge_id === activeChallenge.id &&
                          m.week_number === selectedWeek
                      )
                      .map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleWeeklyMilestone(m)}
                          className="flex w-full items-center justify-between rounded-md border border-border bg-background/50 px-3 py-2.5 text-left text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            {m.completed ? (
                              <CheckCircle2 className="h-4 w-4 text-primary" />
                            ) : (
                              <Circle className="h-4 w-4 text-muted-foreground" />
                            )}
                            <div>
                              <p className={cn("font-medium", m.completed && "line-through text-muted-foreground")}>
                                {m.title}
                              </p>
                              {m.target_description && (
                                <p className="text-[11px] text-muted-foreground">
                                  {m.target_description}
                                </p>
                              )}
                            </div>
                          </div>
                          <Badge variant={m.completed ? "success" : "outline"}>
                            {m.completed ? "Completed" : "In Progress"}
                          </Badge>
                        </button>
                      ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Final Transformation Report */}
            <TabsContent value="report" className="space-y-4">
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Trophy className="h-4 w-4 text-primary" />
                      90-Day Transformation Report
                    </CardTitle>
                    <CardDescription>
                      Live database metrics across your 90-day transformation period.
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={exportTransformationReport}>
                      <Download className="h-3.5 w-3.5" /> Export Report
                    </Button>
                    {activeChallenge.status !== "completed" && (
                      <Button size="sm" onClick={completeChallenge}>
                        Complete Challenge
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-md border border-border bg-background/50 p-3">
                      <p className="text-xs text-muted-foreground">Starting → Final Score</p>
                      <p className="mt-1 font-mono text-lg font-semibold">
                        {activeChallenge.starting_discipline_score ?? 0} →{" "}
                        <span className="text-primary">
                          {activeChallenge.final_discipline_score ??
                            reportMetrics.finalDisciplineScore}
                        </span>
                      </p>
                    </div>
                    <div className="rounded-md border border-border bg-background/50 p-3">
                      <p className="text-xs text-muted-foreground">Habits / Tasks Completed</p>
                      <p className="mt-1 font-mono text-lg font-semibold">
                        {reportMetrics.habitsCompleted} / {reportMetrics.tasksCompleted}
                      </p>
                    </div>
                    <div className="rounded-md border border-border bg-background/50 p-3">
                      <p className="text-xs text-muted-foreground">Workouts / Goals Achieved</p>
                      <p className="mt-1 font-mono text-lg font-semibold">
                        {reportMetrics.workouts} / {reportMetrics.goalsAchieved}
                      </p>
                    </div>
                    <div className="rounded-md border border-border bg-background/50 p-3">
                      <p className="text-xs text-muted-foreground">Journal Entries / Check-Ins</p>
                      <p className="mt-1 font-mono text-lg font-semibold">
                        {reportMetrics.journalEntries} / {challengeStats.chCheckins.length}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Personal Reflections & Next Chapter Plan</Label>
                    <Textarea
                      rows={4}
                      value={finalReflection}
                      onChange={(e) => setFinalReflection(e.target.value)}
                      placeholder="Summarize your transformation, habits locked in, and goals for your next 90-day chapter..."
                    />
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}

      {/* Create Challenge Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start 90-Day Transformation Challenge</DialogTitle>
            <DialogDescription>
              End date is automatically calculated 90 days from your start date.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateChallenge} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Challenge Name</Label>
              <Input
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={2}
                value={cDesc}
                onChange={(e) => setCDesc(e.target.value)}
                placeholder="What does winning the next 90 days look like?"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Start Date</Label>
                <Input
                  type="date"
                  value={cStart}
                  onChange={(e) => setCStart(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>End Date (Auto 90 days)</Label>
                <Input type="date" value={challengeEndDate} disabled />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Categories</Label>
              <div className="flex flex-wrap gap-1.5">
                {CHALLENGE_CATEGORIES.map((cat) => {
                  const active = cCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setCCategories((prev) =>
                          active ? prev.filter((c) => c !== cat) : [...prev, cat]
                        )
                      }
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-xs",
                        active
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border text-muted-foreground"
                      )}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Initial Phase 1 Objective (optional)</Label>
              <Input
                value={cObjTitle}
                onChange={(e) => setCObjTitle(e.target.value)}
                placeholder="e.g., Wake up at 6 AM and train 4x/week"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Launch Challenge"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
