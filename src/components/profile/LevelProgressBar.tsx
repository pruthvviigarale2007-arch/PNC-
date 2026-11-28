import { Crown } from "lucide-react";
import type { LevelProgressSummary } from "@/lib/levels";
import { cn } from "@/lib/utils";

const BAR_COLORS = {
  BEGINNER: "bg-slate-300",
  WARRIOR: "bg-blue-400",
  ELITE: "bg-emerald-400",
  LEGEND: "bg-gradient-to-r from-red-500 via-orange-400 to-red-400",
};

export function LevelProgressBar({ summary }: { summary: LevelProgressSummary }) {
  const { currentLevel, nextLevel, score, pointsNeeded, progressPct, isMaxLevel } =
    summary;

  return (
    <div className="space-y-2 rounded-md border border-white/10 bg-black/35 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-mono font-semibold text-white">{currentLevel}</span>
          <span className="text-white/50">·</span>
          <span className="font-mono text-white/80">Score {score}/100</span>
        </div>

        {isMaxLevel ? (
          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-red-300">
            <Crown className="h-3.5 w-3.5" />
            MAX LEVEL ACHIEVED
          </span>
        ) : (
          <span className="font-mono text-[11px] text-white/75">
            Next: <strong className="text-white">{nextLevel}</strong> ({pointsNeeded}{" "}
            pts needed)
          </span>
        )}
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-500",
            BAR_COLORS[currentLevel]
          )}
          style={{ width: `${isMaxLevel ? 100 : progressPct}%` }}
        />
      </div>

      <div className="flex items-center justify-between font-mono text-[10px] text-white/55">
        <span>{summary.currentConfig.tagline}</span>
        <span>{isMaxLevel ? "100%" : `${progressPct}%`}</span>
      </div>
    </div>
  );
}
