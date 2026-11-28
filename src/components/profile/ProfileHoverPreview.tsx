import type { ProfileAchievementLevel } from "@/types/database";
import { AchievementLevelBadge } from "@/components/profile/AchievementLevelBadge";
import { FlameAnimation, LEVEL_PALETTES } from "@/components/profile/FlameAnimation";
import { cn } from "@/lib/utils";

interface ProfileHoverPreviewProps {
  visible: boolean;
  displayName: string;
  avatarUrl: string | null;
  level: ProfileAchievementLevel;
  score: number;
}

export function ProfileHoverPreview({
  visible,
  displayName,
  avatarUrl,
  level,
  score,
}: ProfileHoverPreviewProps) {
  if (!visible) return null;
  const palette = LEVEL_PALETTES[level];

  return (
    <div
      role="tooltip"
      className={cn(
        "pnc-animate-hover-preview pnc-card-interactive pointer-events-none absolute bottom-full left-0 z-50 mb-2 hidden w-60 overflow-hidden rounded-lg border p-3 text-white shadow-2xl lg:block",
        palette.cardBgClass,
        palette.borderClass
      )}
    >
      <FlameAnimation level={level} mode="mini" active={visible} hovered={visible} />

      <div className="relative z-10 flex items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/15 bg-black/40 text-xs font-semibold text-white">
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
          <p className="truncate text-xs font-semibold text-white">{displayName}</p>
          <div className="mt-1 flex items-center gap-1.5">
            <AchievementLevelBadge level={level} size="sm" />
            <span className="font-mono text-[10px] text-white/75">
              {score}/100
            </span>
          </div>
        </div>
      </div>

      <p className="relative z-10 mt-2 text-[10px] text-white/65">
        Click to open achievement report card
      </p>
    </div>
  );
}
