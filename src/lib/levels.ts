import { subDays } from "date-fns";
import { supabase } from "@/lib/supabase";
import { daysBetweenISO, toISODate } from "@/lib/date";
import {
  calculateDisciplineScore,
  calculateHabitStreaks,
  isHabitScheduledOnDate,
} from "@/lib/discipline";
import type {
  Achievement,
  DisciplineDailyScore,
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

export interface LevelThresholdConfig {
  level: ProfileAchievementLevel;
  rank: number;
  label: string;
  minScore: number;
  maxScore: number;
  tagline: string;
  congratulationsMessage: string;
}

export const DEFAULT_LEVEL_THRESHOLDS: LevelThresholdConfig[] = [
  {
    level: "BEGINNER",
    rank: 1,
    label: "Beginner",
    minScore: 0,
    maxScore: 24.99,
    tagline: "Foundation Stage · Forging First Habits",
    congratulationsMessage: "Your journey begins. Build daily consistency.",
  },
  {
    level: "WARRIOR",
    rank: 2,
    label: "Warrior",
    minScore: 25,
    maxScore: 49.99,
    tagline: "Blue Flame · Relentless Momentum",
    congratulationsMessage:
      "You ignited the Blue Flame! Your discipline is becoming unstoppable.",
  },
  {
    level: "ELITE",
    rank: 3,
    label: "Elite",
    minScore: 50,
    maxScore: 74.99,
    tagline: "Emerald Flame · High-Output Execution",
    congratulationsMessage:
      "Elite status unlocked! Emerald discipline sets you apart.",
  },
  {
    level: "LEGEND",
    rank: 4,
    label: "Legend",
    minScore: 75,
    maxScore: 100,
    tagline: "Crimson Flame · Maximum Mastery Tier",
    congratulationsMessage:
      "LEGENDARY! You have reached the pinnacle Crimson Flame tier.",
  },
];

export const LEVEL_ORDER: Record<ProfileAchievementLevel, number> = {
  BEGINNER: 1,
  WARRIOR: 2,
  ELITE: 3,
  LEGEND: 4,
};

export interface LevelProgressSummary {
  currentConfig: LevelThresholdConfig;
  nextConfig: LevelThresholdConfig | null;
  currentLevel: ProfileAchievementLevel;
  nextLevel: ProfileAchievementLevel | null;
  score: number;
  pointsNeeded: number;
  progressPct: number;
  isMaxLevel: boolean;
}

export function resolveProfileLevel(
  rawScore: number,
  thresholds: LevelThresholdConfig[] = DEFAULT_LEVEL_THRESHOLDS
): LevelProgressSummary {
  const score = Math.min(100, Math.max(0, Math.round(rawScore * 10) / 10));
  const sorted = [...thresholds].sort((a, b) => a.minScore - b.minScore);

  let currentIndex = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (score >= sorted[i].minScore) {
      currentIndex = i;
    }
  }

  const currentConfig = sorted[currentIndex];
  const nextConfig =
    currentIndex < sorted.length - 1 ? sorted[currentIndex + 1] : null;
  const isMaxLevel = nextConfig === null;

  if (!nextConfig) {
    const span = Math.max(1, 100 - currentConfig.minScore);
    const pct = Math.min(
      100,
      Math.round(((score - currentConfig.minScore) / span) * 100)
    );
    return {
      currentConfig,
      nextConfig: null,
      currentLevel: currentConfig.level,
      nextLevel: null,
      score,
      pointsNeeded: 0,
      progressPct: pct,
      isMaxLevel: true,
    };
  }

  const span = Math.max(1, nextConfig.minScore - currentConfig.minScore);
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round(((score - currentConfig.minScore) / span) * 100))
  );
  const pointsNeeded = Math.max(
    0,
    Math.round((nextConfig.minScore - score) * 10) / 10
  );

  return {
    currentConfig,
    nextConfig,
    currentLevel: currentConfig.level,
    nextLevel: nextConfig.level,
    score,
    pointsNeeded,
    progressPct,
    isMaxLevel,
  };
}

export interface ProfileReportStats {
  disciplineScore: number;
  disciplineStreak: number;
  totalHabitsCompleted: number;
  habitConsistencyPct: number;
  totalTasksCompleted: number;
  goalsAchieved: number;
  totalWorkouts: number;
  challengeDay: number | null;
  challengeProgressPct: number;
  challengeName: string | null;
  noZeroDaysStreak: number;
  achievementsUnlocked: number;
  achievementsTotal: number;
  levelProgress: LevelProgressSummary;
  levelRecord: UserAchievementLevel | null;
}

export async function fetchProfileReportStats(
  userId: string
): Promise<ProfileReportStats> {
  const todayISO = toISODate();

  const [
    hRes,
    hcRes,
    tRes,
    gRes,
    wRes,
    rRes,
    jRes,
    cRes,
    nzdRes,
    aRes,
    uaRes,
    dsRes,
    lvlRes,
  ] = await Promise.all([
    supabase.from("habits").select("*").eq("user_id", userId),
    supabase.from("habit_completions").select("*").eq("user_id", userId),
    supabase.from("tasks").select("*").eq("user_id", userId),
    supabase.from("goals").select("*").eq("user_id", userId),
    supabase.from("workout_sessions").select("*").eq("user_id", userId),
    supabase.from("workout_routines").select("*").eq("user_id", userId),
    supabase.from("journal_entries").select("*").eq("user_id", userId),
    supabase
      .from("transformation_challenges")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase.from("no_zero_days").select("*").eq("user_id", userId),
    supabase.from("achievements").select("id"),
    supabase.from("user_achievements").select("id").eq("user_id", userId),
    supabase
      .from("discipline_daily_scores")
      .select("*")
      .eq("user_id", userId)
      .order("score_date", { ascending: true }),
    supabase
      .from("user_achievement_levels")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const habits = (hRes.data || []) as Habit[];
  const completions = (hcRes.data || []) as HabitCompletion[];
  const tasks = (tRes.data || []) as Task[];
  const goals = (gRes.data || []) as Goal[];
  const sessions = (wRes.data || []) as WorkoutSession[];
  const routines = (rRes.data || []) as WorkoutRoutine[];
  const journalEntries = (jRes.data || []) as JournalEntry[];
  const challenges = (cRes.data || []) as TransformationChallenge[];
  const noZeroDays = (nzdRes.data || []) as NoZeroDay[];
  const allAchievements = (aRes.data || []) as Pick<Achievement, "id">[];
  const userAchievements = (uaRes.data || []) as Pick<UserAchievement, "id">[];
  const dailyScores = (dsRes.data || []) as DisciplineDailyScore[];
  const levelRecord = (lvlRes.data as UserAchievementLevel | null) ?? null;

  const liveDiscipline = calculateDisciplineScore({
    scoreDate: todayISO,
    habits,
    habitCompletions: completions,
    tasks,
    workoutSessions: sessions,
    workoutRoutines: routines,
    goals,
    journalEntries,
  });

  const disciplineScore = liveDiscipline.totalScore;

  // Discipline streak (days with score >= 25 or active completion)
  const qualifyingDates = Array.from(
    new Set([
      ...dailyScores
        .filter((s) => Number(s.total_score) >= 25)
        .map((s) => s.score_date),
      ...(disciplineScore >= 25 ? [todayISO] : []),
    ])
  );
  const disciplineStreak = calculateHabitStreaks(
    qualifyingDates,
    todayISO
  ).currentStreak;

  // 30-day habit consistency
  const activeHabits = habits.filter((h) => !h.is_archived);
  const last30Start = toISODate(subDays(new Date(), 29));
  const scheduledLast30 = activeHabits.reduce((sum, h) => {
    let count = 0;
    for (let i = 0; i < 30; i++) {
      const d = toISODate(subDays(new Date(), i));
      if (isHabitScheduledOnDate(h, d)) count++;
    }
    return sum + count;
  }, 0);
  const doneLast30 = completions.filter(
    (c) => c.completed_date >= last30Start && c.completed_date <= todayISO
  ).length;
  const habitConsistencyPct =
    scheduledLast30 > 0
      ? Math.min(100, Math.round((doneLast30 / scheduledLast30) * 100))
      : 0;

  // No Zero Days streak
  const nzdStreak = calculateHabitStreaks(
    noZeroDays.filter((n) => n.completed).map((n) => n.action_date),
    todayISO
  ).currentStreak;

  // Active 90-day challenge
  const activeChallenge =
    challenges.find((c) => c.status === "active") || challenges[0] || null;
  let challengeDay: number | null = null;
  let challengeProgressPct = 0;
  if (activeChallenge) {
    challengeDay = Math.max(
      1,
      Math.min(90, daysBetweenISO(activeChallenge.start_date, todayISO) + 1)
    );
    challengeProgressPct =
      activeChallenge.status === "completed"
        ? 100
        : Math.round((challengeDay / 90) * 100);
  }

  return {
    disciplineScore,
    disciplineStreak,
    totalHabitsCompleted: completions.length,
    habitConsistencyPct,
    totalTasksCompleted: tasks.filter((t) => t.completed).length,
    goalsAchieved: goals.filter((g) => g.status === "completed").length,
    totalWorkouts: sessions.length,
    challengeDay,
    challengeProgressPct,
    challengeName: activeChallenge?.name ?? null,
    noZeroDaysStreak: nzdStreak,
    achievementsUnlocked: userAchievements.length,
    achievementsTotal: allAchievements.length,
    levelProgress: resolveProfileLevel(disciplineScore),
    levelRecord,
  };
}
