import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { resolveProfileLevel } from "@/lib/levels";
import { FlameAnimation } from "@/components/profile/FlameAnimation";
import { AchievementLevelBadge } from "@/components/profile/AchievementLevelBadge";
import { LevelProgressBar } from "@/components/profile/LevelProgressBar";
import { recalculateDisciplineAndAchievements } from "@/lib/sync";
import { localDb } from "@/lib/localDb";
import type { UserAchievementLevel } from "@/types/database";

describe("resolveProfileLevel", () => {
  it("maps all four default score bands accurately", () => {
    const b = resolveProfileLevel(12);
    expect(b.currentLevel).toBe("BEGINNER");
    expect(b.nextLevel).toBe("WARRIOR");
    expect(b.pointsNeeded).toBe(13);
    expect(b.isMaxLevel).toBe(false);

    const w = resolveProfileLevel(25);
    expect(w.currentLevel).toBe("WARRIOR");
    expect(w.nextLevel).toBe("ELITE");
    expect(w.pointsNeeded).toBe(25);

    const e = resolveProfileLevel(62.5);
    expect(e.currentLevel).toBe("ELITE");
    expect(e.nextLevel).toBe("LEGEND");
    expect(e.pointsNeeded).toBe(12.5);
    expect(e.progressPct).toBe(50);

    const l = resolveProfileLevel(88);
    expect(l.currentLevel).toBe("LEGEND");
    expect(l.nextLevel).toBeNull();
    expect(l.pointsNeeded).toBe(0);
    expect(l.isMaxLevel).toBe(true);
  });

  it("supports custom configurable thresholds", () => {
    const custom = [
      {
        level: "BEGINNER" as const,
        rank: 1,
        label: "Beginner",
        minScore: 0,
        maxScore: 39,
        tagline: "Start",
        congratulationsMessage: "Go",
      },
      {
        level: "WARRIOR" as const,
        rank: 2,
        label: "Warrior",
        minScore: 40,
        maxScore: 100,
        tagline: "Mid",
        congratulationsMessage: "Go",
      },
    ];
    expect(resolveProfileLevel(35, custom).currentLevel).toBe("BEGINNER");
    expect(resolveProfileLevel(40, custom).currentLevel).toBe("WARRIOR");
  });
});

describe("FlameAnimation & Badge visual tiers", () => {
  it("renders no flame overlay for BEGINNER and animated flames for WARRIOR/ELITE/LEGEND", () => {
    const { container: beg } = render(<FlameAnimation level="BEGINNER" />);
    expect(beg.firstChild).toBeNull();

    const { container: war } = render(<FlameAnimation level="WARRIOR" />);
    expect(war.querySelector("svg")).not.toBeNull();

    const { container: eli } = render(<FlameAnimation level="ELITE" />);
    expect(eli.querySelectorAll("svg").length).toBe(2);

    const { container: leg } = render(<FlameAnimation level="LEGEND" hovered />);
    expect(leg.querySelectorAll("svg").length).toBe(2);
    expect(leg.firstElementChild?.className).toContain("brightness-125");
  });

  it("displays max-level indicator for LEGEND in LevelProgressBar", () => {
    const summary = resolveProfileLevel(92);
    const { getByText } = render(<LevelProgressBar summary={summary} />);
    expect(getByText("MAX LEVEL ACHIEVED")).toBeInTheDocument();

    const { container: badgeContainer } = render(
      <AchievementLevelBadge level="LEGEND" />
    );
    expect(badgeContainer).toHaveTextContent("LEGEND");
  });
});

describe("Level-up database sync & no duplicate celebration", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("records level progression and avoids re-triggering level-up celebration on repeat syncs", async () => {
    const listener = vi.fn();
    window.addEventListener("pnc:level-up", listener);

    // Create 1 completed habit + 1 completed task -> high Discipline Score (100) -> LEGEND
    const { data: habit } = await localDb
      .from("habits")
      .insert({
        user_id: "u1",
        title: "Deep Work",
        category: "Productivity",
        start_date: "2026-11-01",
      })
      .select("*")
      .single();

    await localDb.from("habit_completions").insert({
      user_id: "u1",
      habit_id: (habit as { id: string }).id,
      completed_date: "2026-11-28",
    });

    await recalculateDisciplineAndAchievements("u1", "test_first", "2026-11-28");
    expect(listener).toHaveBeenCalledTimes(1);

    const { data: lvlRow } = await localDb
      .from("user_achievement_levels")
      .select("*")
      .eq("user_id", "u1")
      .single();
    expect((lvlRow as UserAchievementLevel).current_level).toBe("LEGEND");
    expect((lvlRow as UserAchievementLevel).celebrated_level).toBe("LEGEND");

    // Re-running sync / refreshing should NOT re-trigger level-up celebration
    await recalculateDisciplineAndAchievements("u1", "test_repeat", "2026-11-28");
    expect(listener).toHaveBeenCalledTimes(1);

    window.removeEventListener("pnc:level-up", listener);
  });
});
