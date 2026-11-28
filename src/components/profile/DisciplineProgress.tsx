import type { ProfileAchievementLevel } from "@/types/database";
import { cn } from "@/lib/utils";

const RING_COLORS: Record<ProfileAchievementLevel, string> = {
  BEGINNER: "#cbd5e1",
  WARRIOR: "#3b82f6",
  ELITE: "#10b981",
  LEGEND: "#ef4444",
};

export function DisciplineProgress({
  score,
  streak,
  level,
}: {
  score: number;
  streak: number;
  level: ProfileAchievementLevel;
}) {
  const clamped = Math.min(100, Math.max(0, score));
  const size = 96;
  const strokeWidth = 7;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex items-center gap-4">
      <div
        className="relative inline-flex shrink-0 items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke={RING_COLORS[level]}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-500 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-2xl font-bold tabular-nums text-white">
            {score}
          </span>
          <span className="font-mono text-[10px] text-white/60">/ 100</span>
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-xs font-medium text-white/70">Discipline Score</p>
        <p className="font-mono text-sm font-semibold text-white">
          {streak} day{streak === 1 ? "" : "s"} streak
        </p>
        <p
          className={cn(
            "text-[11px]",
            level === "LEGEND"
              ? "text-red-300"
              : level === "ELITE"
                ? "text-emerald-300"
                : level === "WARRIOR"
                  ? "text-blue-300"
                  : "text-slate-300"
          )}
        >
          Verified database score
        </p>
      </div>
    </div>
  );
}
