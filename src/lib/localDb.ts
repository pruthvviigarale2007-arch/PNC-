import type { Session, User } from "@supabase/supabase-js";
import type { Achievement } from "@/types/database";

const DB_PREFIX = "pnc_db_v1_";
const USERS_KEY = "pnc_auth_users_v1";
const SESSION_KEY = "pnc_auth_session_v1";
const AVATARS_KEY = "pnc_storage_avatars_v1";

type Row = Record<string, unknown>;

interface StoredLocalUser {
  id: string;
  email: string;
  password: string;
  full_name: string;
  created_at: string;
}

const SEED_ACHIEVEMENTS: Achievement[] = [
  {
    id: "ach-01",
    slug: "first_habit_completed",
    title: "First Habit Completed",
    description: "Complete your very first scheduled habit check-in.",
    category: "Habits",
    icon: "CheckCircle2",
    criteria_type: "habit_completions_count",
    criteria_value: 1,
    sort_order: 1,
  },
  {
    id: "ach-02",
    slug: "streak_7_days",
    title: "7-Day Streak",
    description: "Maintain a 7-day habit or discipline streak.",
    category: "Consistency",
    icon: "Flame",
    criteria_type: "max_streak_days",
    criteria_value: 7,
    sort_order: 2,
  },
  {
    id: "ach-03",
    slug: "streak_30_days",
    title: "30-Day Streak",
    description: "Maintain a 30-day habit or discipline streak.",
    category: "Consistency",
    icon: "Zap",
    criteria_type: "max_streak_days",
    criteria_value: 30,
    sort_order: 3,
  },
  {
    id: "ach-04",
    slug: "first_journal_entry",
    title: "First Journal Entry",
    description: "Write and save your first personal journal entry.",
    category: "Mindset",
    icon: "BookOpen",
    criteria_type: "journal_entries_count",
    criteria_value: 1,
    sort_order: 4,
  },
  {
    id: "ach-05",
    slug: "workouts_10",
    title: "10 Workouts Completed",
    description: "Log 10 dedicated gym or training sessions.",
    category: "Fitness",
    icon: "Dumbbell",
    criteria_type: "workouts_count",
    criteria_value: 10,
    sort_order: 5,
  },
  {
    id: "ach-06",
    slug: "first_weekly_goal",
    title: "First Weekly Goal Achieved",
    description: "Complete your first weekly objective.",
    category: "Goals",
    icon: "Target",
    criteria_type: "weekly_goals_completed",
    criteria_value: 1,
    sort_order: 6,
  },
  {
    id: "ach-07",
    slug: "first_monthly_goal",
    title: "First Monthly Goal Achieved",
    description: "Complete your first monthly objective.",
    category: "Goals",
    icon: "Flag",
    criteria_type: "monthly_goals_completed",
    criteria_value: 1,
    sort_order: 7,
  },
  {
    id: "ach-08",
    slug: "challenge_90_completed",
    title: "90-Day Challenge Completed",
    description: "Finish a full 90-Day Transformation Challenge.",
    category: "Transformation",
    icon: "Trophy",
    criteria_type: "challenges_completed",
    criteria_value: 1,
    sort_order: 8,
  },
  {
    id: "ach-09",
    slug: "no_zero_days_30",
    title: "30 No Zero Days",
    description: "Record 30 cumulative or consecutive No Zero Days.",
    category: "Consistency",
    icon: "ShieldCheck",
    criteria_type: "no_zero_days_count",
    criteria_value: 30,
    sort_order: 9,
  },
  {
    id: "ach-10",
    slug: "tasks_25_completed",
    title: "25 Tasks Shipped",
    description: "Complete 25 tasks in your personal workspace.",
    category: "Productivity",
    icon: "ListChecks",
    criteria_type: "tasks_completed",
    criteria_value: 25,
    sort_order: 10,
  },
  {
    id: "ach-11",
    slug: "discipline_disciplined",
    title: "Disciplined Tier",
    description: "Achieve a Discipline Score of 70 or higher.",
    category: "Discipline",
    icon: "Award",
    criteria_type: "max_discipline_score",
    criteria_value: 70,
    sort_order: 11,
  },
  {
    id: "ach-12",
    slug: "discipline_elite",
    title: "Elite Tier",
    description: "Achieve an Elite Discipline Score of 90 or higher.",
    category: "Discipline",
    icon: "Crown",
    criteria_type: "max_discipline_score",
    criteria_value: 90,
    sort_order: 12,
  },
];

const SEED_DUO_ACHIEVEMENTS = [
  {
    id: "duo-ach-1",
    slug: "first_challenge_together",
    title: "First Challenge Together",
    description: "Accept and start your first Duo Challenge with a friend.",
    criteria_type: "challenges_started",
    criteria_value: 1,
    sort_order: 1,
  },
  {
    id: "duo-ach-2",
    slug: "days_7_together",
    title: "7 Days Together",
    description: "Both participants log 7 cumulative active check-in days.",
    criteria_type: "both_active_days",
    criteria_value: 7,
    sort_order: 2,
  },
  {
    id: "duo-ach-3",
    slug: "streak_15_days",
    title: "15-Day Streak",
    description: "Reach a 15-day verified streak during Duo Challenges.",
    criteria_type: "max_streak_days",
    criteria_value: 15,
    sort_order: 3,
  },
  {
    id: "duo-ach-4",
    slug: "challenge_30_completed",
    title: "30-Day Challenge Completed",
    description: "Complete a 30+ day Duo Challenge cleanly.",
    criteria_type: "challenges_30_completed",
    criteria_value: 1,
    sort_order: 4,
  },
  {
    id: "duo-ach-5",
    slug: "both_completed_day",
    title: "Both Participants Completed",
    description: "Achieve a shared day where both partners hit 100% targets.",
    criteria_type: "both_completed_days",
    criteria_value: 1,
    sort_order: 5,
  },
  {
    id: "duo-ach-6",
    slug: "transformation_90_duo",
    title: "90-Day Transformation Completed",
    description: "Finish a full 90-Day Duo Transformation Challenge.",
    criteria_type: "challenges_90_completed",
    criteria_value: 1,
    sort_order: 6,
  },
  {
    id: "duo-ach-7",
    slug: "challenge_champion",
    title: "Challenge Champion",
    description: "Finish in 1st place on a completed competitive Duo Challenge.",
    criteria_type: "challenges_won",
    criteria_value: 1,
    sort_order: 7,
  },
];

function genUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function readTable(table: string): Row[] {
  if (table === "achievements") {
    return SEED_ACHIEVEMENTS as unknown as Row[];
  }
  if (table === "duo_achievements") {
    return SEED_DUO_ACHIEVEMENTS as unknown as Row[];
  }
  try {
    const raw = localStorage.getItem(`${DB_PREFIX}${table}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeTable(table: string, rows: Row[]) {
  if (table === "achievements" || table === "duo_achievements") return;
  localStorage.setItem(`${DB_PREFIX}${table}`, JSON.stringify(rows));
}

function withDefaults(table: string, input: Row): Row {
  const now = new Date().toISOString();
  const base: Row = {
    id: input.id ?? genUUID(),
    created_at: input.created_at ?? now,
    ...input,
  };

  switch (table) {
    case "profiles":
      return {
        email: null,
        full_name: "",
        avatar_url: null,
        age: null,
        main_goal: "",
        fitness_goal: "",
        wake_up_time: "06:00",
        working_hours_start: "09:00",
        working_hours_end: "17:00",
        habit_preferences: [],
        theme: "dark",
        notification_preferences: {
          habit_reminders: true,
          daily_checkin: true,
          weekly_review: true,
        },
        onboarding_completed: false,
        updated_at: now,
        ...base,
      };
    case "habits":
      return {
        description: "",
        frequency_type: "daily",
        frequency_days: [0, 1, 2, 3, 4, 5, 6],
        target_per_week: 7,
        end_date: null,
        reminder_time: null,
        is_archived: false,
        updated_at: now,
        ...base,
      };
    case "habit_completions":
      return { notes: "", ...base };
    case "journal_entries":
      return {
        title: "",
        content: "",
        mood: "Neutral",
        tags: [],
        accomplished: "",
        learned: "",
        improve: "",
        grateful_for: "",
        tomorrow_priority: "",
        updated_at: now,
        ...base,
      };
    case "sticky_notes":
      return {
        title: "",
        content: "",
        color: "charcoal",
        is_pinned: false,
        updated_at: now,
        ...base,
      };
    case "tasks":
      return {
        description: "",
        priority: "medium",
        category: "General",
        due_date: null,
        completed: false,
        completed_at: null,
        goal_id: null,
        updated_at: now,
        ...base,
      };
    case "daily_focus_items":
      return {
        task_id: null,
        completed: false,
        ...base,
      };
    case "goals":
      return {
        parent_goal_id: null,
        phase_number: null,
        description: "",
        target_value: 100,
        current_value: 0,
        unit: "%",
        status: "active",
        review_notes: "",
        completed_at: null,
        updated_at: now,
        ...base,
      };
    case "goal_milestones":
      return {
        phase_number: null,
        week_number: null,
        due_date: null,
        completed: false,
        completed_at: null,
        sort_order: 0,
        ...base,
      };
    case "workout_routines":
      return {
        description: "",
        muscle_groups: [],
        updated_at: now,
        ...base,
      };
    case "routine_exercises":
      return {
        target_sets: 3,
        target_reps: 10,
        target_weight_kg: 0,
        sort_order: 0,
        ...base,
      };
    case "workout_sessions":
      return {
        routine_id: null,
        muscle_groups: [],
        duration_minutes: null,
        notes: "",
        total_volume_kg: 0,
        updated_at: now,
        ...base,
      };
    case "workout_exercises":
      return {
        notes: "",
        sort_order: 0,
        ...base,
      };
    case "body_metrics":
      return {
        weight_kg: null,
        height_cm: null,
        chest_cm: null,
        waist_cm: null,
        arm_cm: null,
        notes: "",
        ...base,
      };
    case "transformation_challenges":
      return {
        description: "",
        categories: [],
        status: "active",
        starting_discipline_score: null,
        final_discipline_score: null,
        final_reflection: "",
        completed_at: null,
        updated_at: now,
        ...base,
      };
    case "challenge_objectives":
      return {
        target_metric: "",
        current_progress: 0,
        target_value: 100,
        completed: false,
        ...base,
      };
    case "challenge_weekly_milestones":
      return {
        target_description: "",
        review_notes: "",
        completed: false,
        completed_at: null,
        ...base,
      };
    case "no_zero_days":
      return {
        category: "Personal development",
        completed: true,
        ...base,
      };
    case "user_achievements":
      return {
        unlocked_at: now,
        metadata: {},
        ...base,
      };
    case "youtube_connections":
      return {
        channel_description: "",
        channel_thumbnail_url: "",
        subscriber_count: 0,
        video_count: 0,
        scope: "https://www.googleapis.com/auth/youtube.readonly",
        connected_at: now,
        updated_at: now,
        ...base,
      };
    case "youtube_video_categories":
      return {
        is_default: false,
        ...base,
      };
    case "youtube_playlists":
      return {
        description: "",
        category: "Programming",
        youtube_playlist_id: null,
        is_watch_later: false,
        updated_at: now,
        ...base,
      };
    case "saved_youtube_videos":
      return {
        channel_title: "",
        description: "",
        thumbnail_url: "",
        duration_seconds: null,
        category: "Programming",
        playlist_id: null,
        is_watch_later: false,
        is_completed: false,
        completed_at: null,
        watch_progress_pct: 0,
        notes: "",
        updated_at: now,
        ...base,
      };
    case "youtube_learning_history":
      return {
        saved_video_id: null,
        channel_title: "",
        category: "Programming",
        duration_minutes: 0,
        habit_synced: false,
        completed_at: now,
        ...base,
      };
    case "youtube_learning_goals":
      return {
        category: "All",
        target_videos: 5,
        status: "active",
        updated_at: now,
        ...base,
      };
    case "finance_accounts":
      return {
        account_type: "bank",
        currency: "INR",
        opening_balance: 0,
        notes: "",
        is_default: false,
        updated_at: now,
        ...base,
      };
    case "finance_categories":
      return {
        is_default: false,
        ...base,
      };
    case "finance_transactions":
      return {
        account_id: null,
        payment_method: "UPI",
        description: "",
        notes: "",
        currency: "INR",
        client_request_id: null,
        updated_at: now,
        ...base,
      };
    case "finance_budgets":
      return {
        currency: "INR",
        notes: "",
        updated_at: now,
        ...base,
      };
    case "finance_savings_goals":
      return {
        description: "",
        current_amount: 0,
        deadline: null,
        currency: "INR",
        status: "active",
        updated_at: now,
        ...base,
      };
    case "finance_savings_transactions":
      return {
        notes: "",
        linked_transaction_id: null,
        ...base,
      };
    case "finance_subscriptions":
      return {
        billing_frequency: "monthly",
        category: "Subscriptions",
        payment_method: "UPI",
        status: "active",
        currency: "INR",
        notes: "",
        updated_at: now,
        ...base,
      };
    case "user_achievement_levels":
      return {
        current_level: "BEGINNER",
        highest_level: "BEGINNER",
        celebrated_level: "BEGINNER",
        current_score: 0,
        previous_level: null,
        achieved_at: now,
        updated_at: now,
        ...base,
      };
    case "user_level_history":
      return {
        achieved_at: now,
        ...base,
      };
    case "duo_public_profiles":
      return {
        display_name: "",
        avatar_url: null,
        achievement_level: "BEGINNER",
        updated_at: now,
        ...base,
      };
    case "duo_friendships":
      return {
        status: "pending",
        invite_code_used: null,
        accepted_at: null,
        updated_at: now,
        ...base,
      };
    case "duo_privacy_settings":
      return {
        share_discipline_score: true,
        share_habits: true,
        share_workouts: true,
        share_goals: true,
        share_checkins: true,
        share_streak: true,
        updated_at: now,
        ...base,
      };
    case "duo_notification_preferences":
      return {
        friend_requests: true,
        challenge_invitations: true,
        challenge_acceptance: true,
        daily_checkin_reminders: true,
        friend_target_completed: true,
        new_achievements: true,
        challenge_completion: true,
        updated_at: now,
        ...base,
      };
    case "duo_challenges":
      return {
        description: "",
        daily_targets: [],
        weekly_targets: [],
        completion_criteria: "competitive",
        status: "pending_acceptance",
        creator_accepted: true,
        partner_accepted: false,
        accepted_at: null,
        completed_at: null,
        updated_at: now,
        ...base,
      };
    case "duo_daily_checkins":
      return {
        targets_completed: [],
        workout_completed: false,
        learning_progress: "",
        reflection: "",
        motivational_message: "",
        habits_completed_count: 0,
        tasks_completed_count: 0,
        discipline_score: 0,
        streak_days: 0,
        edited_count: 0,
        updated_at: now,
        ...base,
      };
    case "duo_checkin_audit_logs":
      return {
        previous_status: null,
        previous_reflection: null,
        new_reflection: null,
        edit_reason: "Correction within edit window",
        edited_at: now,
        ...base,
      };
    case "duo_daily_activity_snapshots":
      return {
        habits_completed: 0,
        habits_scheduled: 0,
        tasks_completed: 0,
        workouts_completed: 0,
        journal_logged: false,
        weekly_goals_completed: 0,
        weekly_goals_total: 0,
        monthly_goals_completed: 0,
        monthly_goals_total: 0,
        challenge_90d_pct: 0,
        discipline_score: 0,
        streak_days: 0,
        updated_at: now,
        ...base,
      };
    case "duo_notifications":
      return {
        related_user_id: null,
        challenge_id: null,
        read: false,
        ...base,
      };
    case "duo_user_achievements":
      return {
        challenge_id: null,
        unlocked_at: now,
        ...base,
      };
    default:
      return base;
  }
}

function cascadeDelete(table: string, deletedRows: Row[]) {
  const ids = new Set(deletedRows.map((r) => String(r.id)));
  if (ids.size === 0) return;

  const cascades: Record<string, { childTable: string; fk: string }[]> = {
    habits: [{ childTable: "habit_completions", fk: "habit_id" }],
    goals: [{ childTable: "goal_milestones", fk: "goal_id" }],
    workout_sessions: [{ childTable: "workout_exercises", fk: "session_id" }],
    workout_routines: [{ childTable: "routine_exercises", fk: "routine_id" }],
    transformation_challenges: [
      { childTable: "challenge_objectives", fk: "challenge_id" },
      { childTable: "challenge_daily_checkins", fk: "challenge_id" },
      { childTable: "challenge_weekly_milestones", fk: "challenge_id" },
    ],
    finance_savings_goals: [
      { childTable: "finance_savings_transactions", fk: "goal_id" },
    ],
  };

  const targets = cascades[table];
  if (!targets) return;

  for (const { childTable, fk } of targets) {
    const childRows = readTable(childTable);
    const remaining = childRows.filter((r) => !ids.has(String(r[fk])));
    if (remaining.length !== childRows.length) {
      writeTable(childTable, remaining);
    }
  }
}

interface QueryResult<T = unknown> {
  data: T;
  error: { message: string } | null;
  count?: number | null;
}

class LocalQueryBuilder implements PromiseLike<QueryResult> {
  private table: string;
  private op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private payload: Row | Row[] | null = null;
  private conflictCols: string[] = [];
  private filters: { col: string; val: unknown }[] = [];
  private orders: { col: string; ascending: boolean }[] = [];
  private limitVal: number | null = null;
  private selectOpts: { count?: "exact"; head?: boolean } = {};
  private returnRows = false;
  private singleMode: "none" | "single" | "maybeSingle" = "none";

  constructor(table: string) {
    this.table = table;
  }

  select(_columns = "*", opts: { count?: "exact"; head?: boolean } = {}) {
    if (this.op === "select") {
      this.selectOpts = opts;
    }
    this.returnRows = true;
    return this;
  }

  insert(values: Row | Row[]) {
    this.op = "insert";
    this.payload = values;
    return this;
  }

  update(values: Row) {
    this.op = "update";
    this.payload = values;
    return this;
  }

  upsert(values: Row | Row[], opts?: { onConflict?: string }) {
    this.op = "upsert";
    this.payload = values;
    this.conflictCols = opts?.onConflict
      ? opts.onConflict.split(",").map((s) => s.trim())
      : ["id"];
    return this;
  }

  delete() {
    this.op = "delete";
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push({ col, val });
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, ascending: opts?.ascending !== false });
    return this;
  }

  limit(n: number) {
    this.limitVal = n;
    return this;
  }

  single() {
    this.singleMode = "single";
    return this;
  }

  maybeSingle() {
    this.singleMode = "maybeSingle";
    return this;
  }

  private matchesFilters(row: Row): boolean {
    return this.filters.every((f) => row[f.col] === f.val);
  }

  private applyOrders(rows: Row[]): Row[] {
    if (this.orders.length === 0) return rows;
    return [...rows].sort((a, b) => {
      for (const { col, ascending } of this.orders) {
        const av = a[col];
        const bv = b[col];
        if (av === bv) continue;
        if (av === null || av === undefined) return ascending ? 1 : -1;
        if (bv === null || bv === undefined) return ascending ? -1 : 1;
        if (typeof av === "boolean" && typeof bv === "boolean") {
          const cmp = Number(av) - Number(bv);
          return ascending ? cmp : -cmp;
        }
        if (typeof av === "number" && typeof bv === "number") {
          return ascending ? av - bv : bv - av;
        }
        const cmp = String(av).localeCompare(String(bv));
        if (cmp !== 0) return ascending ? cmp : -cmp;
      }
      return 0;
    });
  }

  private execute(): QueryResult {
    const now = new Date().toISOString();

    if (this.op === "select") {
      let rows = readTable(this.table).filter((r) => this.matchesFilters(r));
      const totalCount = rows.length;
      rows = this.applyOrders(rows);
      if (this.limitVal !== null) {
        rows = rows.slice(0, this.limitVal);
      }

      if (this.selectOpts.head) {
        return { data: null, error: null, count: totalCount };
      }
      if (this.singleMode === "single") {
        if (rows.length === 0) {
          return { data: null, error: { message: "Row not found" }, count: totalCount };
        }
        return { data: rows[0], error: null, count: totalCount };
      }
      if (this.singleMode === "maybeSingle") {
        return { data: rows[0] ?? null, error: null, count: totalCount };
      }
      return { data: rows, error: null, count: totalCount };
    }

    if (this.op === "insert") {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload || {}];
      const existing = readTable(this.table);
      const inserted = items.map((item) => withDefaults(this.table, item));
      writeTable(this.table, [...existing, ...inserted]);

      if (!this.returnRows) {
        return { data: null, error: null };
      }
      if (this.singleMode === "single" || this.singleMode === "maybeSingle") {
        return { data: inserted[0] ?? null, error: null };
      }
      return { data: inserted, error: null };
    }

    if (this.op === "update") {
      const patch = (this.payload as Row) || {};
      const existing = readTable(this.table);
      const updatedRows: Row[] = [];
      const next = existing.map((row) => {
        if (!this.matchesFilters(row)) return row;
        const merged = {
          ...row,
          ...patch,
          updated_at: "updated_at" in row ? now : row.updated_at,
        };
        updatedRows.push(merged);
        return merged;
      });
      writeTable(this.table, next);

      if (!this.returnRows) {
        return { data: null, error: null };
      }
      if (this.singleMode === "single") {
        if (updatedRows.length === 0) {
          return { data: null, error: { message: "Row not found" } };
        }
        return { data: updatedRows[0], error: null };
      }
      if (this.singleMode === "maybeSingle") {
        return { data: updatedRows[0] ?? null, error: null };
      }
      return { data: updatedRows, error: null };
    }

    if (this.op === "upsert") {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload || {}];
      const existing = [...readTable(this.table)];
      const resultRows: Row[] = [];

      for (const item of items) {
        const idx = existing.findIndex((row) =>
          this.conflictCols.every((col) => row[col] === item[col])
        );
        if (idx >= 0) {
          const merged = {
            ...existing[idx],
            ...item,
            updated_at: "updated_at" in existing[idx] ? now : existing[idx].updated_at,
          };
          existing[idx] = merged;
          resultRows.push(merged);
        } else {
          const created = withDefaults(this.table, item);
          existing.push(created);
          resultRows.push(created);
        }
      }
      writeTable(this.table, existing);

      if (!this.returnRows) {
        return { data: null, error: null };
      }
      if (this.singleMode === "single" || this.singleMode === "maybeSingle") {
        return { data: resultRows[0] ?? null, error: null };
      }
      return { data: resultRows, error: null };
    }

    if (this.op === "delete") {
      const existing = readTable(this.table);
      const deleted: Row[] = [];
      const kept: Row[] = [];
      for (const row of existing) {
        if (this.matchesFilters(row)) deleted.push(row);
        else kept.push(row);
      }
      writeTable(this.table, kept);
      cascadeDelete(this.table, deleted);
      return { data: this.returnRows ? deleted : null, error: null };
    }

    return { data: null, error: null };
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    try {
      const result = this.execute();
      return Promise.resolve(result).then(onfulfilled, onrejected);
    } catch (err) {
      return Promise.reject(err).then(onfulfilled, onrejected);
    }
  }
}

// ============================================================================
// LOCAL AUTH & STORAGE IMPLEMENTATION
// ============================================================================
type AuthListener = (event: string, session: Session | null) => void;
const authListeners = new Set<AuthListener>();

function getStoredUsers(): StoredLocalUser[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    return raw ? (JSON.parse(raw) as StoredLocalUser[]) : [];
  } catch {
    return [];
  }
}

function saveStoredUsers(users: StoredLocalUser[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function toSession(u: StoredLocalUser): Session {
  const user: User = {
    id: u.id,
    app_metadata: { provider: "local" },
    user_metadata: { full_name: u.full_name },
    aud: "authenticated",
    created_at: u.created_at,
    email: u.email,
  };
  return {
    access_token: `local-token-${u.id}`,
    refresh_token: `local-refresh-${u.id}`,
    expires_in: 86400 * 30,
    token_type: "bearer",
    user,
  };
}

function getStoredSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function setStoredSession(session: Session | null, event: string) {
  if (session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } else {
    localStorage.removeItem(SESSION_KEY);
  }
  for (const listener of authListeners) {
    listener(event, session);
  }
}

function getAvatarsMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(AVATARS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function fileToDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

export function ensureDefaultLocalSession(): Session {
  const existing = getStoredSession();
  if (existing) return existing;

  const users = getStoredUsers();
  if (users.length > 0) {
    const session = toSession(users[0]);
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  const defaultUser: StoredLocalUser = {
    id: genUUID(),
    email: "builder@pnc.local",
    password: "pnc-local-user",
    full_name: "Personal Builder",
    created_at: new Date().toISOString(),
  };
  saveStoredUsers([defaultUser]);

  const profiles = readTable("profiles");
  writeTable("profiles", [
    ...profiles,
    withDefaults("profiles", {
      id: defaultUser.id,
      email: defaultUser.email,
      full_name: defaultUser.full_name,
      onboarding_completed: true,
    }),
  ]);

  const session = toSession(defaultUser);
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function listLocalAccounts(): { id: string; email: string; full_name: string }[] {
  return getStoredUsers().map((u) => ({
    id: u.id,
    email: u.email,
    full_name: u.full_name,
  }));
}

export function signInLocalAccountById(id: string): boolean {
  const found = getStoredUsers().find((u) => u.id === id);
  if (!found) return false;
  const session = toSession(found);
  setStoredSession(session, "SIGNED_IN");
  return true;
}

export const localDb = {
  from(table: string) {
    return new LocalQueryBuilder(table);
  },
  auth: {
    async getSession() {
      return { data: { session: getStoredSession() }, error: null };
    },
    onAuthStateChange(cb: AuthListener) {
      authListeners.add(cb);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              authListeners.delete(cb);
            },
          },
        },
      };
    },
    async signInWithPassword({
      email,
      password,
    }: {
      email: string;
      password: string;
    }) {
      const normalized = email.trim().toLowerCase();
      const users = getStoredUsers();
      const found = users.find(
        (u) => u.email === normalized || u.full_name.trim().toLowerCase() === normalized
      );
      if (!found || found.password !== password) {
        return {
          data: { user: null, session: null },
          error: { message: "Invalid email/username or password." },
        };
      }
      const session = toSession(found);
      setStoredSession(session, "SIGNED_IN");
      return { data: { user: session.user, session }, error: null };
    },
    async signUp({
      email,
      password,
      options,
    }: {
      email: string;
      password: string;
      options?: { data?: { full_name?: string } };
    }) {
      const normalized = email.trim().toLowerCase();
      const users = getStoredUsers();
      if (users.some((u) => u.email === normalized)) {
        return {
          data: { user: null, session: null },
          error: { message: "An account with this email already exists." },
        };
      }
      const newUser: StoredLocalUser = {
        id: genUUID(),
        email: normalized,
        password,
        full_name: options?.data?.full_name || normalized.split("@")[0] || "Builder",
        created_at: new Date().toISOString(),
      };
      saveStoredUsers([...users, newUser]);

      // Ensure profile row exists
      const profiles = readTable("profiles");
      writeTable("profiles", [
        ...profiles,
        withDefaults("profiles", {
          id: newUser.id,
          email: newUser.email,
          full_name: newUser.full_name,
        }),
      ]);

      const session = toSession(newUser);
      setStoredSession(session, "SIGNED_IN");
      return { data: { user: session.user, session }, error: null };
    },
    async signOut() {
      setStoredSession(null, "SIGNED_OUT");
      return { error: null };
    },
    async resetPasswordForEmail(email: string) {
      const normalized = email.trim().toLowerCase();
      const users = getStoredUsers();
      const found = users.find((u) => u.email === normalized);
      if (!found) {
        return {
          data: null,
          error: { message: "No local account found with that email." },
        };
      }
      return { data: {}, error: null };
    },
    async updateUser({ password }: { password?: string }) {
      const session = getStoredSession();
      if (!session?.user) {
        return { data: { user: null }, error: { message: "Not authenticated" } };
      }
      if (password) {
        const users = getStoredUsers();
        const next = users.map((u) =>
          u.id === session.user.id ? { ...u, password } : u
        );
        saveStoredUsers(next);
      }
      return { data: { user: session.user }, error: null };
    },
  },
  storage: {
    from(_bucket: string) {
      return {
        async upload(filePath: string, file: File) {
          try {
            const dataUrl = await fileToDataURL(file);
            const map = getAvatarsMap();
            map[filePath] = dataUrl;
            localStorage.setItem(AVATARS_KEY, JSON.stringify(map));
            return { data: { path: filePath }, error: null };
          } catch (err) {
            return {
              data: null,
              error: {
                message: err instanceof Error ? err.message : "Upload failed",
              },
            };
          }
        },
        getPublicUrl(filePath: string) {
          const map = getAvatarsMap();
          return { data: { publicUrl: map[filePath] || "" } };
        },
      };
    },
  },
};
