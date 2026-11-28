import { beforeEach, describe, expect, it } from "vitest";
import {
  buildActivityComparisonRows,
  buildChallengeCompletionReport,
  buildDuoLeaderboard,
  buildParticipantSummary,
  connectByInviteCode,
  createDuoChallenge,
  ensureDuoPublicProfile,
  evaluateDuoAchievements,
  fetchAuditLogsForChallenge,
  respondToChallengeInvite,
  respondToFriendRequest,
  submitDuoCheckin,
  updateDuoPrivacySettings,
} from "@/lib/duo";
import { localDb } from "@/lib/localDb";
import type { DuoChallenge, DuoDailyActivitySnapshot, DuoFriendship } from "@/types/database";

describe("PNC Duo Challenge Engine", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("connects two independent accounts via unique invite code and requires acceptance", async () => {
    const p1 = await ensureDuoPublicProfile({
      userId: "user-a",
      displayName: "Alex",
      avatarUrl: null,
      pncUsername: "alex.builds",
    });
    await ensureDuoPublicProfile({
      userId: "user-b",
      displayName: "Sam",
      avatarUrl: null,
      pncUsername: "sam.lifts",
    });

    expect(p1?.invite_code).toMatch(/^PNC-/);

    const { error: reqErr } = await connectByInviteCode({
      code: p1!.invite_code,
      requesterId: "user-b",
      requesterName: "Sam",
    });
    expect(reqErr).toBeNull();

    // Before acceptance, creating a challenge must be rejected
    const blocked = await createDuoChallenge({
      creatorId: "user-b",
      creatorName: "Sam",
      partnerId: "user-a",
      templateKey: "21_day_habit",
      title: "21-Day Habit Challenge",
      description: "Test",
      category: "Discipline",
      startDate: "2026-11-28",
      durationDays: 21,
      dailyTargets: ["Complete habits"],
      weeklyTargets: ["6/7 check-ins"],
      completionCriteria: "competitive",
    });
    expect(blocked.error).toContain("Connect with this friend first");

    const { data: fRows } = await localDb.from("duo_friendships").select("*");
    const pending = (fRows as DuoFriendship[])[0];
    expect(pending.status).toBe("pending");

    await respondToFriendRequest(pending.id, "user-a", "user-b", "Alex", true);

    const allowed = await createDuoChallenge({
      creatorId: "user-b",
      creatorName: "Sam",
      partnerId: "user-a",
      templateKey: "21_day_habit",
      title: "21-Day Habit Challenge",
      description: "Test",
      category: "Discipline",
      startDate: "2026-11-28",
      durationDays: 21,
      dailyTargets: ["Complete habits"],
      weeklyTargets: ["6/7 check-ins"],
      completionCriteria: "competitive",
    });
    expect(allowed.error).toBeNull();
    expect(allowed.data?.status).toBe("pending_acceptance");

    // Check-in must stay locked until partner accepts
    const lockCheck = await submitDuoCheckin({
      challenge: allowed.data!,
      userId: "user-b",
      userName: "Sam",
      dateISO: "2026-11-28",
      status: "completed",
      targetsCompleted: ["Complete habits"],
      workoutCompleted: true,
      learningProgress: "Read 20p",
      reflection: "Strong start",
      motivationalMessage: "Let's go",
    });
    expect(lockCheck.error).toContain("both participants accept");

    await respondToChallengeInvite({
      challenge: allowed.data!,
      responderId: "user-a",
      responderName: "Alex",
      accept: true,
    });

    const { data: chActive } = await localDb
      .from("duo_challenges")
      .select("*")
      .eq("id", allowed.data!.id)
      .single();
    expect((chActive as DuoChallenge).status).toBe("active");
  });

  it("prevents duplicate daily check-ins, creates audit history on edits, and enforces privacy", async () => {
    await ensureDuoPublicProfile({
      userId: "user-1",
      displayName: "Player One",
      avatarUrl: null,
    });
    await ensureDuoPublicProfile({
      userId: "user-2",
      displayName: "Player Two",
      avatarUrl: null,
    });

    await localDb.from("duo_friendships").insert({
      requester_id: "user-1",
      recipient_id: "user-2",
      status: "accepted",
    });

    const { data: ch } = await createDuoChallenge({
      creatorId: "user-1",
      creatorName: "Player One",
      partnerId: "user-2",
      templateKey: "30_day_discipline",
      title: "30-Day Discipline Challenge",
      description: "Focus",
      category: "Discipline",
      startDate: "2026-11-28",
      durationDays: 30,
      dailyTargets: ["Deep work"],
      weeklyTargets: [],
      completionCriteria: "competitive",
    });
    await respondToChallengeInvite({
      challenge: ch!,
      responderId: "user-2",
      responderName: "Player Two",
      accept: true,
    });
    const { data: activeCh } = await localDb
      .from("duo_challenges")
      .select("*")
      .eq("id", ch!.id)
      .single();

    // First check-in
    const first = await submitDuoCheckin({
      challenge: activeCh as DuoChallenge,
      userId: "user-1",
      userName: "Player One",
      dateISO: "2026-11-28",
      status: "partially_completed",
      targetsCompleted: [],
      workoutCompleted: false,
      learningProgress: "",
      reflection: "Afternoon progress",
      motivationalMessage: "Keep pushing",
    });
    expect(first.error).toBeNull();

    // Second submission same date updates existing row + adds audit record
    const corrected = await submitDuoCheckin({
      challenge: activeCh as DuoChallenge,
      userId: "user-1",
      userName: "Player One",
      dateISO: "2026-11-28",
      status: "completed",
      targetsCompleted: ["Deep work"],
      workoutCompleted: true,
      learningProgress: "1 chapter",
      reflection: "Finished strong",
      motivationalMessage: "Done!",
      editReason: "Finished workout at night",
    });
    expect(corrected.error).toBeNull();
    expect(corrected.data?.edited_count).toBe(1);

    const { data: allCheckins } = await localDb.from("duo_daily_checkins").select("*");
    expect((allCheckins as unknown[]).length).toBe(1);

    const logs = await fetchAuditLogsForChallenge(ch!.id);
    expect(logs.length).toBe(1);
    expect(logs[0].previous_status).toBe("partially_completed");
    expect(logs[0].new_status).toBe("completed");

    // Partner disables sharing Discipline Score and Habits
    const priv2 = await updateDuoPrivacySettings("user-2", {
      share_discipline_score: false,
      share_habits: false,
      share_checkins: false,
    });

    const snap2: DuoDailyActivitySnapshot = {
      id: "s2",
      user_id: "user-2",
      snapshot_date: "2026-11-28",
      habits_completed: 5,
      habits_scheduled: 5,
      tasks_completed: 3,
      workouts_completed: 1,
      journal_logged: true,
      weekly_goals_completed: 1,
      weekly_goals_total: 2,
      monthly_goals_completed: 0,
      monthly_goals_total: 1,
      challenge_90d_pct: 20,
      discipline_score: 88,
      streak_days: 9,
      updated_at: "2026-11-28T10:00:00Z",
    };

    const maskedSummary = buildParticipantSummary({
      userId: "user-2",
      challenge: activeCh as DuoChallenge,
      snapshots: [snap2],
      checkins: [],
      privacy: priv2,
      isSelf: false,
    });
    expect(maskedSummary.visible.disciplineScore).toBe(false);
    expect(maskedSummary.latestDisciplineScore).toBe(0);
    expect(maskedSummary.habitsCompletedTotal).toBe(0);

    const compRows = buildActivityComparisonRows({
      timeframe: "today",
      todayISO: "2026-11-28",
      challenge: activeCh as DuoChallenge,
      myId: "user-1",
      friendId: "user-2",
      snapshots: [snap2],
      myPrivacy: null,
      friendPrivacy: priv2,
    });
    const dsRow = compRows.find((r) => r.label === "Discipline Score");
    expect(dsRow?.friendValue).toBe("Private");
  });

  it("handles tied scores in leaderboard & completion report and unlocks achievements", async () => {
    const ch: DuoChallenge = {
      id: "ch-tie",
      creator_id: "u1",
      partner_id: "u2",
      template_key: "21_day_habit",
      title: "21-Day Habit Challenge",
      description: "",
      category: "Discipline",
      start_date: "2026-11-01",
      end_date: "2026-11-21",
      duration_days: 21,
      daily_targets: [],
      weekly_targets: [],
      completion_criteria: "competitive",
      status: "completed",
      creator_accepted: true,
      partner_accepted: true,
      accepted_at: "2026-11-01T00:00:00Z",
      completed_at: "2026-11-21T23:59:00Z",
      created_at: "2026-11-01T00:00:00Z",
      updated_at: "2026-11-21T23:59:00Z",
    };

    await localDb
      .from("duo_challenges")
      .insert(ch as unknown as Record<string, unknown>);
    const sum1 = buildParticipantSummary({
      userId: "u1",
      challenge: ch,
      snapshots: [],
      checkins: [],
      privacy: null,
      isSelf: true,
    });
    const sum2 = buildParticipantSummary({
      userId: "u2",
      challenge: ch,
      snapshots: [],
      checkins: [],
      privacy: null,
      isSelf: false,
    });

    const lb = buildDuoLeaderboard(sum1, sum2);
    expect(lb.isTie).toBe(true);

    const report = buildChallengeCompletionReport({
      challenge: ch,
      myName: "Alex",
      friendName: "Sam",
      mySummary: sum1,
      friendSummary: sum2,
      sharedAchievements: [],
    });
    expect(report.isTie).toBe(true);
    expect(report.winnerLabel).toContain("Tie");

    const unlocked = await evaluateDuoAchievements("u1");
    expect(unlocked).toContain("First Challenge Together");
  });
});
