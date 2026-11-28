import type { Achievement } from "@/types/database";

export interface AchievementMetrics {
  habitCompletionsCount: number;
  maxStreakDays: number;
  journalEntriesCount: number;
  workoutsCount: number;
  weeklyGoalsCompleted: number;
  monthlyGoalsCompleted: number;
  challengesCompleted: number;
  noZeroDaysCount: number;
  tasksCompleted: number;
  maxDisciplineScore: number;
}

export function getAchievementProgress(
  achievement: Achievement,
  metrics: AchievementMetrics
): { current: number; target: number; qualified: boolean; percent: number } {
  const target = Math.max(1, achievement.criteria_value);
  let current = 0;

  switch (achievement.criteria_type) {
    case "habit_completions_count":
      current = metrics.habitCompletionsCount;
      break;
    case "max_streak_days":
      current = metrics.maxStreakDays;
      break;
    case "journal_entries_count":
      current = metrics.journalEntriesCount;
      break;
    case "workouts_count":
      current = metrics.workoutsCount;
      break;
    case "weekly_goals_completed":
      current = metrics.weeklyGoalsCompleted;
      break;
    case "monthly_goals_completed":
      current = metrics.monthlyGoalsCompleted;
      break;
    case "challenges_completed":
      current = metrics.challengesCompleted;
      break;
    case "no_zero_days_count":
      current = metrics.noZeroDaysCount;
      break;
    case "tasks_completed":
      current = metrics.tasksCompleted;
      break;
    case "max_discipline_score":
      current = Math.round(metrics.maxDisciplineScore);
      break;
    default:
      current = 0;
  }

  const qualified = current >= target;
  const percent = Math.min(100, Math.round((current / target) * 100));
  return { current, target, qualified, percent };
}
