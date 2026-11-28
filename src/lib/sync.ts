import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { toISODate } from "@/lib/date";
import {
  calculateDisciplineScore,
  calculateHabitStreaks,
} from "@/lib/discipline";
import { getAchievementProgress } from "@/lib/achievements";
import type {
  Achievement,
  Goal,
  Habit,
  HabitCompletion,
  JournalEntry,
  NoZeroDay,
  Task,
  TransformationChallenge,
  UserAchievement,
  WorkoutRoutine,
  WorkoutSession,
} from "@/types/database";

export async function recalculateDisciplineAndAchievements(
  userId: string,
  triggerSource: string,
  scoreDate: string = toISODate()
) {
  try {
    const [
      habitsRes,
      completionsRes,
      tasksRes,
      sessionsRes,
      routinesRes,
      goalsRes,
      journalRes,
      nzdRes,
      challengesRes,
      scoresRes,
      achievementsRes,
      userAchievementsRes,
    ] = await Promise.all([
      supabase.from("habits").select("*").eq("user_id", userId),
      supabase.from("habit_completions").select("*").eq("user_id", userId),
      supabase.from("tasks").select("*").eq("user_id", userId),
      supabase.from("workout_sessions").select("*").eq("user_id", userId),
      supabase.from("workout_routines").select("*").eq("user_id", userId),
      supabase.from("goals").select("*").eq("user_id", userId),
      supabase.from("journal_entries").select("*").eq("user_id", userId),
      supabase.from("no_zero_days").select("*").eq("user_id", userId),
      supabase.from("transformation_challenges").select("*").eq("user_id", userId),
      supabase.from("discipline_daily_scores").select("*").eq("user_id", userId),
      supabase.from("achievements").select("*").order("sort_order", { ascending: true }),
      supabase.from("user_achievements").select("*").eq("user_id", userId),
    ]);

    const habits = (habitsRes.data || []) as Habit[];
    const habitCompletions = (completionsRes.data || []) as HabitCompletion[];
    const tasks = (tasksRes.data || []) as Task[];
    const workoutSessions = (sessionsRes.data || []) as WorkoutSession[];
    const workoutRoutines = (routinesRes.data || []) as WorkoutRoutine[];
    const goals = (goalsRes.data || []) as Goal[];
    const journalEntries = (journalRes.data || []) as JournalEntry[];
    const noZeroDays = (nzdRes.data || []) as NoZeroDay[];
    const challenges = (challengesRes.data || []) as TransformationChallenge[];
    const existingScores = (scoresRes.data || []) as { total_score: number }[];
    const achievements = (achievementsRes.data || []) as Achievement[];
    const userAchievements = (userAchievementsRes.data || []) as UserAchievement[];

    const result = calculateDisciplineScore({
      scoreDate,
      habits,
      habitCompletions,
      tasks,
      workoutSessions,
      workoutRoutines,
      goals,
      journalEntries,
    });

    await supabase.from("discipline_daily_scores").upsert(
      {
        user_id: userId,
        score_date: scoreDate,
        total_score: result.totalScore,
        level: result.level,
        habit_score: result.habitScore,
        task_score: result.taskScore,
        gym_score: result.gymScore,
        goal_score: result.goalScore,
        journal_score: result.journalScore,
        breakdown: result.breakdown,
        calculated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,score_date" }
    );

    await supabase.from("discipline_score_history").insert({
      user_id: userId,
      score_date: scoreDate,
      score: result.totalScore,
      level: result.level,
      trigger_source: triggerSource,
      breakdown: result.breakdown,
    });

    // Compute streaks & metrics for achievements
    const completionsByHabit = new Map<string, string[]>();
    for (const c of habitCompletions) {
      const list = completionsByHabit.get(c.habit_id) || [];
      list.push(c.completed_date);
      completionsByHabit.set(c.habit_id, list);
    }

    let maxStreakDays = 0;
    for (const dates of completionsByHabit.values()) {
      const { longestStreak } = calculateHabitStreaks(dates, scoreDate);
      if (longestStreak > maxStreakDays) maxStreakDays = longestStreak;
    }

    const nzdStreak = calculateHabitStreaks(
      noZeroDays.filter((n) => n.completed).map((n) => n.action_date),
      scoreDate
    ).longestStreak;
    maxStreakDays = Math.max(maxStreakDays, nzdStreak);

    const maxDisciplineScore = Math.max(
      result.totalScore,
      ...existingScores.map((s) => Number(s.total_score || 0))
    );

    const metrics = {
      habitCompletionsCount: habitCompletions.length,
      maxStreakDays,
      journalEntriesCount: journalEntries.length,
      workoutsCount: workoutSessions.length,
      weeklyGoalsCompleted: goals.filter(
        (g) => g.timeframe === "weekly" && g.status === "completed"
      ).length,
      monthlyGoalsCompleted: goals.filter(
        (g) => g.timeframe === "monthly" && g.status === "completed"
      ).length,
      challengesCompleted: challenges.filter((c) => c.status === "completed")
        .length,
      noZeroDaysCount: noZeroDays.filter((n) => n.completed).length,
      tasksCompleted: tasks.filter((t) => t.completed).length,
      maxDisciplineScore,
    };

    const unlockedSet = new Set(userAchievements.map((ua) => ua.achievement_id));
    const newlyUnlocked: Achievement[] = [];

    for (const achievement of achievements) {
      if (unlockedSet.has(achievement.id)) continue;
      const progress = getAchievementProgress(achievement, metrics);
      if (progress.qualified) {
        const { error } = await supabase.from("user_achievements").insert({
          user_id: userId,
          achievement_id: achievement.id,
          metadata: { current: progress.current, trigger: triggerSource },
        });
        if (!error) {
          newlyUnlocked.push(achievement);
        }
      }
    }

    for (const unlocked of newlyUnlocked) {
      toast.success(`Achievement Unlocked: ${unlocked.title}`, {
        description: unlocked.description,
      });
    }

    return { scoreResult: result, newlyUnlocked };
  } catch (err) {
    console.error("Failed to recalculate discipline & achievements:", err);
    return null;
  }
}
