import { useCallback, useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import {
  Dumbbell,
  Flame,
  Loader2,
  Play,
  Plus,
  Ruler,
  Trash2,
  Trophy,
} from "lucide-react";
import {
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
import { getMonthBounds, getWeekBounds, toISODate } from "@/lib/date";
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
  BodyMetric,
  MuscleGroup,
  RoutineExercise,
  WorkoutExercise,
  WorkoutRoutine,
  WorkoutSession,
} from "@/types/database";
import { cn } from "@/lib/utils";

const MUSCLE_GROUPS: MuscleGroup[] = [
  "Chest",
  "Back",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Legs",
  "Abs",
  "Cardio",
];

interface DraftExercise {
  exercise_name: string;
  muscle_group: MuscleGroup;
  sets: number;
  reps: number;
  weight_kg: number;
}

export function GymTrackerPage() {
  const { user } = useAuth();
  const todayISO = toISODate();

  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [exercises, setExercises] = useState<WorkoutExercise[]>([]);
  const [bodyMetrics, setBodyMetrics] = useState<BodyMetric[]>([]);
  const [routines, setRoutines] = useState<WorkoutRoutine[]>([]);
  const [routineExercises, setRoutineExercises] = useState<RoutineExercise[]>([]);

  // Workout session modal
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [savingSession, setSavingSession] = useState(false);
  const [sessionTitle, setSessionTitle] = useState("Push / Strength Session");
  const [workoutDate, setWorkoutDate] = useState(todayISO);
  const [selectedMuscles, setSelectedMuscles] = useState<MuscleGroup[]>(["Chest"]);
  const [durationMinutes, setDurationMinutes] = useState("45");
  const [sessionNotes, setSessionNotes] = useState("");
  const [selectedRoutineId, setSelectedRoutineId] = useState<string>("none");
  const [draftExercises, setDraftExercises] = useState<DraftExercise[]>([
    { exercise_name: "Bench Press", muscle_group: "Chest", sets: 4, reps: 8, weight_kg: 60 },
  ]);

  // Body metric modal
  const [bodyModalOpen, setBodyModalOpen] = useState(false);
  const [savingBody, setSavingBody] = useState(false);
  const [metricDate, setMetricDate] = useState(todayISO);
  const [bodyWeight, setBodyWeight] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [chestCm, setChestCm] = useState("");
  const [waistCm, setWaistCm] = useState("");
  const [armCm, setArmCm] = useState("");
  const [bodyNotes, setBodyNotes] = useState("");

  // Routine modal
  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [savingRoutine, setSavingRoutine] = useState(false);
  const [routineName, setRoutineName] = useState("");
  const [routineDesc, setRoutineDesc] = useState("");
  const [routineDraftEx, setRoutineDraftEx] = useState<DraftExercise[]>([
    { exercise_name: "Barbell Squat", muscle_group: "Legs", sets: 4, reps: 8, weight_kg: 80 },
  ]);

  // Analytics exercise selector
  const [selectedExerciseChart, setSelectedExerciseChart] = useState<string>("");

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [sRes, eRes, bRes, rRes, reRes] = await Promise.all([
      supabase
        .from("workout_sessions")
        .select("*")
        .eq("user_id", user.id)
        .order("workout_date", { ascending: false }),
      supabase
        .from("workout_exercises")
        .select("*")
        .eq("user_id", user.id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("body_metrics")
        .select("*")
        .eq("user_id", user.id)
        .order("recorded_date", { ascending: false }),
      supabase
        .from("workout_routines")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("routine_exercises")
        .select("*")
        .eq("user_id", user.id)
        .order("sort_order", { ascending: true }),
    ]);

    setSessions((sRes.data || []) as WorkoutSession[]);
    setExercises((eRes.data || []) as WorkoutExercise[]);
    setBodyMetrics((bRes.data || []) as BodyMetric[]);
    setRoutines((rRes.data || []) as WorkoutRoutine[]);
    setRoutineExercises((reRes.data || []) as RoutineExercise[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openSessionModal = (routine?: WorkoutRoutine) => {
    setWorkoutDate(todayISO);
    setDurationMinutes("50");
    setSessionNotes("");
    if (routine) {
      setSelectedRoutineId(routine.id);
      setSessionTitle(routine.name);
      setSelectedMuscles(
        routine.muscle_groups.length > 0 ? routine.muscle_groups : ["Chest"]
      );
      const rEx = routineExercises.filter((re) => re.routine_id === routine.id);
      setDraftExercises(
        rEx.length > 0
          ? rEx.map((re) => ({
              exercise_name: re.exercise_name,
              muscle_group: re.muscle_group,
              sets: re.target_sets,
              reps: re.target_reps,
              weight_kg: Number(re.target_weight_kg),
            }))
          : [{ exercise_name: "", muscle_group: "Chest", sets: 3, reps: 10, weight_kg: 20 }]
      );
    } else {
      setSelectedRoutineId("none");
      setSessionTitle("Workout Session");
      setSelectedMuscles(["Chest"]);
      setDraftExercises([
        { exercise_name: "", muscle_group: "Chest", sets: 3, reps: 10, weight_kg: 20 },
      ]);
    }
    setSessionModalOpen(true);
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const validExercises = draftExercises.filter((ex) => ex.exercise_name.trim());
    if (validExercises.length === 0) {
      toast.error("Add at least one exercise.");
      return;
    }

    const totalVolume = validExercises.reduce(
      (sum, ex) => sum + Math.max(0, ex.sets) * Math.max(0, ex.reps) * Math.max(0, ex.weight_kg),
      0
    );

    const muscleSet = new Set<MuscleGroup>([
      ...selectedMuscles,
      ...validExercises.map((ex) => ex.muscle_group),
    ]);

    setSavingSession(true);
    const { data: sessionRow, error: sErr } = await supabase
      .from("workout_sessions")
      .insert({
        user_id: user.id,
        routine_id: selectedRoutineId === "none" ? null : selectedRoutineId,
        title: sessionTitle.trim() || "Workout Session",
        workout_date: workoutDate || todayISO,
        muscle_groups: Array.from(muscleSet),
        duration_minutes: durationMinutes ? Number(durationMinutes) : null,
        notes: sessionNotes.trim(),
        total_volume_kg: totalVolume,
      })
      .select("*")
      .single();

    if (sErr || !sessionRow) {
      setSavingSession(false);
      toast.error(sErr?.message || "Failed to save workout session.");
      return;
    }

    const { data: exRows, error: eErr } = await supabase
      .from("workout_exercises")
      .insert(
        validExercises.map((ex, idx) => ({
          user_id: user.id,
          session_id: (sessionRow as WorkoutSession).id,
          exercise_name: ex.exercise_name.trim(),
          muscle_group: ex.muscle_group,
          sets: Math.max(1, ex.sets),
          reps: Math.max(0, ex.reps),
          weight_kg: Math.max(0, ex.weight_kg),
          sort_order: idx,
        }))
      )
      .select("*");

    setSavingSession(false);
    if (eErr) {
      toast.error(eErr.message);
      return;
    }

    setSessions((prev) => [sessionRow as WorkoutSession, ...prev]);
    setExercises((prev) => [...((exRows || []) as WorkoutExercise[]), ...prev]);
    setSessionModalOpen(false);
    toast.success("Workout session logged.");
    await recalculateDisciplineAndAchievements(
      user.id,
      "workout_logged",
      workoutDate || todayISO
    );
  };

  const deleteSession = async (session: WorkoutSession) => {
    if (!user) return;
    const { error } = await supabase
      .from("workout_sessions")
      .delete()
      .eq("id", session.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSessions((prev) => prev.filter((s) => s.id !== session.id));
    setExercises((prev) => prev.filter((e) => e.session_id !== session.id));
    toast.success("Workout deleted.");
    await recalculateDisciplineAndAchievements(user.id, "workout_deleted", session.workout_date);
  };

  const handleSaveBodyMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!bodyWeight && !heightCm && !chestCm && !waistCm && !armCm) {
      toast.error("Enter at least one body measurement.");
      return;
    }

    setSavingBody(true);
    const { data, error } = await supabase
      .from("body_metrics")
      .insert({
        user_id: user.id,
        recorded_date: metricDate || todayISO,
        weight_kg: bodyWeight ? Number(bodyWeight) : null,
        height_cm: heightCm ? Number(heightCm) : null,
        chest_cm: chestCm ? Number(chestCm) : null,
        waist_cm: waistCm ? Number(waistCm) : null,
        arm_cm: armCm ? Number(armCm) : null,
        notes: bodyNotes.trim(),
      })
      .select("*")
      .single();
    setSavingBody(false);

    if (error) {
      toast.error(error.message);
      return;
    }
    setBodyMetrics((prev) => [data as BodyMetric, ...prev]);
    setBodyModalOpen(false);
    setBodyWeight("");
    setChestCm("");
    setWaistCm("");
    setArmCm("");
    setBodyNotes("");
    toast.success("Body measurements recorded.");
  };

  const deleteBodyMetric = async (id: string) => {
    const { error } = await supabase.from("body_metrics").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setBodyMetrics((prev) => prev.filter((m) => m.id !== id));
    toast.success("Measurement deleted.");
  };

  const handleSaveRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!routineName.trim()) {
      toast.error("Routine name is required.");
      return;
    }
    const valid = routineDraftEx.filter((ex) => ex.exercise_name.trim());
    if (valid.length === 0) {
      toast.error("Add at least one exercise to the routine.");
      return;
    }

    setSavingRoutine(true);
    const { data: rRow, error: rErr } = await supabase
      .from("workout_routines")
      .insert({
        user_id: user.id,
        name: routineName.trim(),
        description: routineDesc.trim(),
        muscle_groups: Array.from(new Set(valid.map((v) => v.muscle_group))),
      })
      .select("*")
      .single();

    if (rErr || !rRow) {
      setSavingRoutine(false);
      toast.error(rErr?.message || "Failed to create routine.");
      return;
    }

    const { data: reRows, error: reErr } = await supabase
      .from("routine_exercises")
      .insert(
        valid.map((ex, idx) => ({
          user_id: user.id,
          routine_id: (rRow as WorkoutRoutine).id,
          exercise_name: ex.exercise_name.trim(),
          muscle_group: ex.muscle_group,
          target_sets: Math.max(1, ex.sets),
          target_reps: Math.max(1, ex.reps),
          target_weight_kg: Math.max(0, ex.weight_kg),
          sort_order: idx,
        }))
      )
      .select("*");

    setSavingRoutine(false);
    if (reErr) {
      toast.error(reErr.message);
      return;
    }

    setRoutines((prev) => [rRow as WorkoutRoutine, ...prev]);
    setRoutineExercises((prev) => [...prev, ...((reRows || []) as RoutineExercise[])]);
    setRoutineModalOpen(false);
    setRoutineName("");
    setRoutineDesc("");
    toast.success("Workout routine saved.");
  };

  const deleteRoutine = async (routineId: string) => {
    const { error } = await supabase
      .from("workout_routines")
      .delete()
      .eq("id", routineId);
    if (error) {
      toast.error(error.message);
      return;
    }
    setRoutines((prev) => prev.filter((r) => r.id !== routineId));
    setRoutineExercises((prev) => prev.filter((re) => re.routine_id !== routineId));
    toast.success("Routine deleted.");
  };

  const analytics = useMemo(() => {
    const { startISO: weekStart, endISO: weekEnd } = getWeekBounds();
    const { startISO: monthStart, endISO: monthEnd } = getMonthBounds();

    const totalWorkouts = sessions.length;
    const weeklyFreq = sessions.filter(
      (s) => s.workout_date >= weekStart && s.workout_date <= weekEnd
    ).length;
    const monthlyFreq = sessions.filter(
      (s) => s.workout_date >= monthStart && s.workout_date <= monthEnd
    ).length;
    const totalVolume = sessions.reduce(
      (sum, s) => sum + Number(s.total_volume_kg || 0),
      0
    );

    const prMap = new Map<
      string,
      { exercise: string; maxWeight: number; bestVolume: number; muscleGroup: string }
    >();
    for (const ex of exercises) {
      const key = ex.exercise_name.trim();
      const vol = ex.sets * ex.reps * Number(ex.weight_kg);
      const curr = prMap.get(key);
      if (!curr) {
        prMap.set(key, {
          exercise: key,
          maxWeight: Number(ex.weight_kg),
          bestVolume: vol,
          muscleGroup: ex.muscle_group,
        });
      } else {
        curr.maxWeight = Math.max(curr.maxWeight, Number(ex.weight_kg));
        curr.bestVolume = Math.max(curr.bestVolume, vol);
      }
    }

    const prs = Array.from(prMap.values()).sort((a, b) => b.maxWeight - a.maxWeight);

    return { totalWorkouts, weeklyFreq, monthlyFreq, totalVolume, prs };
  }, [sessions, exercises]);

  const exerciseNames = useMemo(
    () => Array.from(new Set(exercises.map((e) => e.exercise_name.trim()))),
    [exercises]
  );

  const activeExerciseForChart = selectedExerciseChart || exerciseNames[0] || "";

  const exerciseProgressionData = useMemo(() => {
    if (!activeExerciseForChart) return [];
    const sessionDateMap = new Map(sessions.map((s) => [s.id, s.workout_date]));
    return exercises
      .filter((e) => e.exercise_name.trim() === activeExerciseForChart)
      .map((e) => ({
        date: sessionDateMap.get(e.session_id) || todayISO,
        weight: Number(e.weight_kg),
        volume: e.sets * e.reps * Number(e.weight_kg),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [activeExerciseForChart, exercises, sessions, todayISO]);

  const bodyWeightChartData = useMemo(
    () =>
      [...bodyMetrics]
        .filter((m) => m.weight_kg !== null)
        .sort((a, b) => a.recorded_date.localeCompare(b.recorded_date))
        .map((m) => ({
          date: format(parseISO(m.recorded_date), "MMM d"),
          weight: Number(m.weight_kg),
        })),
    [bodyMetrics]
  );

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
        title="Gym & Fitness Tracker"
        description="Log training sessions, reuse custom routines, monitor body metrics, and track PRs."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setBodyModalOpen(true)}>
              <Ruler className="h-3.5 w-3.5" /> Body Metrics
            </Button>
            <Button variant="outline" size="sm" onClick={() => setRoutineModalOpen(true)}>
              New Routine
            </Button>
            <Button size="sm" onClick={() => openSessionModal()}>
              <Plus className="h-4 w-4" /> Log Workout
            </Button>
          </>
        }
      />

      {/* Analytics KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Workouts</p>
            <p className="mt-1 font-mono text-2xl font-semibold">{analytics.totalWorkouts}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Weekly / Monthly Freq</p>
            <p className="mt-1 font-mono text-2xl font-semibold">
              {analytics.weeklyFreq}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                / {analytics.monthlyFreq} mo
              </span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Volume Lifted</p>
            <p className="mt-1 font-mono text-2xl font-semibold">
              {Math.round(analytics.totalVolume).toLocaleString()}{" "}
              <span className="text-sm font-normal text-muted-foreground">kg</span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Tracked PR Exercises</p>
            <p className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-semibold">
              <Trophy className="h-5 w-5 text-amber-400" />
              {analytics.prs.length}
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="workouts">
        <TabsList className="flex-wrap">
          <TabsTrigger value="workouts">Workouts ({sessions.length})</TabsTrigger>
          <TabsTrigger value="routines">Routines ({routines.length})</TabsTrigger>
          <TabsTrigger value="body">Body Tracker ({bodyMetrics.length})</TabsTrigger>
          <TabsTrigger value="analytics">PRs & Progression</TabsTrigger>
        </TabsList>

        {/* Workouts History */}
        <TabsContent value="workouts" className="space-y-3">
          {sessions.length === 0 ? (
            <EmptyState
              icon={Dumbbell}
              title="No workouts logged yet"
              description="Log your first gym session with sets, reps, and weights in kg."
              action={
                <Button size="sm" onClick={() => openSessionModal()}>
                  <Plus className="h-4 w-4" /> Log First Workout
                </Button>
              }
            />
          ) : (
            sessions.map((session) => {
              const sessExercises = exercises.filter((e) => e.session_id === session.id);
              return (
                <Card key={session.id}>
                  <CardHeader className="flex flex-row items-start justify-between pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base">{session.title}</CardTitle>
                        {session.muscle_groups.map((mg) => (
                          <Badge key={mg} variant="outline">
                            {mg}
                          </Badge>
                        ))}
                      </div>
                      <CardDescription className="mt-1 font-mono text-[11px]">
                        {format(parseISO(session.workout_date), "EEEE, MMM d, yyyy")} ·{" "}
                        {Math.round(Number(session.total_volume_kg)).toLocaleString()} kg volume
                        {session.duration_minutes ? ` · ${session.duration_minutes} min` : ""}
                      </CardDescription>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => deleteSession(session)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {sessExercises.map((ex) => (
                        <div
                          key={ex.id}
                          className="flex items-center justify-between rounded-md border border-border bg-background/50 px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-medium">{ex.exercise_name}</p>
                            <p className="text-[10px] text-muted-foreground">{ex.muscle_group}</p>
                          </div>
                          <span className="font-mono text-foreground">
                            {ex.sets}×{ex.reps} @ {Number(ex.weight_kg)}kg
                          </span>
                        </div>
                      ))}
                    </div>
                    {session.notes && (
                      <p className="pt-1 text-xs text-muted-foreground">
                        Notes: {session.notes}
                      </p>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </TabsContent>

        {/* Custom Routines */}
        <TabsContent value="routines" className="space-y-3">
          {routines.length === 0 ? (
            <EmptyState
              icon={Flame}
              title="No custom workout routines"
              description="Save reusable workout templates (e.g., Push, Pull, Legs) to log workouts in one click."
              action={
                <Button size="sm" onClick={() => setRoutineModalOpen(true)}>
                  <Plus className="h-4 w-4" /> Create Routine
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {routines.map((routine) => {
                const rEx = routineExercises.filter((re) => re.routine_id === routine.id);
                return (
                  <Card key={routine.id}>
                    <CardHeader className="flex flex-row items-start justify-between pb-3">
                      <div>
                        <CardTitle className="text-base">{routine.name}</CardTitle>
                        <CardDescription>{routine.description || "Custom template"}</CardDescription>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          className="h-7 gap-1 text-xs"
                          onClick={() => openSessionModal(routine)}
                        >
                          <Play className="h-3 w-3" /> Log
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() => deleteRoutine(routine.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1.5">
                      {rEx.map((ex) => (
                        <div
                          key={ex.id}
                          className="flex items-center justify-between rounded border border-border/60 bg-background/40 px-2.5 py-1.5 text-xs"
                        >
                          <span>{ex.exercise_name}</span>
                          <span className="font-mono text-muted-foreground">
                            {ex.target_sets}×{ex.target_reps} @ {Number(ex.target_weight_kg)}kg
                          </span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Body Tracker */}
        <TabsContent value="body" className="space-y-4">
          {bodyWeightChartData.length > 1 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Body Weight Progression (kg)</CardTitle>
              </CardHeader>
              <CardContent className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={bodyWeightChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                    <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        borderColor: "hsl(var(--border))",
                        fontSize: "12px",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="weight"
                      stroke="hsl(var(--primary))"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {bodyMetrics.length === 0 ? (
            <EmptyState
              icon={Ruler}
              title="No body measurements recorded"
              description="Track body weight, height, chest, waist, and arm measurements over time."
              action={
                <Button size="sm" onClick={() => setBodyModalOpen(true)}>
                  <Plus className="h-4 w-4" /> Record Measurement
                </Button>
              }
            />
          ) : (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Measurement History</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full min-w-[540px] text-xs">
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground">
                      <th className="py-2">Date</th>
                      <th className="py-2">Weight</th>
                      <th className="py-2">Height</th>
                      <th className="py-2">Chest</th>
                      <th className="py-2">Waist</th>
                      <th className="py-2">Arm</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bodyMetrics.map((m) => (
                      <tr key={m.id} className="border-b border-border/60 font-mono last:border-0">
                        <td className="py-2.5">{m.recorded_date}</td>
                        <td className="py-2.5">{m.weight_kg ? `${m.weight_kg} kg` : "—"}</td>
                        <td className="py-2.5">{m.height_cm ? `${m.height_cm} cm` : "—"}</td>
                        <td className="py-2.5">{m.chest_cm ? `${m.chest_cm} cm` : "—"}</td>
                        <td className="py-2.5">{m.waist_cm ? `${m.waist_cm} cm` : "—"}</td>
                        <td className="py-2.5">{m.arm_cm ? `${m.arm_cm} cm` : "—"}</td>
                        <td className="py-2.5 text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={() => deleteBodyMetric(m.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* PRs & Progression */}
        <TabsContent value="analytics" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Personal Records (Max Weight)</CardTitle>
              <CardDescription>Peak weight & single-exercise volume achieved</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {analytics.prs.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Log workouts to compute personal records.
                </p>
              ) : (
                analytics.prs.map((pr) => (
                  <div
                    key={pr.exercise}
                    className="flex items-center justify-between rounded-md border border-border bg-background/50 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium">{pr.exercise}</p>
                      <p className="text-[10px] text-muted-foreground">{pr.muscleGroup}</p>
                    </div>
                    <div className="text-right font-mono">
                      <p className="font-semibold text-primary">{pr.maxWeight} kg</p>
                      <p className="text-[10px] text-muted-foreground">
                        Best vol: {Math.round(pr.bestVolume)} kg
                      </p>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm">Exercise Weight Progression</CardTitle>
                <CardDescription>Kilograms lifted over time</CardDescription>
              </div>
              {exerciseNames.length > 0 && (
                <Select
                  value={activeExerciseForChart}
                  onValueChange={setSelectedExerciseChart}
                >
                  <SelectTrigger className="h-8 w-44 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {exerciseNames.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </CardHeader>
            <CardContent className="h-64">
              {exerciseProgressionData.length === 0 ? (
                <p className="py-12 text-center text-xs text-muted-foreground">
                  No exercise progression data yet.
                </p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={exerciseProgressionData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                    <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        borderColor: "hsl(var(--border))",
                        fontSize: "12px",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="weight"
                      name="Weight (kg)"
                      stroke="hsl(var(--primary))"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Log Workout Modal */}
      <Dialog open={sessionModalOpen} onOpenChange={setSessionModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Log Workout Session</DialogTitle>
            <DialogDescription>
              Record muscle groups, exercises, sets, reps, and weights in kg.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveSession} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="w-title">Session Title</Label>
                <Input
                  id="w-title"
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="w-date">Date</Label>
                <Input
                  id="w-date"
                  type="date"
                  value={workoutDate}
                  onChange={(e) => setWorkoutDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Muscle Groups</Label>
              <div className="flex flex-wrap gap-1.5">
                {MUSCLE_GROUPS.map((mg) => {
                  const active = selectedMuscles.includes(mg);
                  return (
                    <button
                      key={mg}
                      type="button"
                      onClick={() =>
                        setSelectedMuscles((prev) =>
                          active ? prev.filter((x) => x !== mg) : [...prev, mg]
                        )
                      }
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-xs",
                        active
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border text-muted-foreground"
                      )}
                    >
                      {mg}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Exercises</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() =>
                    setDraftExercises((prev) => [
                      ...prev,
                      {
                        exercise_name: "",
                        muscle_group: selectedMuscles[0] || "Chest",
                        sets: 3,
                        reps: 10,
                        weight_kg: 20,
                      },
                    ])
                  }
                >
                  + Add Exercise
                </Button>
              </div>
              {draftExercises.map((ex, idx) => (
                <div
                  key={idx}
                  className="grid gap-2 rounded-md border border-border bg-background/40 p-2.5 sm:grid-cols-12"
                >
                  <Input
                    className="h-8 text-xs sm:col-span-4"
                    placeholder="Exercise name"
                    value={ex.exercise_name}
                    onChange={(e) =>
                      setDraftExercises((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, exercise_name: e.target.value } : item
                        )
                      )
                    }
                  />
                  <Select
                    value={ex.muscle_group}
                    onValueChange={(v) =>
                      setDraftExercises((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, muscle_group: v as MuscleGroup } : item
                        )
                      )
                    }
                  >
                    <SelectTrigger className="h-8 text-xs sm:col-span-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MUSCLE_GROUPS.map((mg) => (
                        <SelectItem key={mg} value={mg}>
                          {mg}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    className="h-8 text-xs sm:col-span-1"
                    placeholder="Sets"
                    title="Sets"
                    value={ex.sets}
                    onChange={(e) =>
                      setDraftExercises((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, sets: Number(e.target.value) } : item
                        )
                      )
                    }
                  />
                  <Input
                    type="number"
                    className="h-8 text-xs sm:col-span-2"
                    placeholder="Reps"
                    title="Reps"
                    value={ex.reps}
                    onChange={(e) =>
                      setDraftExercises((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, reps: Number(e.target.value) } : item
                        )
                      )
                    }
                  />
                  <Input
                    type="number"
                    step="0.5"
                    className="h-8 text-xs sm:col-span-2"
                    placeholder="kg"
                    title="Weight (kg)"
                    value={ex.weight_kg}
                    onChange={(e) =>
                      setDraftExercises((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, weight_kg: Number(e.target.value) } : item
                        )
                      )
                    }
                  />
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="w-dur">Duration (min)</Label>
                <Input
                  id="w-dur"
                  type="number"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="w-notes">Workout notes</Label>
                <Input
                  id="w-notes"
                  value={sessionNotes}
                  onChange={(e) => setSessionNotes(e.target.value)}
                  placeholder="Energy, tempo, PR notes..."
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSessionModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingSession}>
                {savingSession ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Workout"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Body Metrics Modal */}
      <Dialog open={bodyModalOpen} onOpenChange={setBodyModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Body Measurements</DialogTitle>
            <DialogDescription>Track weight & circumference metrics over time.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveBodyMetric} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Date</Label>
              <Input
                type="date"
                value={metricDate}
                onChange={(e) => setMetricDate(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Body Weight (kg)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={bodyWeight}
                  onChange={(e) => setBodyWeight(e.target.value)}
                  placeholder="74.5"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Height (cm)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="178"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Chest (cm)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={chestCm}
                  onChange={(e) => setChestCm(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Waist (cm)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={waistCm}
                  onChange={(e) => setWaistCm(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Arm (cm)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={armCm}
                  onChange={(e) => setArmCm(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Input
                value={bodyNotes}
                onChange={(e) => setBodyNotes(e.target.value)}
                placeholder="Morning fasted check-in"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBodyModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingBody}>
                {savingBody ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Metrics"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Routine Modal */}
      <Dialog open={routineModalOpen} onOpenChange={setRoutineModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Create Custom Workout Routine</DialogTitle>
            <DialogDescription>Build a reusable training template.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveRoutine} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Routine Name</Label>
              <Input
                value={routineName}
                onChange={(e) => setRoutineName(e.target.value)}
                placeholder="Upper Body Strength A"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={2}
                value={routineDesc}
                onChange={(e) => setRoutineDesc(e.target.value)}
                placeholder="Compound-first hypertrophy split..."
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Template Exercises</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() =>
                    setRoutineDraftEx((prev) => [
                      ...prev,
                      {
                        exercise_name: "",
                        muscle_group: "Chest",
                        sets: 3,
                        reps: 10,
                        weight_kg: 40,
                      },
                    ])
                  }
                >
                  + Add Exercise
                </Button>
              </div>
              {routineDraftEx.map((ex, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-12">
                  <Input
                    className="h-8 text-xs sm:col-span-5"
                    placeholder="Exercise"
                    value={ex.exercise_name}
                    onChange={(e) =>
                      setRoutineDraftEx((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, exercise_name: e.target.value } : item
                        )
                      )
                    }
                  />
                  <Select
                    value={ex.muscle_group}
                    onValueChange={(v) =>
                      setRoutineDraftEx((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, muscle_group: v as MuscleGroup } : item
                        )
                      )
                    }
                  >
                    <SelectTrigger className="h-8 text-xs sm:col-span-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MUSCLE_GROUPS.map((mg) => (
                        <SelectItem key={mg} value={mg}>
                          {mg}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    className="h-8 text-xs sm:col-span-2"
                    value={ex.sets}
                    onChange={(e) =>
                      setRoutineDraftEx((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, sets: Number(e.target.value) } : item
                        )
                      )
                    }
                  />
                  <Input
                    type="number"
                    className="h-8 text-xs sm:col-span-2"
                    value={ex.reps}
                    onChange={(e) =>
                      setRoutineDraftEx((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, reps: Number(e.target.value) } : item
                        )
                      )
                    }
                  />
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRoutineModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingRoutine}>
                {savingRoutine ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Routine"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
