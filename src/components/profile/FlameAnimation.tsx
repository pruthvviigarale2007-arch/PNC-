import type { CSSProperties } from "react";
import type { ProfileAchievementLevel } from "@/types/database";
import { cn } from "@/lib/utils";

interface FlameAnimationProps {
  level: ProfileAchievementLevel;
  mode?: "mini" | "full";
  active?: boolean;
  hovered?: boolean;
  className?: string;
}

interface LevelPalette {
  borderClass: string;
  hoverBorderClass: string;
  cardBgClass: string;
  auraStyle: string;
  spotlightColor: string;
  outerFlame: string;
  innerFlame: string;
  emberColor: string;
}

export const LEVEL_PALETTES: Record<ProfileAchievementLevel, LevelPalette> = {
  BEGINNER: {
    borderClass: "border-slate-300/25 shadow-[0_0_18px_-8px_rgba(226,232,240,0.2)]",
    hoverBorderClass: "hover:border-slate-200/45 hover:shadow-[0_0_28px_-4px_rgba(226,232,240,0.35)]",
    cardBgClass: "bg-gradient-to-b from-[#15171c] to-[#0e1014]",
    auraStyle: "radial-gradient(circle at 50% 0%, rgba(226,232,240,0.08), transparent 65%)",
    spotlightColor: "rgba(226, 232, 240, 0.12)",
    outerFlame: "transparent",
    innerFlame: "transparent",
    emberColor: "#e2e8f0",
  },
  WARRIOR: {
    borderClass:
      "border-blue-500/60 shadow-[0_0_28px_-4px_rgba(59,130,246,0.45)]",
    hoverBorderClass:
      "hover:border-blue-400/85 hover:shadow-[0_0_46px_0px_rgba(59,130,246,0.7)]",
    cardBgClass: "bg-gradient-to-b from-[#0a1633] via-[#070f24] to-[#050a18]",
    auraStyle:
      "radial-gradient(circle at 50% 100%, rgba(37,99,235,0.28), transparent 65%), radial-gradient(circle at 50% 0%, rgba(96,165,250,0.18), transparent 60%)",
    spotlightColor: "rgba(59, 130, 246, 0.22)",
    outerFlame: "#2563eb",
    innerFlame: "#60a5fa",
    emberColor: "#93c5fd",
  },
  ELITE: {
    borderClass:
      "border-emerald-500/65 shadow-[0_0_32px_-4px_rgba(16,185,129,0.5)]",
    hoverBorderClass:
      "hover:border-emerald-400/90 hover:shadow-[0_0_50px_0px_rgba(16,185,129,0.75)]",
    cardBgClass: "bg-gradient-to-b from-[#062116] via-[#04150e] to-[#030d09]",
    auraStyle:
      "radial-gradient(circle at 50% 100%, rgba(16,185,129,0.3), transparent 65%), radial-gradient(circle at 50% 0%, rgba(52,211,153,0.22), transparent 60%)",
    spotlightColor: "rgba(16, 185, 129, 0.24)",
    outerFlame: "#059669",
    innerFlame: "#34d399",
    emberColor: "#6ee7b7",
  },
  LEGEND: {
    borderClass:
      "border-red-500/75 shadow-[0_0_42px_-2px_rgba(239,68,68,0.65)]",
    hoverBorderClass:
      "hover:border-red-400 hover:shadow-[0_0_64px_2px_rgba(239,68,68,0.88)]",
    cardBgClass: "bg-gradient-to-b from-[#28080d] via-[#170508] to-[#0d0305]",
    auraStyle:
      "radial-gradient(circle at 50% 100%, rgba(220,38,38,0.38), transparent 68%), radial-gradient(circle at 50% 0%, rgba(248,113,113,0.28), transparent 60%)",
    spotlightColor: "rgba(239, 68, 68, 0.28)",
    outerFlame: "#dc2626",
    innerFlame: "#fb923c",
    emberColor: "#fca5a5",
  },
};

const FULL_EMBERS = [
  { left: "8%", bottom: "4px", size: 4, duration: "2.3s", delay: "0s", drift: "-6px" },
  { left: "18%", bottom: "2px", size: 3, duration: "2.8s", delay: "0.4s", drift: "8px" },
  { left: "31%", bottom: "6px", size: 4, duration: "2.1s", delay: "0.9s", drift: "-4px" },
  { left: "46%", bottom: "3px", size: 5, duration: "2.5s", delay: "0.2s", drift: "5px" },
  { left: "62%", bottom: "4px", size: 3, duration: "2.7s", delay: "1.1s", drift: "-7px" },
  { left: "77%", bottom: "2px", size: 4, duration: "2.2s", delay: "0.6s", drift: "6px" },
  { left: "89%", bottom: "5px", size: 4, duration: "2.6s", delay: "1.4s", drift: "-5px" },
];

const MINI_EMBERS = [
  { left: "16%", bottom: "2px", size: 3, duration: "2.1s", delay: "0s", drift: "-4px" },
  { left: "50%", bottom: "2px", size: 3, duration: "2.4s", delay: "0.6s", drift: "4px" },
  { left: "84%", bottom: "2px", size: 3, duration: "2.0s", delay: "1.1s", drift: "-3px" },
];

export function FlameAnimation({
  level,
  mode = "full",
  active = true,
  hovered = false,
  className,
}: FlameAnimationProps) {
  const palette = LEVEL_PALETTES[level];
  if (level === "BEGINNER" || !active) {
    return null;
  }

  const isLegend = level === "LEGEND";
  const isMini = mode === "mini";
  const embers = isMini ? MINI_EMBERS : FULL_EMBERS;
  const flameCls = isLegend ? "pnc-animate-flame-fast" : "pnc-animate-flame";

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden rounded-lg transition-all duration-300",
        hovered ? "scale-[1.015] brightness-125" : "scale-100 brightness-100",
        className
      )}
    >
      {/* Ambient Level Aura */}
      <div
        className="pnc-animate-aura absolute inset-0"
        style={{ background: palette.auraStyle }}
      />

      {/* Top & Bottom Edge Flame Glows */}
      <div
        className={cn(
          "pnc-animate-wave absolute -bottom-3 -left-4 -right-4 blur-md",
          isMini ? "h-6 opacity-75" : isLegend ? "h-12 opacity-95" : "h-9 opacity-85"
        )}
        style={{
          background: `linear-gradient(to top, ${palette.outerFlame}, ${palette.innerFlame} 45%, transparent)`,
        }}
      />
      <div
        className={cn(
          "pnc-animate-wave absolute -left-4 -right-4 -top-3 blur-md",
          isMini ? "h-4 opacity-50" : isLegend ? "h-9 opacity-80" : "h-6 opacity-60"
        )}
        style={{
          background: `linear-gradient(to bottom, ${palette.outerFlame}, transparent)`,
        }}
      />

      {/* Side Edge Flame Ribbons */}
      <div
        className={cn(
          flameCls,
          "absolute bottom-0 left-0 top-0 blur-sm",
          isMini ? "w-2 opacity-60" : isLegend ? "w-4 opacity-85" : "w-3 opacity-70"
        )}
        style={{
          background: `linear-gradient(to right, ${palette.outerFlame}, transparent)`,
        }}
      />
      <div
        className={cn(
          flameCls,
          "absolute bottom-0 right-0 top-0 blur-sm",
          isMini ? "w-2 opacity-60" : isLegend ? "w-4 opacity-85" : "w-3 opacity-70"
        )}
        style={{
          background: `linear-gradient(to left, ${palette.outerFlame}, transparent)`,
        }}
      />

      {/* SVG Organic Flame Tongues along Bottom Edge */}
      <svg
        viewBox="0 0 400 44"
        preserveAspectRatio="none"
        className={cn(
          flameCls,
          "absolute bottom-0 left-0 w-full",
          isMini ? "h-4 opacity-85" : isLegend ? "h-10 opacity-95" : "h-7 opacity-85"
        )}
      >
        <path
          d="M0,44 L0,30 Q20,8 40,28 T80,24 T120,16 T160,28 T200,14 T240,26 T280,18 T320,28 T360,16 T400,28 L400,44 Z"
          fill={palette.outerFlame}
          fillOpacity={isLegend ? 0.72 : 0.55}
        />
        <path
          d="M0,44 L0,34 Q25,18 50,32 T100,26 T150,20 T200,28 T250,18 T300,30 T350,22 T400,32 L400,44 Z"
          fill={palette.innerFlame}
          fillOpacity={isLegend ? 0.85 : 0.65}
        />
      </svg>

      {/* Extra Top Crown Flame Tongues for ELITE & LEGEND */}
      {!isMini && (level === "ELITE" || isLegend) && (
        <svg
          viewBox="0 0 400 32"
          preserveAspectRatio="none"
          className={cn(
            flameCls,
            "absolute left-0 top-0 w-full rotate-180",
            isLegend ? "h-6 opacity-80" : "h-4 opacity-55"
          )}
        >
          <path
            d="M0,32 L0,20 Q30,6 60,20 T120,14 T180,22 T240,12 T300,20 T360,14 T400,22 L400,32 Z"
            fill={palette.outerFlame}
            fillOpacity="0.6"
          />
        </svg>
      )}

      {/* Rising Animated Ember Particles */}
      {embers.map((ember, idx) => {
        if (!isLegend && !isMini && idx % 2 === 1 && level === "WARRIOR") {
          return null;
        }
        const style = {
          left: ember.left,
          bottom: ember.bottom,
          width: `${ember.size}px`,
          height: `${ember.size}px`,
          backgroundColor: palette.emberColor,
          boxShadow: `0 0 8px ${palette.outerFlame}`,
          "--ember-duration": ember.duration,
          "--ember-delay": ember.delay,
          "--ember-drift": ember.drift,
        } as CSSProperties;

        return (
          <span
            key={idx}
            className="pnc-animate-ember absolute rounded-full"
            style={style}
          />
        );
      })}
    </div>
  );
}
