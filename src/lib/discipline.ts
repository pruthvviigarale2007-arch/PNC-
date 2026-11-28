import { parseISO, subDays } from "date-fns";
import { toISODate } from "./date";
import type {
  DisciplineBreakdown,
  DisciplineLevel,
  Goal,
  Habit,
  HabitCompletion,
  JournalEntry,
  Task,
  WorkoutRoutine,
  WorkoutSession,
} from "@/types/database";

export const DISCIPLINE_WEIGHTS = {
  habits: 0.35,
  tasks: 0.2,
  gym: 0.2,
  goals: 0.15,
  journal: 0.1,
} as const;

export function getDisciplineLevel(score: number): DisciplineLevel {
  if (score >= 90) return "Elite";
  if (score >= 70) return "Disciplined";
  if (score >= 50) return "Consistent";
  if (score >= 30) return "Improving";
  return "Beginner";
}

export function isHabitScheduledOnDate(habit: Habit, dateISO: string): boolean {
  if (habit.is_archived) return false;
  if (habit.start_date > dateISO) return false;
  if (habit.end_date && habit.end_date < dateISO) return false;

  if (habit.frequency_type === "daily") return true;
  const dayOfWeek = parseISO(dateISO).getDay();
  if (habit.frequency_type === "custom") {
    return habit.frequency_days.includes(dayOfWeek);
  }
  return true;
}

export interface DisciplineCalculationInput {
  scoreDate: string;
  habits: Habit[];
  habitCompletions: HabitCompletion[];
  tasks: Task[];
  workoutSessions: WorkoutSession[];
  workoutRoutines: WorkoutRoutine[];
  goals: Goal[];
  journalEntries: JournalEntry[];
}

export interface DisciplineCalculationResult {
  totalScore: number;
  level: DisciplineLevel;
  habitScore: number;
  taskScore: number;
  gymScore: number;
  goalScore: number;
  journalScore: number;
  breakdown: DisciplineBreakdown;
}

export function calculateDisciplineScore(
  input: DisciplineCalculationInput
): DisciplineCalculationResult {
  const {
    scoreDate,
    habits,
    habitCompletions,
    tasks,
    workoutSessions,
    workoutRoutines,
    goals,
    journalEntries,
  } = input;

  const completionsOnDate = new Set(
    habitCompletions
      .filter((c) => c.completed_date === scoreDate)
      .map((c) => c.habit_id)
  );

  // 1. Habits (35%) - Only scheduled habits count; weekly habits that hit weekly target become rest days
  const activeHabitsOnDate = habits.filter(
    (h) =>
      !h.is_archived &&
      h.start_date <= scoreDate &&
      (!h.end_date || h.end_date >= scoreDate)
  );

  const windowStartISO = toISODate(subDays(parseISO(scoreDate), 6));
  const scheduledHabits = activeHabitsOnDate.filter((h) => {
    if (h.frequency_type === "daily") return true;
    if (h.frequency_type === "custom") {
      return h.frequency_days.includes(parseISO(scoreDate).getDay());
    }
    // Weekly habit: planned if completed today OR weekly target not yet met in rolling 7 days
    if (completionsOnDate.has(h.id)) return true;
    const recentCount = habitCompletions.filter(
      (c) =>
        c.habit_id === h.id &&
        c.completed_date >= windowStartISO &&
        c.completed_date <= scoreDate
    ).length;
    return recentCount < h.target_per_week;
  });

  const plannedHabitCount = scheduledHabits.length;
  const completedScheduledCount = scheduledHabits.filter((h) =>
    completionsOnDate.has(h.id)
  ).length;
  const anyHabitCompletedToday = completionsOnDate.size > 0;

  let habitsActive = plannedHabitCount > 0 || anyHabitCompletedToday;
  let habitRate = 0;
  let habitExplanation = "No habits scheduled on this date (rest day excluded).";

  if (plannedHabitCount > 0) {
    habitRate = Math.min(1, completedScheduledCount / plannedHabitCount);
    habitExplanation = `${completedScheduledCount} of ${plannedHabitCount} scheduled habits completed (${Math.round(
      habitRate * 100
    )}%).`;
  } else if (anyHabitCompletedToday) {
    habitRate = 1;
    habitExplanation = `${completionsOnDate.size} bonus habit completed on a rest day (100%).`;
  }

  // 2. Tasks (20%) - Planned = due on scoreDate OR completed on scoreDate
  const completedOnDateTasks = tasks.filter(
    (t) =>
      t.completed &&
      ((t.completed_at && t.completed_at.slice(0, 10) === scoreDate) ||
        t.due_date === scoreDate)
  );
  const dueOnDateTasks = tasks.filter((t) => t.due_date === scoreDate);
  const taskPoolIds = new Set([
    ...dueOnDateTasks.map((t) => t.id),
    ...completedOnDateTasks.map((t) => t.id),
  ]);
  const plannedTaskCount = taskPoolIds.size;
  const completedTaskCount = completedOnDateTasks.filter((t) =>
    taskPoolIds.has(t.id)
  ).length;

  const tasksActive = plannedTaskCount > 0;
  const taskRate = tasksActive ? Math.min(1, completedTaskCount / plannedTaskCount) : 0;
  const taskExplanation = tasksActive
    ? `${completedTaskCount} of ${plannedTaskCount} planned/completed tasks finished (${Math.round(
        taskRate * 100
      )}%).`
    : "No tasks due or completed on this date (excluded).";

  // 3. Gym Consistency (20%) - Respects legitimate rest days via rolling 7-day target
  const workoutToday = workoutSessions.some((w) => w.workout_date === scoreDate);
  const fitnessHabits = activeHabitsOnDate.filter((h) => h.category === "Fitness");
  const hasFitnessTracking =
    workoutToday ||
    workoutSessions.length > 0 ||
    workoutRoutines.length > 0 ||
    fitnessHabits.length > 0;

  let gymActive = hasFitnessTracking;
  let gymRate = 0;
  let gymExplanation = "No workout routines or fitness plan configured yet (excluded).";

  if (workoutToday) {
    gymRate = 1;
    gymExplanation = "Workout session logged on this date (100%).";
  } else if (hasFitnessTracking) {
    const weeklyTarget = Math.max(
      1,
      fitnessHabits.reduce((max, h) => Math.max(max, h.target_per_week), 0) || 3
    );
    const sessionsInWindow = workoutSessions.filter(
      (w) => w.workout_date >= windowStartISO && w.workout_date <= scoreDate
    ).length;
    gymRate = Math.min(1, sessionsInWindow / weeklyTarget);
    gymExplanation = `Rest day — rolling 7-day consistency: ${sessionsInWindow}/${weeklyTarget} sessions (${Math.round(
      gymRate * 100
    )}%).`;
  }

  // 4. Goal Progress (15%) - Active goals covering scoreDate
  const activeGoals = goals.filter(
    (g) =>
      g.status !== "archived" &&
      g.start_date <= scoreDate &&
      (g.deadline >= scoreDate ||
        (g.completed_at && g.completed_at.slice(0, 10) === scoreDate))
  );

  const goalsActive = activeGoals.length > 0;
  let goalRate = 0;
  let goalExplanation = "No active goals covering this date (excluded).";

  if (goalsActive) {
    const progresses = activeGoals.map((g) => {
      if (g.status === "completed") return 1;
      if (g.target_value <= 0) return 0;
      return Math.min(1, g.current_value / g.target_value);
    });
    goalRate = progresses.reduce((sum, p) => sum + p, 0) / progresses.length;
    goalExplanation = `Average progress across ${activeGoals.length} active goal${
      activeGoals.length === 1 ? "" : "s"
    }: ${Math.round(goalRate * 100)}%.`;
  }

  // 5. Journaling Consistency (10%)
  const journaledToday = journalEntries.some((j) => j.entry_date === scoreDate);
  const anyActivityOrJournal =
    journaledToday ||
    journalEntries.length > 0 ||
    habitsActive ||
    tasksActive ||
    workoutToday ||
    goalsActive;

  const journalActive = anyActivityOrJournal;
  const journalRate = journaledToday ? 1 : 0;
  const journalExplanation = !journalActive
    ? "No journaling or daily activities recorded yet."
    : journaledToday
      ? "Journal entry recorded on this date (100%)."
      : "No journal entry recorded for this date (0%).";

  const activeWeightTotal =
    (habitsActive ? DISCIPLINE_WEIGHTS.habits : 0) +
    (tasksActive ? DISCIPLINE_WEIGHTS.tasks : 0) +
    (gymActive ? DISCIPLINE_WEIGHTS.gym : 0) +
    (goalsActive ? DISCIPLINE_WEIGHTS.goals : 0) +
    (journalActive ? DISCIPLINE_WEIGHTS.journal : 0);

  const habitWeighted = habitRate * DISCIPLINE_WEIGHTS.habits * 100;
  const taskWeighted = taskRate * DISCIPLINE_WEIGHTS.tasks * 100;
  const gymWeighted = gymRate * DISCIPLINE_WEIGHTS.gym * 100;
  const goalWeighted = goalRate * DISCIPLINE_WEIGHTS.goals * 100;
  const journalWeighted = journalRate * DISCIPLINE_WEIGHTS.journal * 100;

  const rawWeightedSum =
    (habitsActive ? habitWeighted : 0) +
    (tasksActive ? taskWeighted : 0) +
    (gymActive ? gymWeighted : 0) +
    (goalsActive ? goalWeighted : 0) +
    (journalActive ? journalWeighted : 0);

  const totalScore =
    activeWeightTotal > 0
      ? Math.min(100, Math.max(0, Math.round((rawWeightedSum / activeWeightTotal) * 10) / 10))
      : 0;

  const level = getDisciplineLevel(totalScore);

  const breakdown: DisciplineBreakdown = {
    habits: {
      planned: plannedHabitCount,
      completed: completedScheduledCount,
      rate: Math.round(habitRate * 1000) / 10,
      weightedPoints: Math.round(habitWeighted * 10) / 10,
      maxWeight: DISCIPLINE_WEIGHTS.habits * 100,
      explanation: habitExplanation,
      active: habitsActive,
    },
    tasks: {
      planned: plannedTaskCount,
      completed: completedTaskCount,
      rate: Math.round(taskRate * 1000) / 10,
      weightedPoints: Math.round(taskWeighted * 10) / 10,
      maxWeight: DISCIPLINE_WEIGHTS.tasks * 100,
      explanation: taskExplanation,
      active: tasksActive,
    },
    gym: {
      planned: gymActive ? 1 : 0,
      completed: workoutToday ? 1 : 0,
      rate: Math.round(gymRate * 1000) / 10,
      weightedPoints: Math.round(gymWeighted * 10) / 10,
      maxWeight: DISCIPLINE_WEIGHTS.gym * 100,
      explanation: gymExplanation,
      active: gymActive,
    },
    goals: {
      planned: activeGoals.length,
      completed: activeGoals.filter((g) => g.status === "completed").length,
      rate: Math.round(goalRate * 1000) / 10,
      weightedPoints: Math.round(goalWeighted * 10) / 10,
      maxWeight: DISCIPLINE_WEIGHTS.goals * 100,
      explanation: goalExplanation,
      active: goalsActive,
    },
    journal: {
      planned: journalActive ? 1 : 0,
      completed: journaledToday ? 1 : 0,
      rate: Math.round(journalRate * 1000) / 10,
      weightedPoints: Math.round(journalWeighted * 10) / 10,
      maxWeight: DISCIPLINE_WEIGHTS.journal * 100,
      explanation: journalExplanation,
      active: journalActive,
    },
    activeWeightTotal: Math.round(activeWeightTotal * 100),
    rawWeightedSum: Math.round(rawWeightedSum * 10) / 10,
    normalizedNote:
      activeWeightTotal > 0 && activeWeightTotal < 1
        ? `Normalized across ${Math.round(
            activeWeightTotal * 100
          )}% active weights so rest days and unconfigured modules are not penalized.`
        : "All 5 discipline pillars active (100% weight basis).",
  };

  return {
    totalScore,
    level,
    habitScore: Math.round(habitRate * 1000) / 10,
    taskScore: Math.round(taskRate * 1000) / 10,
    gymScore: Math.round(gymRate * 1000) / 10,
    goalScore: Math.round(goalRate * 1000) / 10,
    journalScore: Math.round(journalRate * 1000) / 10,
    breakdown,
  };
}

export function calculateHabitStreaks(
  completionDates: string[],
  todayISO: string = toISODate()
): { currentStreak: number; longestStreak: number } {
  if (completionDates.length === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  const uniqueDates = Array.from(new Set(completionDates)).sort();

  let longest = 1;
  let run = 1;
  for (let i = 1; i < uniqueDates.length; i++) {
    const prev = parseISO(uniqueDates[i - 1]);
    const curr = parseISO(uniqueDates[i]);
    const diff = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    if (diff === 1) {
      run += 1;
      if (run > longest) longest = run;
    } else if (diff > 1) {
      run = 1;
    }
  }

  const dateSet = new Set(uniqueDates);
  const yesterdayISO = toISODate(subDays(parseISO(todayISO), 1));
  let current = 0;
  let cursor = dateSet.has(todayISO)
    ? todayISO
    : dateSet.has(yesterdayISO)
      ? yesterdayISO
      : null;

  while (cursor && dateSet.has(cursor)) {
    current += 1;
    cursor = toISODate(subDays(parseISO(cursor), 1));
  }

  return { currentStreak: current, longestStreak: longest };
}
