import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckSquare,
  Crown,
  Dumbbell,
  Flame,
  Loader2,
  Repeat,
  Settings,
  ShieldCheck,
  Target,
  Trophy,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  DEFAULT_LEVEL_THRESHOLDS,
  fetchProfileReportStats,
  type ProfileReportStats,
} from "@/lib/levels";
import type { ProfileAchievementLevel } from "@/types/database";
import { AchievementLevelBadge } from "@/components/profile/AchievementLevelBadge";
import { DisciplineProgress } from "@/components/profile/DisciplineProgress";
import { FlameAnimation, LEVEL_PALETTES } from "@/components/profile/FlameAnimation";
import { LevelProgressBar } from "@/components/profile/LevelProgressBar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ProfileReportModalProps {
  open: boolean;
  onClose: () => void;
  levelUpEvent?: {
    previousLevel: ProfileAchievementLevel;
    newLevel: ProfileAchievementLevel;
    score: number;
  } | null;
  onDismissLevelUp?: () => void;
}

export function ProfileReportModal({
  open,
  onClose,
  levelUpEvent,
  onDismissLevelUp,
}: ProfileReportModalProps) {
  const { user, profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<ProfileReportStats | null>(null);

  const loadStats = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const data = await fetchProfileReportStats(user.id);
    setStats(data);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    if (open) {
      void loadStats();
    }
  }, [open, loadStats]);

  // Prevent background scrolling & close on Escape
  useEffect(() => {
    if (!open && !levelUpEvent) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (levelUpEvent && onDismissLevelUp) onDismissLevelUp();
        if (open) onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose, levelUpEvent, onDismissLevelUp]);

  const displayName =
    profile?.full_name || user?.email?.split("@")[0] || "Builder";

  // Dedicated Level-Up Celebration Overlay (fires once when reaching a new tier)
  if (levelUpEvent && !open) {
    const level = levelUpEvent.newLevel;
    const palette = LEVEL_PALETTES[level];
    const cfg = DEFAULT_LEVEL_THRESHOLDS.find((t) => t.level === level);

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
        onClick={onDismissLevelUp}
      >
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "pnc-animate-modal relative w-full max-w-md overflow-hidden rounded-lg border p-6 text-center text-white",
            palette.cardBgClass,
            palette.borderClass
          )}
        >
          <FlameAnimation level={level} mode="full" active />

          <button
            type="button"
            onClick={onDismissLevelUp}
            className="absolute right-3.5 top-3.5 z-20 rounded p-1 text-white/60 hover:bg-white/10 hover:text-white"
            aria-label="Close celebration"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="relative z-10 space-y-4 py-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/70">
              Achievement Level Up
            </p>
            <div className="flex justify-center">
              <AchievementLevelBadge level={level} />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">
              {level} TIER UNLOCKED
            </h2>
            <p className="text-xs leading-relaxed text-white/80">
              {cfg?.congratulationsMessage}
            </p>
            <p className="font-mono text-xs text-white/70">
              Discipline Score: <strong className="text-white">{levelUpEvent.score}/100</strong>
            </p>
            <div className="pt-2">
              <Button
                size="sm"
                onClick={onDismissLevelUp}
                className="bg-white text-black hover:bg-white/90"
              >
                Continue Building
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!open) return null;

  const level: ProfileAchievementLevel =
    stats?.levelProgress.currentLevel || "BEGINNER";
  const palette = LEVEL_PALETTES[level];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="PNC Achievement Report Card"
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "pnc-animate-modal relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border text-white",
          palette.cardBgClass,
          palette.borderClass
        )}
      >
        {/* Continuous Level-Specific Edge Flame Animation */}
        <FlameAnimation level={level} mode="full" active={open} />

        {/* Content Layer */}
        <div className="relative z-10 space-y-5 p-5 sm:p-7">
          {/* Top Header */}
          <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/20 bg-black/40 text-lg font-semibold text-white">
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  displayName[0]?.toUpperCase() || "P"
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold tracking-tight text-white">
                    {displayName}
                  </h2>
                  <AchievementLevelBadge level={level} />
                </div>
                <p className="mt-1 text-xs text-white/65">
                  PNC Personal Achievement Report Card
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-white/70 hover:bg-white/10 hover:text-white"
                onClick={onClose}
                title="Edit profile in Settings"
              >
                <Link to="/settings">
                  <Settings className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-white/70 hover:bg-white/10 hover:text-white"
                onClick={onClose}
                aria-label="Close report card"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {loading || !stats ? (
            <div className="flex h-48 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-white/70" />
            </div>
          ) : (
            <>
              {/* Score Ring & Level Progress */}
              <div className="grid gap-4 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-5">
                  <DisciplineProgress
                    score={stats.disciplineScore}
                    streak={stats.disciplineStreak}
                    level={level}
                  />
                </div>
                <div className="sm:col-span-7">
                  <LevelProgressBar summary={stats.levelProgress} />
                </div>
              </div>

              {/* Maximum Level Indicator for LEGEND */}
              {stats.levelProgress.isMaxLevel && (
                <div className="flex items-center justify-between rounded-md border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-100">
                  <div className="flex items-center gap-2">
                    <Crown className="h-4 w-4 text-red-300" />
                    <span className="font-medium">
                      Maximum Achievement Level Reached — Crimson Legend
                    </span>
                  </div>
                  <span className="font-mono text-[11px]">TIER 4/4</span>
                </div>
              )}

              {/* Verified Database Metrics Grid */}
              <div className="grid grid-cols-2 divide-y divide-white/10 overflow-hidden rounded-md border border-white/10 bg-black/40 sm:grid-cols-3 sm:divide-x">
                <div className="p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-white/60">
                    <Repeat className="h-3.5 w-3.5" />
                    <span>Habits Completed</span>
                  </div>
                  <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                    {stats.totalHabitsCompleted}
                  </p>
                  <p className="font-mono text-[10px] text-white/55">
                    {stats.habitConsistencyPct}% consistency (30d)
                  </p>
                </div>

                <div className="p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-white/60">
                    <CheckSquare className="h-3.5 w-3.5" />
                    <span>Tasks Completed</span>
                  </div>
                  <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                    {stats.totalTasksCompleted}
                  </p>
                </div>

                <div className="p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-white/60">
                    <Target className="h-3.5 w-3.5" />
                    <span>Goals Achieved</span>
                  </div>
                  <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                    {stats.goalsAchieved}
                  </p>
                </div>

                <div className="p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-white/60">
                    <Dumbbell className="h-3.5 w-3.5" />
                    <span>Total Workouts</span>
                  </div>
                  <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                    {stats.totalWorkouts}
                  </p>
                </div>

                <div className="p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-white/60">
                    <Flame className="h-3.5 w-3.5" />
                    <span>90-Day Challenge</span>
                  </div>
                  <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                    {stats.challengeDay ? `Day ${stats.challengeDay}` : "—"}
                  </p>
                  <p className="font-mono text-[10px] text-white/55">
                    {stats.challengeDay
                      ? `${stats.challengeProgressPct}% complete`
                      : "No active challenge"}
                  </p>
                </div>

                <div className="p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-white/60">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>No Zero Days</span>
                  </div>
                  <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                    {stats.noZeroDaysStreak}d
                  </p>
                  <p className="font-mono text-[10px] text-white/55">
                    Consecutive streak
                  </p>
                </div>
              </div>

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-white/70">
                <div className="flex items-center gap-2">
                  <Trophy className="h-3.5 w-3.5 text-white/75" />
                  <span>
                    Achievements unlocked:{" "}
                    <strong className="font-mono text-white">
                      {stats.achievementsUnlocked}/{stats.achievementsTotal}
                    </strong>
                  </span>
                </div>
                <span className="font-mono text-[10px] text-white/50">
                  ESC OR CLICK OUTSIDE TO CLOSE
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
