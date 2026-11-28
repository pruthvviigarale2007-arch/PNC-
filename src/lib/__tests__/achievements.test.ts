import { describe, expect, it } from "vitest";
import { getAchievementProgress, type AchievementMetrics } from "@/lib/achievements";
import type { Achievement } from "@/types/database";

const makeAchievement = (
  criteria_type: string,
  criteria_value: number
): Achievement => ({
  id: "a1",
  slug: "test",
  title: "Test Achievement",
  description: "Test",
  category: "Test",
  icon: "Trophy",
  criteria_type,
  criteria_value,
  sort_order: 1,
});

const emptyMetrics: AchievementMetrics = {
  habitCompletionsCount: 0,
  maxStreakDays: 0,
  journalEntriesCount: 0,
  workoutsCount: 0,
  weeklyGoalsCompleted: 0,
  monthlyGoalsCompleted: 0,
  challengesCompleted: 0,
  noZeroDaysCount: 0,
  tasksCompleted: 0,
  maxDisciplineScore: 0,
};

describe("getAchievementProgress", () => {
  it("does not unlock achievements until real thresholds are met", () => {
    const ach = makeAchievement("workouts_count", 10);
    const res = getAchievementProgress(ach, { ...emptyMetrics, workoutsCount: 9 });
    expect(res.qualified).toBe(false);
    expect(res.percent).toBe(90);
  });

  it("unlocks achievements once exact database criteria are reached", () => {
    const ach = makeAchievement("no_zero_days_count", 30);
    const res = getAchievementProgress(ach, { ...emptyMetrics, noZeroDaysCount: 30 });
    expect(res.qualified).toBe(true);
    expect(res.percent).toBe(100);
  });
});
