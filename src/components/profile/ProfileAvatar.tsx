import { useState } from "react";
import type { ProfileAchievementLevel } from "@/types/database";
import { ProfileHoverPreview } from "@/components/profile/ProfileHoverPreview";
import { AchievementLevelBadge } from "@/components/profile/AchievementLevelBadge";
import { cn } from "@/lib/utils";

const AVATAR_RING: Record<ProfileAchievementLevel, string> = {
  BEGINNER: "border-slate-300/30",
  WARRIOR: "border-blue-400/70 shadow-[0_0_10px_-2px_rgba(59,130,246,0.6)]",
  ELITE: "border-emerald-400/75 shadow-[0_0_10px_-2px_rgba(16,185,129,0.65)]",
  LEGEND: "border-red-400/85 shadow-[0_0_12px_-1px_rgba(239,68,68,0.75)]",
};

interface ProfileAvatarProps {
  displayName: string;
  avatarUrl: string | null;
  level: ProfileAchievementLevel;
  score: number;
  onClick: () => void;
}

export function ProfileAvatar({
  displayName,
  avatarUrl,
  level,
  score,
  onClick,
}: ProfileAvatarProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="relative min-w-0 flex-1"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <ProfileHoverPreview
        visible={hovered}
        displayName={displayName}
        avatarUrl={avatarUrl}
        level={level}
        score={score}
      />

      <button
        type="button"
        onClick={onClick}
        className="flex w-full min-w-0 items-center gap-2.5 rounded-md px-1 py-1 text-left transition-colors hover:bg-secondary/60"
        aria-label="Open Achievement Report Card"
      >
        <div
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded border bg-secondary text-[11px] font-semibold text-foreground transition-shadow",
            AVATAR_RING[level]
          )}
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName}
              className="h-full w-full object-cover"
            />
          ) : (
            displayName[0]?.toUpperCase() || "P"
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-foreground">
            {displayName}
          </p>
          <div className="mt-0.5 flex items-center gap-1.5">
            <AchievementLevelBadge level={level} size="sm" />
          </div>
        </div>
      </button>
    </div>
  );
}
