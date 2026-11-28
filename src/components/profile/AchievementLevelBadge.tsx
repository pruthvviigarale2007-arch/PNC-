import { Crown, Flame, Shield, Sparkles } from "lucide-react";
import type { ProfileAchievementLevel } from "@/types/database";
import { cn } from "@/lib/utils";

const BADGE_STYLES: Record<
  ProfileAchievementLevel,
  { cls: string; icon: typeof Shield }
> = {
  BEGINNER: {
    cls: "border-slate-300/30 bg-slate-400/10 text-slate-200",
    icon: Shield,
  },
  WARRIOR: {
    cls: "border-blue-400/45 bg-blue-500/15 text-blue-300 shadow-[0_0_12px_-3px_rgba(59,130,246,0.5)]",
    icon: Flame,
  },
  ELITE: {
    cls: "border-emerald-400/50 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_-3px_rgba(16,185,129,0.55)]",
    icon: Sparkles,
  },
  LEGEND: {
    cls: "border-red-400/60 bg-red-500/20 text-red-200 shadow-[0_0_16px_-2px_rgba(239,68,68,0.65)]",
    icon: Crown,
  },
};

export function AchievementLevelBadge({
  level,
  size = "md",
  className,
}: {
  level: ProfileAchievementLevel;
  size?: "sm" | "md";
  className?: string;
}) {
  const cfg = BADGE_STYLES[level];
  const Icon = cfg.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded border font-mono font-semibold uppercase tracking-wider",
        size === "sm" ? "px-1.5 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]",
        cfg.cls,
        className
      )}
    >
      <Icon className={size === "sm" ? "h-2.5 w-2.5" : "h-3 w-3"} />
      <span>{level}</span>
    </span>
  );
}
