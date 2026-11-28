import { addDays, format, parseISO, subDays } from "date-fns";
import { supabase } from "@/lib/supabase";
import { daysBetweenISO, toISODate } from "@/lib/date";
import { calculateHabitStreaks, isHabitScheduledOnDate } from "@/lib/discipline";
import type {
  DuoAchievement,
  DuoActivityFeedItem,
  DuoChallenge,
  DuoChallengeCategory,
  DuoChallengeTemplateKey,
  DuoCheckinAuditLog,
  DuoCheckinStatus,
  DuoCompletionCriteria,
  DuoDailyActivitySnapshot,
  DuoDailyCheckin,
  DuoFriendship,
  DuoNotification,
  DuoNotificationPreferences,
  DuoNotificationType,
  DuoPrivacySettings,
  DuoPublicProfile,
  DuoReactionEmoji,
  DuoUserAchievement,
  Goal,
  Habit,
  HabitCompletion,
  NoZeroDay,
  ProfileAchievementLevel,
  Task,
  TransformationChallenge,
  UserAchievementLevel,
  WorkoutSession,
} from "@/types/database";

export const CHECKIN_EDIT_WINDOW_HOURS = 24;

export interface DuoChallengeTemplate {
  key: DuoChallengeTemplateKey;
  title: string;
  description: string;
  category: DuoChallengeCategory;
  durationDays: number;
  dailyTargets: string[];
  weeklyTargets: string[];
  defaultCriteria: DuoCompletionCriteria;
}

export const DUO_CHALLENGE_TEMPLATES: DuoChallengeTemplate[] = [
  {
    key: "21_day_habit",
    title: "21-Day Habit Challenge",
    description:
      "Build automatic daily consistency over 21 days by locking in core habits together.",
    category: "Discipline",
    durationDays: 21,
    dailyTargets: [
      "Complete all scheduled daily habits",
      "Log daily Duo check-in before midnight",
      "Protect a No Zero Day",
    ],
    weeklyTargets: ["Maintain 6/7 check-in days per week", "Weekly review reflection"],
    defaultCriteria: "collaborative",
  },
  {
    key: "30_day_discipline",
    title: "30-Day Discipline Challenge",
    description:
      "Hold the standard for 30 days across habits, deep work tasks, and evening reflection.",
    category: "Discipline",
    durationDays: 30,
    dailyTargets: [
      "75+ Discipline Score",
      "Complete 3 priority tasks",
      "Submit daily reflection check-in",
    ],
    weeklyTargets: ["Average Discipline Score >= 75", "Zero missed check-ins"],
    defaultCriteria: "competitive",
  },
  {
    key: "30_day_gym",
    title: "30-Day Gym Challenge",
    description:
      "Stay accountable to strength and conditioning targets side-by-side for 30 days.",
    category: "Gym",
    durationDays: 30,
    dailyTargets: [
      "Complete scheduled workout or active recovery",
      "Hit hydration & protein habit",
      "Log training check-in",
    ],
    weeklyTargets: ["Complete 4+ gym sessions per week", "Progressive overload log"],
    defaultCriteria: "competitive",
  },
  {
    key: "30_day_no_zero",
    title: "30-Day No Zero Days Challenge",
    description:
      "Refuse to break the chain: at least one meaningful step forward every single day for a month.",
    category: "No Zero Days",
    durationDays: 30,
    dailyTargets: [
      "Record at least 1 habit, task, or workout",
      "Confirm No Zero Day check-in",
    ],
    weeklyTargets: ["7/7 active days per week", "Motivate your partner twice"],
    defaultCriteria: "collaborative",
  },
  {
    key: "21_day_reading",
    title: "21-Day Reading Challenge",
    description:
      "Read and extract key insights daily for 21 consecutive days.",
    category: "Reading",
    durationDays: 21,
    dailyTargets: [
      "Read 20+ pages or 30 minutes",
      "Share 1 takeaway in learning progress",
    ],
    weeklyTargets: ["Finish 150+ pages per week", "Weekend synthesis note"],
    defaultCriteria: "collaborative",
  },
  {
    key: "90_day_transformation",
    title: "90-Day Transformation Challenge",
    description:
      "Long-horizon accountability across fitness, discipline, goals, and continuous learning.",
    category: "Fitness",
    durationDays: 90,
    dailyTargets: [
      "Core morning & focus habits",
      "Training or movement session",
      "Daily progress check-in",
    ],
    weeklyTargets: ["Complete weekly goal", "4+ workouts", "Sunday reset check-in"],
    defaultCriteria: "competitive",
  },
  {
    key: "custom",
    title: "Custom Challenge",
    description:
      "Design bespoke daily targets, duration, and competitive or collaborative rules.",
    category: "Custom",
    durationDays: 14,
    dailyTargets: ["Complete custom daily target"],
    weeklyTargets: ["Weekly milestone check-in"],
    defaultCriteria: "competitive",
  },
];

export const DUO_CATEGORIES: DuoChallengeCategory[] = [
  "Discipline",
  "Fitness",
  "Gym",
  "Reading",
  "Learning",
  "Productivity",
  "Early wake-up",
  "No Zero Days",
  "Custom",
];

export function generateInviteCode(userId: string): string {
  const clean = userId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const suffix = clean.slice(0, 6).padEnd(6, "X");
  return `PNC-${suffix}`;
}

export function normalizeUsername(input: string, fallback = "builder"): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9._-]/g, "");
  return cleaned || fallback;
}

export async function ensureDuoPublicProfile(params: {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  pncUsername?: string | null;
  achievementLevel?: ProfileAchievementLevel;
}): Promise<DuoPublicProfile | null> {
  const { userId, displayName, avatarUrl, pncUsername, achievementLevel } = params;
  const { data: existing } = await supabase
    .from("duo_public_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  let currentLevel: ProfileAchievementLevel = achievementLevel || "BEGINNER";
  if (!achievementLevel) {
    const { data: lvlRow } = await supabase
      .from("user_achievement_levels")
      .select("current_level")
      .eq("user_id", userId)
      .maybeSingle();
    if (lvlRow && (lvlRow as Pick<UserAchievementLevel, "current_level">).current_level) {
      currentLevel = (lvlRow as Pick<UserAchievementLevel, "current_level">).current_level;
    }
  }

  const prev = existing as DuoPublicProfile | null;
  const desiredUsername = pncUsername
    ? normalizeUsername(pncUsername)
    : prev?.pnc_username ||
      `${normalizeUsername(displayName, "pnc")}_${userId.slice(0, 4)}`;

  const payload = {
    user_id: userId,
    pnc_username: desiredUsername,
    display_name: displayName || "PNC Builder",
    avatar_url: avatarUrl,
    achievement_level: currentLevel,
    invite_code: prev?.invite_code || generateInviteCode(userId),
  };

  const { data } = await supabase
    .from("duo_public_profiles")
    .upsert(payload, { onConflict: "user_id" })
    .select("*")
    .maybeSingle();

  return (data as DuoPublicProfile | null) || (payload as DuoPublicProfile);
}

export async function updatePncUsername(
  userId: string,
  newUsername: string
): Promise<{ error: string | null; profile: DuoPublicProfile | null }> {
  const normalized = normalizeUsername(newUsername, "");
  if (normalized.length < 3) {
    return {
      error: "Username must be at least 3 alphanumeric characters.",
      profile: null,
    };
  }

  const { data: allProfiles } = await supabase
    .from("duo_public_profiles")
    .select("*");
  const duplicate = ((allProfiles || []) as DuoPublicProfile[]).find(
    (p) => p.user_id !== userId && p.pnc_username.toLowerCase() === normalized
  );
  if (duplicate) {
    return {
      error: "That PNC username is already taken.",
      profile: null,
    };
  }

  await supabase
    .from("profiles")
    .update({ pnc_username: normalized })
    .eq("id", userId);

  const { data: updated, error } = await supabase
    .from("duo_public_profiles")
    .update({ pnc_username: normalized })
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();

  return {
    error: error?.message ?? null,
    profile: (updated as DuoPublicProfile | null) ?? null,
  };
}

export async function searchDuoUsersByUsername(
  query: string,
  currentUserId: string
): Promise<DuoPublicProfile[]> {
  const q = query.trim().toLowerCase().replace(/^@/, "");
  if (!q) return [];
  const { data } = await supabase.from("duo_public_profiles").select("*");
  const list = (data || []) as DuoPublicProfile[];
  return list
    .filter(
      (p) =>
        p.user_id !== currentUserId &&
        (p.pnc_username.toLowerCase().includes(q) ||
          p.display_name.toLowerCase().includes(q) ||
          p.invite_code.toLowerCase() === q)
    )
    .slice(0, 10);
}

export async function fetchFriendships(userId: string): Promise<DuoFriendship[]> {
  const { data } = await supabase.from("duo_friendships").select("*");
  return ((data || []) as DuoFriendship[])
    .filter((f) => f.requester_id === userId || f.recipient_id === userId)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export async function fetchPublicProfilesByIds(
  userIds: string[]
): Promise<Record<string, DuoPublicProfile>> {
  if (userIds.length === 0) return {};
  const set = new Set(userIds);
  const { data } = await supabase.from("duo_public_profiles").select("*");
  const map: Record<string, DuoPublicProfile> = {};
  for (const row of (data || []) as DuoPublicProfile[]) {
    if (set.has(row.user_id)) {
      map[row.user_id] = row;
    }
  }
  return map;
}

export async function fetchOrCreateDuoPrivacySettings(
  userId: string
): Promise<DuoPrivacySettings> {
  const { data } = await supabase
    .from("duo_privacy_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (data) return data as DuoPrivacySettings;

  const { data: created } = await supabase
    .from("duo_privacy_settings")
    .upsert(
      {
        user_id: userId,
        share_discipline_score: true,
        share_habits: true,
        share_workouts: true,
        share_goals: true,
        share_checkins: true,
        share_streak: true,
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();
  return created as DuoPrivacySettings;
}

export async function updateDuoPrivacySettings(
  userId: string,
  patch: Partial<
    Omit<DuoPrivacySettings, "id" | "user_id" | "updated_at">
  >
): Promise<DuoPrivacySettings | null> {
  await fetchOrCreateDuoPrivacySettings(userId);
  const { data } = await supabase
    .from("duo_privacy_settings")
    .update(patch)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();
  return (data as DuoPrivacySettings | null) ?? null;
}

export async function fetchOrCreateDuoNotificationPrefs(
  userId: string
): Promise<DuoNotificationPreferences> {
  const { data } = await supabase
    .from("duo_notification_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (data) return data as DuoNotificationPreferences;

  const { data: created } = await supabase
    .from("duo_notification_preferences")
    .upsert({ user_id: userId }, { onConflict: "user_id" })
    .select("*")
    .single();
  return created as DuoNotificationPreferences;
}

export async function updateDuoNotificationPrefs(
  userId: string,
  patch: Partial<
    Omit<DuoNotificationPreferences, "id" | "user_id" | "updated_at">
  >
): Promise<DuoNotificationPreferences | null> {
  await fetchOrCreateDuoNotificationPrefs(userId);
  const { data } = await supabase
    .from("duo_notification_preferences")
    .update(patch)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();
  return (data as DuoNotificationPreferences | null) ?? null;
}

const NOTIF_PREF_MAP: Record<
  DuoNotificationType,
  keyof Omit<DuoNotificationPreferences, "id" | "user_id" | "updated_at">
> = {
  friend_request: "friend_requests",
  challenge_invite: "challenge_invitations",
  challenge_accepted: "challenge_acceptance",
  daily_reminder: "daily_checkin_reminders",
  friend_target_completed: "friend_target_completed",
  duo_achievement: "new_achievements",
  challenge_completed: "challenge_completion",
};

export async function createDuoNotification(params: {
  userId: string;
  relatedUserId?: string | null;
  challengeId?: string | null;
  type: DuoNotificationType;
  title: string;
  body: string;
}): Promise<void> {
  const prefs = await fetchOrCreateDuoNotificationPrefs(params.userId);
  const prefKey = NOTIF_PREF_MAP[params.type];
  if (prefs && prefs[prefKey] === false) return;

  await supabase.from("duo_notifications").insert({
    user_id: params.userId,
    related_user_id: params.relatedUserId ?? null,
    challenge_id: params.challengeId ?? null,
    notif_type: params.type,
    title: params.title,
    body: params.body,
    read: false,
  });
}

export async function sendFriendRequest(params: {
  requesterId: string;
  requesterName: string;
  recipientId: string;
  inviteCodeUsed?: string | null;
}): Promise<{ error: string | null }> {
  const { requesterId, requesterName, recipientId, inviteCodeUsed } = params;
  if (requesterId === recipientId) {
    return { error: "You cannot connect with your own account." };
  }

  const existing = await fetchFriendships(requesterId);
  const activeOrPending = existing.find(
    (f) =>
      ((f.requester_id === requesterId && f.recipient_id === recipientId) ||
        (f.requester_id === recipientId && f.recipient_id === requesterId)) &&
      (f.status === "accepted" || f.status === "pending")
  );
  if (activeOrPending) {
    return {
      error:
        activeOrPending.status === "accepted"
          ? "You are already connected with this user."
          : "A pending friend request already exists between you.",
    };
  }

  const { error } = await supabase.from("duo_friendships").insert({
    requester_id: requesterId,
    recipient_id: recipientId,
    status: "pending",
    invite_code_used: inviteCodeUsed ?? null,
  });
  if (error) return { error: error.message };

  await createDuoNotification({
    userId: recipientId,
    relatedUserId: requesterId,
    type: "friend_request",
    title: "New Friend Request",
    body: `${requesterName} sent you a Duo Challenge friend request.`,
  });

  return { error: null };
}

export async function connectByInviteCode(params: {
  code: string;
  requesterId: string;
  requesterName: string;
}): Promise<{ error: string | null }> {
  const cleaned = params.code.trim().toUpperCase();
  if (!cleaned) return { error: "Enter a valid invite code." };
  const { data } = await supabase.from("duo_public_profiles").select("*");
  const target = ((data || []) as DuoPublicProfile[]).find(
    (p) => p.invite_code.toUpperCase() === cleaned
  );
  if (!target) {
    return { error: "No PNC account matches that invite code." };
  }
  return sendFriendRequest({
    requesterId: params.requesterId,
    requesterName: params.requesterName,
    recipientId: target.user_id,
    inviteCodeUsed: cleaned,
  });
}

export async function respondToFriendRequest(
  friendshipId: string,
  userId: string,
  requesterId: string,
  responderName: string,
  accept: boolean
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from("duo_friendships")
    .update({
      status: accept ? "accepted" : "rejected",
      accepted_at: accept ? new Date().toISOString() : null,
    })
    .eq("id", friendshipId);
  if (error) return { error: error.message };

  if (accept) {
    await createDuoNotification({
      userId: requesterId,
      relatedUserId: userId,
      type: "challenge_accepted",
      title: "Friend Request Accepted",
      body: `${responderName} accepted your friend connection.`,
    });
  }
  return { error: null };
}

export async function cancelOrRemoveFriendship(
  friendshipId: string,
  mode: "cancel" | "remove"
): Promise<{ error: string | null }> {
  if (mode === "cancel") {
    const { error } = await supabase
      .from("duo_friendships")
      .update({ status: "cancelled" })
      .eq("id", friendshipId);
    return { error: error?.message ?? null };
  }
  const { error } = await supabase
    .from("duo_friendships")
    .delete()
    .eq("id", friendshipId);
  return { error: error?.message ?? null };
}

export async function createDuoChallenge(params: {
  creatorId: string;
  creatorName: string;
  partnerId: string;
  templateKey: DuoChallengeTemplateKey;
  title: string;
  description: string;
  category: DuoChallengeCategory;
  startDate: string;
  durationDays: number;
  dailyTargets: string[];
  weeklyTargets: string[];
  completionCriteria: DuoCompletionCriteria;
}): Promise<{ data: DuoChallenge | null; error: string | null }> {
  const friendships = await fetchFriendships(params.creatorId);
  const connected = friendships.some(
    (f) =>
      f.status === "accepted" &&
      ((f.requester_id === params.creatorId && f.recipient_id === params.partnerId) ||
        (f.requester_id === params.partnerId && f.recipient_id === params.creatorId))
  );
  if (!connected) {
    return {
      data: null,
      error: "Connect with this friend first before inviting them to a challenge.",
    };
  }

  const endDate = format(
    addDays(parseISO(params.startDate), Math.max(1, params.durationDays) - 1),
    "yyyy-MM-dd"
  );

  const { data, error } = await supabase
    .from("duo_challenges")
    .insert({
      creator_id: params.creatorId,
      partner_id: params.partnerId,
      template_key: params.templateKey,
      title: params.title.trim(),
      description: params.description.trim(),
      category: params.category,
      start_date: params.startDate,
      end_date: endDate,
      duration_days: Math.max(1, params.durationDays),
      daily_targets: params.dailyTargets.filter((t) => t.trim().length > 0),
      weekly_targets: params.weeklyTargets.filter((t) => t.trim().length > 0),
      completion_criteria: params.completionCriteria,
      status: "pending_acceptance",
      creator_accepted: true,
      partner_accepted: false,
    })
    .select("*")
    .single();

  if (error) return { data: null, error: error.message };

  const created = data as DuoChallenge;
  await createDuoNotification({
    userId: params.partnerId,
    relatedUserId: params.creatorId,
    challengeId: created.id,
    type: "challenge_invite",
    title: "Duo Challenge Invitation",
    body: `${params.creatorName} invited you to "${created.title}" (${created.duration_days} days).`,
  });

  return { data: created, error: null };
}

export async function respondToChallengeInvite(params: {
  challenge: DuoChallenge;
  responderId: string;
  responderName: string;
  accept: boolean;
}): Promise<{ error: string | null }> {
  const { challenge, responderId, responderName, accept } = params;
  const now = new Date().toISOString();

  if (!accept) {
    const { error } = await supabase
      .from("duo_challenges")
      .update({ status: "declined", partner_accepted: false })
      .eq("id", challenge.id);
    return { error: error?.message ?? null };
  }

  const isCreator = responderId === challenge.creator_id;
  const creatorAccepted = isCreator ? true : challenge.creator_accepted;
  const partnerAccepted = !isCreator ? true : challenge.partner_accepted;
  const bothAccepted = creatorAccepted && partnerAccepted;

  const { error } = await supabase
    .from("duo_challenges")
    .update({
      creator_accepted: creatorAccepted,
      partner_accepted: partnerAccepted,
      status: bothAccepted ? "active" : "pending_acceptance",
      accepted_at: bothAccepted ? now : null,
    })
    .eq("id", challenge.id);

  if (error) return { error: error.message };

  const otherId = isCreator ? challenge.partner_id : challenge.creator_id;
  if (bothAccepted) {
    await createDuoNotification({
      userId: otherId,
      relatedUserId: responderId,
      challengeId: challenge.id,
      type: "challenge_accepted",
      title: "Duo Challenge Active!",
      body: `${responderName} accepted "${challenge.title}". The challenge is now live.`,
    });
    await evaluateDuoAchievements(challenge.creator_id);
    await evaluateDuoAchievements(challenge.partner_id);
  }
  return { error: null };
}

/**
 * Syncs privacy-safe verified daily counts from the user's PNC tables.
 * Private journal content, sticky notes, passwords, and finance tables are NEVER read or stored.
 */
export async function syncDuoDailySnapshot(
  userId: string,
  targetDateISO?: string
): Promise<DuoDailyActivitySnapshot | null> {
  const dateISO = targetDateISO || toISODate();
  const [
    habitsRes,
    hcRes,
    tasksRes,
    workoutsRes,
    journalRes,
    goalsRes,
    challengeRes,
    dsRes,
    nzdRes,
  ] = await Promise.all([
    supabase.from("habits").select("*").eq("user_id", userId).eq("is_archived", false),
    supabase.from("habit_completions").select("*").eq("user_id", userId),
    supabase.from("tasks").select("*").eq("user_id", userId),
    supabase.from("workout_sessions").select("*").eq("user_id", userId),
    supabase
      .from("journal_entries")
      .select("id, entry_date")
      .eq("user_id", userId)
      .eq("entry_date", dateISO),
    supabase.from("goals").select("*").eq("user_id", userId),
    supabase
      .from("transformation_challenges")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active")
      .maybeSingle(),
    supabase
      .from("discipline_daily_scores")
      .select("*")
      .eq("user_id", userId)
      .eq("score_date", dateISO)
      .maybeSingle(),
    supabase.from("no_zero_days").select("*").eq("user_id", userId),
  ]);

  const habits = (habitsRes.data || []) as Habit[];
  const completions = (hcRes.data || []) as HabitCompletion[];
  const scheduledToday = habits.filter((h) => isHabitScheduledOnDate(h, dateISO));
  const completedTodayIds = new Set(
    completions
      .filter((c) => c.completed_date === dateISO)
      .map((c) => c.habit_id)
  );
  const habitsCompleted = scheduledToday.filter((h) =>
    completedTodayIds.has(h.id)
  ).length;

  const tasks = (tasksRes.data || []) as Task[];
  const tasksCompletedToday = tasks.filter(
    (t) =>
      t.completed &&
      ((t.completed_at && t.completed_at.slice(0, 10) === dateISO) ||
        t.due_date === dateISO)
  ).length;

  const workoutsCompleted = ((workoutsRes.data || []) as WorkoutSession[]).filter(
    (w) => w.workout_date === dateISO
  ).length;

  const journalLogged = (journalRes.data || []).length > 0;

  const goals = (goalsRes.data || []) as Goal[];
  const weeklyGoals = goals.filter((g) => g.timeframe === "weekly");
  const monthlyGoals = goals.filter((g) => g.timeframe === "monthly");
  const weeklyGoalsCompleted = weeklyGoals.filter(
    (g) => g.status === "completed"
  ).length;
  const monthlyGoalsCompleted = monthlyGoals.filter(
    (g) => g.status === "completed"
  ).length;

  let challenge90dPct = 0;
  if (challengeRes.data) {
    const ch = challengeRes.data as TransformationChallenge;
    const elapsed = Math.min(90, Math.max(1, daysBetweenISO(ch.start_date, dateISO) + 1));
    challenge90dPct = Math.round((elapsed / 90) * 100);
  }

  let streakDays = 0;
  for (const h of habits) {
    const dates = completions
      .filter((c) => c.habit_id === h.id)
      .map((c) => c.completed_date);
    const { currentStreak } = calculateHabitStreaks(dates, dateISO);
    if (currentStreak > streakDays) streakDays = currentStreak;
  }
  const nzdCount = ((nzdRes.data || []) as NoZeroDay[]).filter(
    (n) => n.completed && n.action_date <= dateISO
  ).length;
  if (nzdCount > streakDays) {
    // Only boost streak from continuous NZD if higher than habit streak
    const nzdDates = new Set(
      ((nzdRes.data || []) as NoZeroDay[])
        .filter((n) => n.completed)
        .map((n) => n.action_date)
    );
    let run = 0;
    let cursor = dateISO;
    while (nzdDates.has(cursor)) {
      run += 1;
      cursor = format(subDays(parseISO(cursor), 1), "yyyy-MM-dd");
    }
    if (run > streakDays) streakDays = run;
  }

  const disciplineScore = dsRes.data
    ? Number((dsRes.data as { total_score: number }).total_score)
    : 0;

  const payload = {
    user_id: userId,
    snapshot_date: dateISO,
    habits_completed: habitsCompleted,
    habits_scheduled: scheduledToday.length,
    tasks_completed: tasksCompletedToday,
    workouts_completed: workoutsCompleted,
    journal_logged: journalLogged,
    weekly_goals_completed: weeklyGoalsCompleted,
    weekly_goals_total: weeklyGoals.length,
    monthly_goals_completed: monthlyGoalsCompleted,
    monthly_goals_total: monthlyGoals.length,
    challenge_90d_pct: challenge90dPct,
    discipline_score: disciplineScore,
    streak_days: streakDays,
  };

  const { data } = await supabase
    .from("duo_daily_activity_snapshots")
    .upsert(payload, { onConflict: "user_id,snapshot_date" })
    .select("*")
    .maybeSingle();

  return (data as DuoDailyActivitySnapshot | null) ?? null;
}

export async function submitDuoCheckin(params: {
  challenge: DuoChallenge;
  userId: string;
  userName: string;
  dateISO?: string;
  status: DuoCheckinStatus;
  targetsCompleted: string[];
  workoutCompleted: boolean;
  learningProgress: string;
  reflection: string;
  motivationalMessage: string;
  editReason?: string;
}): Promise<{ data: DuoDailyCheckin | null; error: string | null }> {
  const dateISO = params.dateISO || toISODate();
  if (params.challenge.status !== "active") {
    return {
      data: null,
      error: "Daily check-ins unlock once both participants accept the challenge.",
    };
  }

  const snap = await syncDuoDailySnapshot(params.userId, dateISO);

  const { data: existingList } = await supabase
    .from("duo_daily_checkins")
    .select("*")
    .eq("challenge_id", params.challenge.id)
    .eq("user_id", params.userId);
  const existing = ((existingList || []) as DuoDailyCheckin[]).find(
    (c) => c.checkin_date === dateISO
  );

  const partnerId =
    params.challenge.creator_id === params.userId
      ? params.challenge.partner_id
      : params.challenge.creator_id;

  if (existing) {
    const hoursSinceCreated =
      (Date.now() - new Date(existing.created_at).getTime()) / (1000 * 60 * 60);
    if (hoursSinceCreated > CHECKIN_EDIT_WINDOW_HOURS) {
      return {
        data: null,
        error: `Edit window (${CHECKIN_EDIT_WINDOW_HOURS}h) has expired for this check-in.`,
      };
    }

    const { data: updated, error } = await supabase
      .from("duo_daily_checkins")
      .update({
        status: params.status,
        targets_completed: params.targetsCompleted,
        workout_completed: params.workoutCompleted,
        learning_progress: params.learningProgress.trim(),
        reflection: params.reflection.trim(),
        motivational_message: params.motivationalMessage.trim(),
        habits_completed_count: snap?.habits_completed ?? existing.habits_completed_count,
        tasks_completed_count: snap?.tasks_completed ?? existing.tasks_completed_count,
        discipline_score: snap?.discipline_score ?? existing.discipline_score,
        streak_days: snap?.streak_days ?? existing.streak_days,
        edited_count: (existing.edited_count || 0) + 1,
      })
      .eq("id", existing.id)
      .select("*")
      .single();

    if (error) return { data: null, error: error.message };

    await supabase.from("duo_checkin_audit_logs").insert({
      checkin_id: existing.id,
      challenge_id: params.challenge.id,
      user_id: params.userId,
      previous_status: existing.status,
      new_status: params.status,
      previous_reflection: existing.reflection,
      new_reflection: params.reflection.trim(),
      edit_reason: params.editReason?.trim() || "Correction within 24h edit window",
    });

    await evaluateDuoAchievements(params.userId);
    return { data: updated as DuoDailyCheckin, error: null };
  }

  const { data: inserted, error } = await supabase
    .from("duo_daily_checkins")
    .insert({
      challenge_id: params.challenge.id,
      user_id: params.userId,
      checkin_date: dateISO,
      status: params.status,
      targets_completed: params.targetsCompleted,
      workout_completed: params.workoutCompleted,
      learning_progress: params.learningProgress.trim(),
      reflection: params.reflection.trim(),
      motivational_message: params.motivationalMessage.trim(),
      habits_completed_count: snap?.habits_completed ?? 0,
      tasks_completed_count: snap?.tasks_completed ?? 0,
      discipline_score: snap?.discipline_score ?? 0,
      streak_days: snap?.streak_days ?? 0,
      edited_count: 0,
    })
    .select("*")
    .single();

  if (error) return { data: null, error: error.message };

  if (params.status === "completed") {
    await supabase.from("duo_activity_feed").insert({
      challenge_id: params.challenge.id,
      actor_id: params.userId,
      partner_id: partnerId,
      event_type: "daily_completed",
      message: `${params.userName} completed today's targets in "${params.challenge.title}".`,
    });

    await createDuoNotification({
      userId: partnerId,
      relatedUserId: params.userId,
      challengeId: params.challenge.id,
      type: "friend_target_completed",
      title: "Friend Completed Today's Targets",
      body: `${params.userName} logged a full completion on ${dateISO}.`,
    });
  }

  if (params.workoutCompleted) {
    await supabase.from("duo_activity_feed").insert({
      challenge_id: params.challenge.id,
      actor_id: params.userId,
      partner_id: partnerId,
      event_type: "workout_completed",
      message: `${params.userName} finished a workout session.`,
    });
  }

  // Check if BOTH participants completed today
  const { data: partnerCheckinList } = await supabase
    .from("duo_daily_checkins")
    .select("*")
    .eq("challenge_id", params.challenge.id)
    .eq("user_id", partnerId);
  const partnerToday = ((partnerCheckinList || []) as DuoDailyCheckin[]).find(
    (c) => c.checkin_date === dateISO && c.status === "completed"
  );
  if (partnerToday && params.status === "completed") {
    await supabase.from("duo_activity_feed").insert({
      challenge_id: params.challenge.id,
      actor_id: params.userId,
      partner_id: partnerId,
      event_type: "both_completed",
      message: `Both participants completed today's challenge (${dateISO})!`,
    });
  }

  await evaluateDuoAchievements(params.userId);
  await evaluateDuoAchievements(partnerId);

  return { data: inserted as DuoDailyCheckin, error: null };
}

export interface ParticipantChallengeSummary {
  userId: string;
  totalPoints: number;
  completedDays: number;
  partialDays: number;
  missedDays: number;
  completionPct: number;
  habitsCompletedTotal: number;
  habitsScheduledTotal: number;
  tasksCompletedTotal: number;
  workoutsCompletedTotal: number;
  journalDaysTotal: number;
  weeklyGoalsCompleted: number;
  weeklyGoalsTotal: number;
  monthlyGoalsCompleted: number;
  monthlyGoalsTotal: number;
  challenge90dPct: number;
  currentStreak: number;
  latestDisciplineScore: number;
  firstDisciplineScore: number;
  visible: {
    disciplineScore: boolean;
    habits: boolean;
    workouts: boolean;
    goals: boolean;
    checkins: boolean;
    streak: boolean;
  };
}

export function buildParticipantSummary(params: {
  userId: string;
  challenge: DuoChallenge;
  snapshots: DuoDailyActivitySnapshot[];
  checkins: DuoDailyCheckin[];
  privacy: DuoPrivacySettings | null;
  isSelf: boolean;
}): ParticipantChallengeSummary {
  const { userId, challenge, snapshots, checkins, privacy, isSelf } = params;
  const visible = {
    disciplineScore: isSelf || (privacy?.share_discipline_score ?? true),
    habits: isSelf || (privacy?.share_habits ?? true),
    workouts: isSelf || (privacy?.share_workouts ?? true),
    goals: isSelf || (privacy?.share_goals ?? true),
    checkins: isSelf || (privacy?.share_checkins ?? true),
    streak: isSelf || (privacy?.share_streak ?? true),
  };

  const inRangeSnapshots = snapshots
    .filter(
      (s) =>
        s.user_id === userId &&
        s.snapshot_date >= challenge.start_date &&
        s.snapshot_date <= challenge.end_date
    )
    .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));

  const inRangeCheckins = checkins.filter(
    (c) =>
      c.user_id === userId &&
      c.challenge_id === challenge.id &&
      c.checkin_date >= challenge.start_date &&
      c.checkin_date <= challenge.end_date
  );

  let completedDays = 0;
  let partialDays = 0;
  let missedDays = 0;
  let totalPoints = 0;

  // Fair scoring rules (identical for both users, anti-spam capped per day)
  for (const ck of inRangeCheckins) {
    if (ck.status === "completed") {
      completedDays += 1;
      totalPoints += 20;
    } else if (ck.status === "partially_completed") {
      partialDays += 1;
      totalPoints += 10;
    } else if (ck.status === "missed") {
      missedDays += 1;
    }
    if (ck.workout_completed) {
      totalPoints += 5;
    }
  }

  for (const snap of inRangeSnapshots) {
    const habitRatio =
      snap.habits_scheduled > 0
        ? Math.min(1, snap.habits_completed / snap.habits_scheduled)
        : snap.habits_completed > 0
          ? 1
          : 0;
    totalPoints += Math.round(habitRatio * 10);
    totalPoints += Math.floor(Math.min(100, snap.discipline_score) / 20);
  }

  const latestSnap = inRangeSnapshots[inRangeSnapshots.length - 1];
  const firstSnap = inRangeSnapshots[0];
  const currentStreak = latestSnap?.streak_days ?? 0;
  totalPoints += Math.min(currentStreak, 15);

  const completionPct =
    challenge.duration_days > 0
      ? Math.min(
          100,
          Math.round(
            ((completedDays + partialDays * 0.5) / challenge.duration_days) * 100
          )
        )
      : 0;

  return {
    userId,
    totalPoints,
    completedDays: visible.checkins ? completedDays : 0,
    partialDays: visible.checkins ? partialDays : 0,
    missedDays: visible.checkins ? missedDays : 0,
    completionPct,
    habitsCompletedTotal: visible.habits
      ? inRangeSnapshots.reduce((s, r) => s + r.habits_completed, 0)
      : 0,
    habitsScheduledTotal: visible.habits
      ? inRangeSnapshots.reduce((s, r) => s + r.habits_scheduled, 0)
      : 0,
    tasksCompletedTotal: inRangeSnapshots.reduce((s, r) => s + r.tasks_completed, 0),
    workoutsCompletedTotal: visible.workouts
      ? Math.max(
          inRangeSnapshots.reduce((s, r) => s + r.workouts_completed, 0),
          inRangeCheckins.filter((c) => c.workout_completed).length
        )
      : 0,
    journalDaysTotal: inRangeSnapshots.filter((r) => r.journal_logged).length,
    weeklyGoalsCompleted: visible.goals ? latestSnap?.weekly_goals_completed ?? 0 : 0,
    weeklyGoalsTotal: visible.goals ? latestSnap?.weekly_goals_total ?? 0 : 0,
    monthlyGoalsCompleted: visible.goals ? latestSnap?.monthly_goals_completed ?? 0 : 0,
    monthlyGoalsTotal: visible.goals ? latestSnap?.monthly_goals_total ?? 0 : 0,
    challenge90dPct: visible.goals ? latestSnap?.challenge_90d_pct ?? 0 : 0,
    currentStreak: visible.streak ? currentStreak : 0,
    latestDisciplineScore: visible.disciplineScore
      ? latestSnap?.discipline_score ?? 0
      : 0,
    firstDisciplineScore: visible.disciplineScore
      ? firstSnap?.discipline_score ?? 0
      : 0,
    visible,
  };
}

export interface LeaderboardComparisonResult {
  first: ParticipantChallengeSummary;
  second: ParticipantChallengeSummary;
  isTie: boolean;
  myRank: 1 | 2;
  encouragementMessage: string;
}

export function buildDuoLeaderboard(
  mySummary: ParticipantChallengeSummary,
  friendSummary: ParticipantChallengeSummary
): LeaderboardComparisonResult {
  const isTie = mySummary.totalPoints === friendSummary.totalPoints;
  const myAhead = mySummary.totalPoints > friendSummary.totalPoints;
  const diff = Math.abs(mySummary.totalPoints - friendSummary.totalPoints);

  const first = myAhead || isTie ? mySummary : friendSummary;
  const second = myAhead || isTie ? friendSummary : mySummary;
  const myRank: 1 | 2 = isTie || myAhead ? 1 : 2;

  let encouragementMessage = "Great consistency!";
  if (isTie) {
    encouragementMessage = "Great consistency! You are neck-and-neck.";
  } else if (myAhead && diff <= 20) {
    encouragementMessage = "You are leading, and your friend is catching up!";
  } else if (myAhead) {
    encouragementMessage = "You are leading! Keep setting the pace.";
  } else if (diff <= 20) {
    encouragementMessage = "Your friend is leading — you are catching up fast!";
  } else {
    encouragementMessage = "Keep going! Every daily check-in closes the gap.";
  }

  return { first, second, isTie, myRank, encouragementMessage };
}

export async function toggleFeedReaction(params: {
  feedId: string;
  userId: string;
  emoji: DuoReactionEmoji;
}): Promise<void> {
  const { data: existingList } = await supabase
    .from("duo_feed_reactions")
    .select("*")
    .eq("feed_id", params.feedId)
    .eq("user_id", params.userId);
  const existing = (existingList || []).find(
    (r) => (r as { emoji: string }).emoji === params.emoji
  ) as { id: string } | undefined;

  if (existing) {
    await supabase.from("duo_feed_reactions").delete().eq("id", existing.id);
  } else {
    await supabase.from("duo_feed_reactions").insert({
      feed_id: params.feedId,
      user_id: params.userId,
      emoji: params.emoji,
    });
  }
}

export async function evaluateDuoAchievements(userId: string): Promise<string[]> {
  const [achRes, uaRes, chalRes, checkinsRes] = await Promise.all([
    supabase.from("duo_achievements").select("*").order("sort_order", { ascending: true }),
    supabase.from("duo_user_achievements").select("*").eq("user_id", userId),
    supabase.from("duo_challenges").select("*"),
    supabase.from("duo_daily_checkins").select("*"),
  ]);

  const defs = (achRes.data || []) as DuoAchievement[];
  const existing = (uaRes.data || []) as DuoUserAchievement[];
  const unlockedIds = new Set(existing.map((e) => e.achievement_id));

  const userChallenges = ((chalRes.data || []) as DuoChallenge[]).filter(
    (c) => c.creator_id === userId || c.partner_id === userId
  );
  const allCheckins = (checkinsRes.data || []) as DuoDailyCheckin[];

  const startedCount = userChallenges.filter(
    (c) => c.status === "active" || c.status === "completed"
  ).length;

  let maxStreak = 0;
  for (const ck of allCheckins) {
    if (ck.user_id === userId && ck.streak_days > maxStreak) {
      maxStreak = ck.streak_days;
    }
  }

  let bothCompletedDays = 0;
  let bothActiveDays = 0;
  let challenges30Completed = 0;
  let challenges90Completed = 0;
  let challengesWon = 0;

  const { data: allSnapsData } = await supabase
    .from("duo_daily_activity_snapshots")
    .select("*");
  const allSnaps = (allSnapsData || []) as DuoDailyActivitySnapshot[];

  for (const ch of userChallenges) {
    const partnerId = ch.creator_id === userId ? ch.partner_id : ch.creator_id;
    const chCheckins = allCheckins.filter((c) => c.challenge_id === ch.id);
    const myDoneDates = new Set(
      chCheckins
        .filter((c) => c.user_id === userId && c.status === "completed")
        .map((c) => c.checkin_date)
    );
    const friendDoneDates = new Set(
      chCheckins
        .filter((c) => c.user_id === partnerId && c.status === "completed")
        .map((c) => c.checkin_date)
    );
    for (const d of myDoneDates) {
      if (friendDoneDates.has(d)) bothCompletedDays += 1;
    }

    const myAnyDates = new Set(
      chCheckins
        .filter(
          (c) =>
            c.user_id === userId &&
            (c.status === "completed" || c.status === "partially_completed")
        )
        .map((c) => c.checkin_date)
    );
    const friendAnyDates = new Set(
      chCheckins
        .filter(
          (c) =>
            c.user_id === partnerId &&
            (c.status === "completed" || c.status === "partially_completed")
        )
        .map((c) => c.checkin_date)
    );
    for (const d of myAnyDates) {
      if (friendAnyDates.has(d)) bothActiveDays += 1;
    }

    if (ch.status === "completed") {
      if (ch.duration_days >= 30) challenges30Completed += 1;
      if (ch.duration_days >= 90) challenges90Completed += 1;
      if (ch.completion_criteria === "competitive") {
        const mySum = buildParticipantSummary({
          userId,
          challenge: ch,
          snapshots: allSnaps,
          checkins: chCheckins,
          privacy: null,
          isSelf: true,
        });
        const friendSum = buildParticipantSummary({
          userId: partnerId,
          challenge: ch,
          snapshots: allSnaps,
          checkins: chCheckins,
          privacy: null,
          isSelf: true,
        });
        if (mySum.totalPoints > friendSum.totalPoints) {
          challengesWon += 1;
        }
      }
    }
  }

  const metricValues: Record<string, number> = {
    challenges_started: startedCount,
    both_active_days: bothActiveDays,
    max_streak_days: maxStreak,
    challenges_30_completed: challenges30Completed,
    both_completed_days: bothCompletedDays,
    challenges_90_completed: challenges90Completed,
    challenges_won: challengesWon,
  };

  const newlyUnlocked: string[] = [];
  for (const def of defs) {
    if (unlockedIds.has(def.id)) continue;
    const val = metricValues[def.criteria_type] ?? 0;
    if (val >= def.criteria_value) {
      const { error } = await supabase.from("duo_user_achievements").insert({
        user_id: userId,
        achievement_id: def.id,
        challenge_id: userChallenges[0]?.id ?? null,
      });
      if (!error) {
        newlyUnlocked.push(def.title);
        await createDuoNotification({
          userId,
          type: "duo_achievement",
          title: `Duo Achievement Unlocked: ${def.title}`,
          body: def.description,
        });
      }
    }
  }

  return newlyUnlocked;
}

export async function completeDuoChallenge(
  challenge: DuoChallenge
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from("duo_challenges")
    .update({ status: "completed", completed_at: new Date().toISOString() })
    .eq("id", challenge.id);
  if (error) return { error: error.message };

  await Promise.all([
    createDuoNotification({
      userId: challenge.creator_id,
      challengeId: challenge.id,
      type: "challenge_completed",
      title: "Challenge Completed!",
      body: `"${challenge.title}" is finished. View your Completion Report.`,
    }),
    createDuoNotification({
      userId: challenge.partner_id,
      challengeId: challenge.id,
      type: "challenge_completed",
      title: "Challenge Completed!",
      body: `"${challenge.title}" is finished. View your Completion Report.`,
    }),
    evaluateDuoAchievements(challenge.creator_id),
    evaluateDuoAchievements(challenge.partner_id),
  ]);

  return { error: null };
}

export interface ChallengeCompletionReport {
  challenge: DuoChallenge;
  myName: string;
  friendName: string;
  mySummary: ParticipantChallengeSummary;
  friendSummary: ParticipantChallengeSummary;
  myHabitConsistencyPct: number;
  friendHabitConsistencyPct: number;
  myWorkoutConsistencyPct: number;
  friendWorkoutConsistencyPct: number;
  myDisciplineDelta: number;
  friendDisciplineDelta: number;
  completedMilestones: string[];
  winnerLabel: string;
  isTie: boolean;
  sharedAchievements: DuoAchievement[];
}

export function buildChallengeCompletionReport(params: {
  challenge: DuoChallenge;
  myName: string;
  friendName: string;
  mySummary: ParticipantChallengeSummary;
  friendSummary: ParticipantChallengeSummary;
  sharedAchievements: DuoAchievement[];
}): ChallengeCompletionReport {
  const { challenge, myName, friendName, mySummary, friendSummary } = params;
  const myHabitConsistencyPct =
    mySummary.habitsScheduledTotal > 0
      ? Math.round((mySummary.habitsCompletedTotal / mySummary.habitsScheduledTotal) * 100)
      : mySummary.completionPct;
  const friendHabitConsistencyPct =
    friendSummary.habitsScheduledTotal > 0
      ? Math.round(
          (friendSummary.habitsCompletedTotal / friendSummary.habitsScheduledTotal) * 100
        )
      : friendSummary.completionPct;

  const myWorkoutConsistencyPct = Math.min(
    100,
    Math.round((mySummary.workoutsCompletedTotal / Math.max(1, challenge.duration_days)) * 100)
  );
  const friendWorkoutConsistencyPct = Math.min(
    100,
    Math.round(
      (friendSummary.workoutsCompletedTotal / Math.max(1, challenge.duration_days)) * 100
    )
  );

  const myDisciplineDelta =
    mySummary.latestDisciplineScore - mySummary.firstDisciplineScore;
  const friendDisciplineDelta =
    friendSummary.latestDisciplineScore - friendSummary.firstDisciplineScore;

  const completedMilestones: string[] = [];
  const combinedBestDays = Math.max(mySummary.completedDays, friendSummary.completedDays);
  for (const m of [7, 14, 21, 30, 60, 90]) {
    if (challenge.duration_days >= m && combinedBestDays >= m) {
      completedMilestones.push(`Day ${m} Milestone Reached`);
    }
  }
  if (mySummary.completionPct === 100 && friendSummary.completionPct === 100) {
    completedMilestones.push("100% Dual Completion");
  }

  let isTie = false;
  let winnerLabel = "Collaborative Finish";
  if (challenge.completion_criteria === "competitive") {
    if (mySummary.totalPoints === friendSummary.totalPoints) {
      isTie = true;
      winnerLabel = "Tie — Equal Challenge Points";
    } else if (mySummary.totalPoints > friendSummary.totalPoints) {
      winnerLabel = `${myName} (Winner)`;
    } else {
      winnerLabel = `${friendName} (Winner)`;
    }
  }

  return {
    challenge,
    myName,
    friendName,
    mySummary,
    friendSummary,
    myHabitConsistencyPct,
    friendHabitConsistencyPct,
    myWorkoutConsistencyPct,
    friendWorkoutConsistencyPct,
    myDisciplineDelta,
    friendDisciplineDelta,
    completedMilestones,
    winnerLabel,
    isTie,
    sharedAchievements: params.sharedAchievements,
  };
}

export function formatCompletionReportMarkdown(
  report: ChallengeCompletionReport
): string {
  const { challenge, myName, friendName, mySummary, friendSummary } = report;
  const lines = [
    `# PNC Duo Challenge Completion Report`,
    `> "Compete Together. Grow Together."`,
    ``,
    `- **Challenge:** ${challenge.title} (${challenge.category})`,
    `- **Duration:** ${challenge.start_date} to ${challenge.end_date} (${challenge.duration_days} days)`,
    `- **Mode:** ${challenge.completion_criteria}`,
    `- **Result:** ${report.winnerLabel}`,
    ``,
    `## Final Standings`,
    `| Metric | ${myName} | ${friendName} |`,
    `| --- | --- | --- |`,
    `| Challenge Points | ${mySummary.totalPoints} | ${friendSummary.totalPoints} |`,
    `| Completion % | ${mySummary.completionPct}% | ${friendSummary.completionPct}% |`,
    `| Completed Days | ${mySummary.completedDays} | ${friendSummary.completedDays} |`,
    `| Habit Consistency | ${report.myHabitConsistencyPct}% | ${report.friendHabitConsistencyPct}% |`,
    `| Workout Consistency | ${report.myWorkoutConsistencyPct}% | ${report.friendWorkoutConsistencyPct}% |`,
    `| Discipline Score Delta | ${report.myDisciplineDelta >= 0 ? "+" : ""}${report.myDisciplineDelta} | ${report.friendDisciplineDelta >= 0 ? "+" : ""}${report.friendDisciplineDelta} |`,
    ``,
    `## Milestones`,
    ...(report.completedMilestones.length > 0
      ? report.completedMilestones.map((m) => `- ${m}`)
      : [`- Completed challenge period`]),
    ``,
    `## Unlocked Duo Achievements`,
    ...(report.sharedAchievements.length > 0
      ? report.sharedAchievements.map((a) => `- **${a.title}**: ${a.description}`)
      : [`- Keep building together to unlock shared Duo achievements.`]),
  ];
  return lines.join("\n");
}

export interface ComparisonRangeRow {
  label: string;
  myValue: string;
  friendValue: string;
}

export function buildActivityComparisonRows(params: {
  timeframe: "today" | "week" | "month" | "challenge";
  todayISO: string;
  challenge: DuoChallenge;
  myId: string;
  friendId: string;
  snapshots: DuoDailyActivitySnapshot[];
  myPrivacy: DuoPrivacySettings | null;
  friendPrivacy: DuoPrivacySettings | null;
}): ComparisonRangeRow[] {
  const {
    timeframe,
    todayISO,
    challenge,
    myId,
    friendId,
    snapshots,
    friendPrivacy,
  } = params;

  let startBound = challenge.start_date;
  const endBound = todayISO < challenge.end_date ? todayISO : challenge.end_date;
  if (timeframe === "today") {
    startBound = todayISO;
  } else if (timeframe === "week") {
    startBound = format(subDays(parseISO(todayISO), 6), "yyyy-MM-dd");
  } else if (timeframe === "month") {
    startBound = format(subDays(parseISO(todayISO), 29), "yyyy-MM-dd");
  }

  const filterSnaps = (uid: string) =>
    snapshots.filter(
      (s) =>
        s.user_id === uid &&
        s.snapshot_date >= startBound &&
        s.snapshot_date <= endBound
    );

  const mySnaps = filterSnaps(myId);
  const friendSnaps = filterSnaps(friendId);
  const myLatest = mySnaps[mySnaps.length - 1];
  const friendLatest = friendSnaps[friendSnaps.length - 1];

  const canSeeHabits = friendPrivacy?.share_habits ?? true;
  const canSeeWorkouts = friendPrivacy?.share_workouts ?? true;
  const canSeeGoals = friendPrivacy?.share_goals ?? true;
  const canSeeDiscipline = friendPrivacy?.share_discipline_score ?? true;

  return [
    {
      label: "Habits Completed",
      myValue: String(mySnaps.reduce((s, r) => s + r.habits_completed, 0)),
      friendValue: canSeeHabits
        ? String(friendSnaps.reduce((s, r) => s + r.habits_completed, 0))
        : "Private",
    },
    {
      label: "Tasks Completed",
      myValue: String(mySnaps.reduce((s, r) => s + r.tasks_completed, 0)),
      friendValue: String(friendSnaps.reduce((s, r) => s + r.tasks_completed, 0)),
    },
    {
      label: "Gym Sessions",
      myValue: String(mySnaps.reduce((s, r) => s + r.workouts_completed, 0)),
      friendValue: canSeeWorkouts
        ? String(friendSnaps.reduce((s, r) => s + r.workouts_completed, 0))
        : "Private",
    },
    {
      label: "Journal Active Days",
      myValue: `${mySnaps.filter((r) => r.journal_logged).length}d`,
      friendValue: `${friendSnaps.filter((r) => r.journal_logged).length}d`,
    },
    {
      label: "Weekly Goal Progress",
      myValue: `${myLatest?.weekly_goals_completed ?? 0}/${myLatest?.weekly_goals_total ?? 0}`,
      friendValue: canSeeGoals
        ? `${friendLatest?.weekly_goals_completed ?? 0}/${friendLatest?.weekly_goals_total ?? 0}`
        : "Private",
    },
    {
      label: "Discipline Score",
      myValue: `${myLatest?.discipline_score ?? 0}/100`,
      friendValue: canSeeDiscipline
        ? `${friendLatest?.discipline_score ?? 0}/100`
        : "Private",
    },
  ];
}

export async function fetchAllDuoFeed(userId: string): Promise<DuoActivityFeedItem[]> {
  const { data } = await supabase
    .from("duo_activity_feed")
    .select("*")
    .order("created_at", { ascending: false });
  return ((data || []) as DuoActivityFeedItem[]).filter(
    (f) => f.actor_id === userId || f.partner_id === userId
  );
}

export async function fetchUserDuoNotifications(
  userId: string
): Promise<DuoNotification[]> {
  const { data } = await supabase
    .from("duo_notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  return (data || []) as DuoNotification[];
}

export async function fetchAuditLogsForChallenge(
  challengeId: string
): Promise<DuoCheckinAuditLog[]> {
  const { data } = await supabase
    .from("duo_checkin_audit_logs")
    .select("*")
    .eq("challenge_id", challengeId)
    .order("edited_at", { ascending: false });
  return (data || []) as DuoCheckinAuditLog[];
}
