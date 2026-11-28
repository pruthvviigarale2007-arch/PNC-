import { beforeEach, describe, expect, it } from "vitest";
import {
  computeWeeklyLearningGoalProgress,
  formatDuration,
  parseISO8601Duration,
  parseYouTubeInput,
  recordLearningCompletionAndSync,
} from "@/lib/youtube";
import { localDb } from "@/lib/localDb";
import type {
  SavedYouTubeVideo,
  YouTubeLearningGoal,
  YouTubeLearningHistory,
} from "@/types/database";

describe("YouTube URL & duration parsing", () => {
  it("parses watch, short, embed, raw video ID, and playlist URLs", () => {
    expect(parseYouTubeInput("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toEqual({
      type: "video",
      id: "dQw4w9WgXcQ",
    });
    expect(parseYouTubeInput("https://youtu.be/abc123XYZ99?t=42")).toEqual({
      type: "video",
      id: "abc123XYZ99",
    });
    expect(parseYouTubeInput("https://www.youtube.com/shorts/xyz987ABC11")).toEqual({
      type: "video",
      id: "xyz987ABC11",
    });
    expect(
      parseYouTubeInput("https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf")
    ).toEqual({
      type: "playlist",
      id: "PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf",
    });
    expect(parseYouTubeInput("dQw4w9WgXcQ")).toEqual({
      type: "video",
      id: "dQw4w9WgXcQ",
    });
  });

  it("parses ISO 8601 durations accurately", () => {
    expect(parseISO8601Duration("PT1H2M5S")).toBe(3725);
    expect(formatDuration(3725)).toBe("1:02:05");
    expect(formatDuration(95)).toBe("1:35");
  });
});

describe("Weekly learning target & double-count prevention", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("computes weekly learning goal progress without double-counting duplicate video IDs", () => {
    const goal: YouTubeLearningGoal = {
      id: "g1",
      user_id: "u1",
      title: "AI Study",
      category: "AI & Machine Learning",
      week_start: "2026-11-23",
      week_end: "2026-11-29",
      target_videos: 4,
      status: "active",
      created_at: "",
      updated_at: "",
    };

    const history: YouTubeLearningHistory[] = [
      {
        id: "h1",
        user_id: "u1",
        video_id: "vid11111111",
        saved_video_id: null,
        title: "Transformers Intro",
        channel_title: "3B1B",
        category: "AI & Machine Learning",
        duration_minutes: 25,
        completed_date: "2026-11-25",
        habit_synced: true,
        completed_at: "",
      },
      {
        id: "h2",
        user_id: "u1",
        video_id: "vid11111111", // Duplicate video_id should not double count
        saved_video_id: null,
        title: "Transformers Intro",
        channel_title: "3B1B",
        category: "AI & Machine Learning",
        duration_minutes: 25,
        completed_date: "2026-11-26",
        habit_synced: true,
        completed_at: "",
      },
      {
        id: "h3",
        user_id: "u1",
        video_id: "vid22222222",
        saved_video_id: null,
        title: "CSS Grid",
        channel_title: "WebDev",
        category: "Web Development", // Different category
        duration_minutes: 15,
        completed_date: "2026-11-26",
        habit_synced: true,
        completed_at: "",
      },
    ];

    const res = computeWeeklyLearningGoalProgress(goal, history);
    expect(res.completedCount).toBe(1);
    expect(res.percent).toBe(25);
  });

  it("syncs completion to Habit Tracker once and skips repeat completions", async () => {
    const { data: saved } = await localDb
      .from("saved_youtube_videos")
      .insert({
        user_id: "u1",
        video_id: "vidAAA11111",
        title: "Systems Engineering",
        channel_title: "MIT",
        category: "Programming",
        duration_seconds: 1800,
      })
      .select("*")
      .single();

    const vid = saved as SavedYouTubeVideo;

    const first = await recordLearningCompletionAndSync({
      userId: "u1",
      video: vid,
      existingHistory: [],
    });

    expect(first.alreadyCounted).toBe(false);
    expect(first.habitSynced).toBe(true);

    const { data: histRows } = await localDb
      .from("youtube_learning_history")
      .select("*")
      .eq("user_id", "u1");
    expect((histRows as YouTubeLearningHistory[]).length).toBe(1);

    // Completing the same video again should be prevented from double-counting
    const second = await recordLearningCompletionAndSync({
      userId: "u1",
      video: vid,
      existingHistory: histRows as YouTubeLearningHistory[],
    });
    expect(second.alreadyCounted).toBe(true);
  });
});
