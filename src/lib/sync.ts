import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { toISODate } from "@/lib/date";
import {
  calculateDisciplineScore,
  calculateHabitStreaks,
} from "@/lib/discipline";
import { getAchievementProgress } from "@/lib/achievements";
import { syncDuoDailySnapshot } from "@/lib/duo";
import { LEVEL_ORDER, resolveProfileLevel } from "@/lib/levels";
import type {
  Achievement,
  Goal,
  Habit,
  HabitCompletion,
  JournalEntry,
  NoZeroDay,
  ProfileAchievementLevel,
  Task,
  TransformationChallenge,
  UserAchievement,
  UserAchievementLevel,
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

    // Sync Profile Achievement Level (BEGINNER / WARRIOR / ELITE / LEGEND)
    const levelSummary = resolveProfileLevel(result.totalScore);
    const newLevel = levelSummary.currentLevel;

    const { data: existingLevelData } = await supabase
      .from("user_achievement_levels")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    const existingLevelRow = (existingLevelData as UserAchievementLevel | null) ?? null;
    const prevLevel: ProfileAchievementLevel =
      existingLevelRow?.current_level ?? "BEGINNER";
    const prevHighest: ProfileAchievementLevel =
      existingLevelRow?.highest_level ?? "BEGINNER";
    const prevCelebrated: ProfileAchievementLevel =
      existingLevelRow?.celebrated_level ?? "BEGINNER";

    const nextHighest: ProfileAchievementLevel =
      LEVEL_ORDER[newLevel] > LEVEL_ORDER[prevHighest] ? newLevel : prevHighest;
    const shouldCelebrate =
      LEVEL_ORDER[newLevel] > LEVEL_ORDER[prevCelebrated];
    const nextCelebrated: ProfileAchievementLevel = shouldCelebrate
      ? newLevel
      : prevCelebrated;

    const levelChanged = !existingLevelRow || prevLevel !== newLevel;
    const scoreChanged =
      !existingLevelRow ||
      Math.abs(Number(existingLevelRow.current_score) - result.totalScore) >= 0.1;

    if (levelChanged || scoreChanged || shouldCelebrate) {
      await supabase.from("user_achievement_levels").upsert(
        {
          user_id: userId,
          current_level: newLevel,
          highest_level: nextHighest,
          celebrated_level: nextCelebrated,
          current_score: result.totalScore,
          previous_level: levelChanged ? prevLevel : existingLevelRow?.previous_level ?? null,
          achieved_at: levelChanged
            ? new Date().toISOString()
            : existingLevelRow?.achieved_at ?? new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );
    }

    if (existingLevelRow && prevLevel !== newLevel) {
      await supabase.from("user_level_history").insert({
        user_id: userId,
        previous_level: prevLevel,
        new_level: newLevel,
        score_at_change: result.totalScore,
      });
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("pnc:profile-level-updated", {
          detail: { level: newLevel, score: result.totalScore },
        })
      );

      if (shouldCelebrate) {
        window.dispatchEvent(
          new CustomEvent("pnc:level-up", {
            detail: {
              previousLevel: prevLevel,
              newLevel,
              score: result.totalScore,
            },
          })
        );
      }
    }

    // Best-effort sync of privacy-safe Duo Challenge snapshot & level
    try {
      await syncDuoDailySnapshot(userId, scoreDate);
      await supabase
        .from("duo_public_profiles")
        .update({ achievement_level: newLevel })
        .eq("user_id", userId);
    } catch {
      // Ignore if Duo tables haven't been initialized yet
    }

    return { scoreResult: result, newlyUnlocked };
  } catch (err) {
    console.error("Failed to recalculate discipline & achievements:", err);
    return null;
  }
}
