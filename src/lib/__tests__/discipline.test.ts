import { describe, expect, it } from "vitest";
import {
  calculateDisciplineScore,
  calculateHabitStreaks,
  getDisciplineLevel,
} from "@/lib/discipline";
import type { Goal, Habit, HabitCompletion, JournalEntry, Task, WorkoutSession } from "@/types/database";

const baseHabit = (overrides: Partial<Habit> = {}): Habit => ({
  id: "h1",
  user_id: "u1",
  title: "Morning Run",
  description: "",
  category: "Productivity",
  frequency_type: "daily",
  frequency_days: [0, 1, 2, 3, 4, 5, 6],
  target_per_week: 7,
  start_date: "2026-11-01",
  end_date: null,
  reminder_time: null,
  is_archived: false,
  created_at: "2026-11-01T00:00:00Z",
  updated_at: "2026-11-01T00:00:00Z",
  ...overrides,
});

describe("calculateDisciplineScore", () => {
  it("returns 0 without division-by-zero when user has no planned activities", () => {
    const res = calculateDisciplineScore({
      scoreDate: "2026-11-27",
      habits: [],
      habitCompletions: [],
      tasks: [],
      workoutSessions: [],
      workoutRoutines: [],
      goals: [],
      journalEntries: [],
    });

    expect(res.totalScore).toBe(0);
    expect(res.level).toBe("Beginner");
    expect(res.breakdown.activeWeightTotal).toBe(0);
  });

  it("computes exact weighted score when all 5 pillars are active", () => {
    const habits: Habit[] = [baseHabit({ id: "h1" }), baseHabit({ id: "h2" })];
    const habitCompletions: HabitCompletion[] = [
      { id: "c1", user_id: "u1", habit_id: "h1", completed_date: "2026-11-27", notes: "", created_at: "" },
    ]; // 50% habit rate -> 17.5 pts
    const tasks: Task[] = [
      {
        id: "t1",
        user_id: "u1",
        title: "Ship feature",
        description: "",
        priority: "high",
        category: "Work",
        due_date: "2026-11-27",
        completed: true,
        completed_at: "2026-11-27T10:00:00Z",
        goal_id: null,
        created_at: "",
        updated_at: "",
      },
    ]; // 100% task rate -> 20 pts
    const workoutSessions: WorkoutSession[] = [
      {
        id: "w1",
        user_id: "u1",
        routine_id: null,
        title: "Push",
        workout_date: "2026-11-27",
        muscle_groups: ["Chest"],
        duration_minutes: 45,
        notes: "",
        total_volume_kg: 3200,
        created_at: "",
        updated_at: "",
      },
    ]; // 100% gym rate -> 20 pts
    const goals: Goal[] = [
      {
        id: "g1",
        user_id: "u1",
        timeframe: "weekly",
        parent_goal_id: null,
        phase_number: null,
        title: "Read 100 pages",
        description: "",
        target_value: 100,
        current_value: 80,
        unit: "pages",
        start_date: "2026-11-24",
        deadline: "2026-11-30",
        status: "active",
        review_notes: "",
        completed_at: null,
        created_at: "",
        updated_at: "",
      },
    ]; // 80% goal rate -> 12 pts
    const journalEntries: JournalEntry[] = [
      {
        id: "j1",
        user_id: "u1",
        entry_date: "2026-11-27",
        entry_type: "daily_reflection",
        title: "Day note",
        content: "",
        mood: "Productive",
        tags: [],
        accomplished: "Built tests",
        learned: "",
        improve: "",
        grateful_for: "",
        tomorrow_priority: "",
        created_at: "",
        updated_at: "",
      },
    ]; // 100% journal rate -> 10 pts

    const res = calculateDisciplineScore({
      scoreDate: "2026-11-27",
      habits,
      habitCompletions,
      tasks,
      workoutSessions,
      workoutRoutines: [],
      goals,
      journalEntries,
    });

    // 17.5 + 20 + 20 + 12 + 10 = 79.5
    expect(res.totalScore).toBe(79.5);
    expect(res.level).toBe("Disciplined");
    expect(res.breakdown.activeWeightTotal).toBe(100);
  });

  it("does not penalize legitimate rest days when custom habit is unscheduled", () => {
    // 2026-11-27 is a Friday (getDay() === 5). Habit scheduled only on Mondays (1).
    const habits: Habit[] = [
      baseHabit({ id: "h1", frequency_type: "custom", frequency_days: [1] }),
    ];
    const tasks: Task[] = [
      {
        id: "t1",
        user_id: "u1",
        title: "Deep work",
        description: "",
        priority: "high",
        category: "Work",
        due_date: "2026-11-27",
        completed: true,
        completed_at: "2026-11-27T09:00:00Z",
        goal_id: null,
        created_at: "",
        updated_at: "",
      },
    ];

    const res = calculateDisciplineScore({
      scoreDate: "2026-11-27",
      habits,
      habitCompletions: [],
      tasks,
      workoutSessions: [],
      workoutRoutines: [],
      goals: [],
      journalEntries: [],
    });

    expect(res.breakdown.habits.active).toBe(false);
    // Active weights: tasks (0.20) + journal (0.10) = 0.30; tasks 20 / 0.30 = 66.7
    expect(res.totalScore).toBeCloseTo(66.7, 1);
  });

  it("maps discipline score levels accurately", () => {
    expect(getDisciplineLevel(0)).toBe("Beginner");
    expect(getDisciplineLevel(29)).toBe("Beginner");
    expect(getDisciplineLevel(30)).toBe("Improving");
    expect(getDisciplineLevel(50)).toBe("Consistent");
    expect(getDisciplineLevel(70)).toBe("Disciplined");
    expect(getDisciplineLevel(90)).toBe("Elite");
  });
});

describe("calculateHabitStreaks", () => {
  it("computes current and longest streaks accurately", () => {
    const streaks = calculateHabitStreaks(
      ["2026-11-20", "2026-11-21", "2026-11-25", "2026-11-26", "2026-11-27"],
      "2026-11-27"
    );
    expect(streaks.currentStreak).toBe(3);
    expect(streaks.longestStreak).toBe(3);
  });

  it("keeps current streak alive if yesterday was completed", () => {
    const streaks = calculateHabitStreaks(
      ["2026-11-24", "2026-11-25", "2026-11-26"],
      "2026-11-27"
    );
    expect(streaks.currentStreak).toBe(3);
  });
});
