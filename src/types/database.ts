export type ThemeMode = "dark" | "light";

export type HabitCategory =
  | "Fitness"
  | "Health"
  | "Learning"
  | "Productivity"
  | "Personal development"
  | "Lifestyle";

export type HabitFrequencyType = "daily" | "weekly" | "custom";

export type JournalEntryType =
  | "daily_reflection"
  | "weekly_reflection"
  | "free_write";

export type JournalMood =
  | "Happy"
  | "Motivated"
  | "Productive"
  | "Neutral"
  | "Sad"
  | "Stressed";

export type StickyNoteColor =
  | "charcoal"
  | "violet"
  | "amber"
  | "emerald"
  | "sky"
  | "rose";

export type TaskPriority = "low" | "medium" | "high";

export type GoalTimeframe = "weekly" | "monthly" | "90_day";
export type GoalStatus = "active" | "completed" | "archived";

export type MuscleGroup =
  | "Chest"
  | "Back"
  | "Shoulders"
  | "Biceps"
  | "Triceps"
  | "Legs"
  | "Abs"
  | "Cardio";

export type DisciplineLevel =
  | "Beginner"
  | "Improving"
  | "Consistent"
  | "Disciplined"
  | "Elite";

export type ChallengeStatus = "active" | "completed" | "abandoned";

export interface NotificationPreferences {
  habit_reminders: boolean;
  daily_checkin: boolean;
  weekly_review: boolean;
}

export interface Profile {
  id: string;
  email: string | null;
  full_name: string;
  avatar_url: string | null;
  age: number | null;
  main_goal: string;
  fitness_goal: string;
  wake_up_time: string;
  working_hours_start: string;
  working_hours_end: string;
  habit_preferences: string[];
  theme: ThemeMode;
  notification_preferences: NotificationPreferences;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface Habit {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: HabitCategory;
  frequency_type: HabitFrequencyType;
  frequency_days: number[];
  target_per_week: number;
  start_date: string;
  end_date: string | null;
  reminder_time: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface HabitCompletion {
  id: string;
  user_id: string;
  habit_id: string;
  completed_date: string;
  notes: string;
  created_at: string;
}

export interface JournalEntry {
  id: string;
  user_id: string;
  entry_date: string;
  entry_type: JournalEntryType;
  title: string;
  content: string;
  mood: JournalMood;
  tags: string[];
  accomplished: string;
  learned: string;
  improve: string;
  grateful_for: string;
  tomorrow_priority: string;
  created_at: string;
  updated_at: string;
}

export interface StickyNote {
  id: string;
  user_id: string;
  title: string;
  content: string;
  color: StickyNoteColor;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  category: string;
  due_date: string | null;
  completed: boolean;
  completed_at: string | null;
  goal_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DailyFocusItem {
  id: string;
  user_id: string;
  focus_date: string;
  slot: 1 | 2 | 3;
  title: string;
  task_id: string | null;
  completed: boolean;
  created_at: string;
}

export interface Goal {
  id: string;
  user_id: string;
  timeframe: GoalTimeframe;
  parent_goal_id: string | null;
  phase_number: number | null;
  title: string;
  description: string;
  target_value: number;
  current_value: number;
  unit: string;
  start_date: string;
  deadline: string;
  status: GoalStatus;
  review_notes: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface GoalMilestone {
  id: string;
  user_id: string;
  goal_id: string;
  title: string;
  phase_number: number | null;
  week_number: number | null;
  due_date: string | null;
  completed: boolean;
  completed_at: string | null;
  sort_order: number;
  created_at: string;
}

export interface WorkoutRoutine {
  id: string;
  user_id: string;
  name: string;
  description: string;
  muscle_groups: MuscleGroup[];
  created_at: string;
  updated_at: string;
}

export interface RoutineExercise {
  id: string;
  user_id: string;
  routine_id: string;
  exercise_name: string;
  muscle_group: MuscleGroup;
  target_sets: number;
  target_reps: number;
  target_weight_kg: number;
  sort_order: number;
  created_at: string;
}

export interface WorkoutSession {
  id: string;
  user_id: string;
  routine_id: string | null;
  title: string;
  workout_date: string;
  muscle_groups: MuscleGroup[];
  duration_minutes: number | null;
  notes: string;
  total_volume_kg: number;
  created_at: string;
  updated_at: string;
}

export interface WorkoutExercise {
  id: string;
  user_id: string;
  session_id: string;
  exercise_name: string;
  muscle_group: MuscleGroup;
  sets: number;
  reps: number;
  weight_kg: number;
  notes: string;
  sort_order: number;
  created_at: string;
}

export interface BodyMetric {
  id: string;
  user_id: string;
  recorded_date: string;
  weight_kg: number | null;
  height_cm: number | null;
  chest_cm: number | null;
  waist_cm: number | null;
  arm_cm: number | null;
  notes: string;
  created_at: string;
}

export interface DisciplineComponentBreakdown {
  planned: number;
  completed: number;
  rate: number;
  weightedPoints: number;
  maxWeight: number;
  explanation: string;
  active: boolean;
}

export interface DisciplineBreakdown {
  habits: DisciplineComponentBreakdown;
  tasks: DisciplineComponentBreakdown;
  gym: DisciplineComponentBreakdown;
  goals: DisciplineComponentBreakdown;
  journal: DisciplineComponentBreakdown;
  activeWeightTotal: number;
  rawWeightedSum: number;
  normalizedNote: string;
}

export interface DisciplineDailyScore {
  id: string;
  user_id: string;
  score_date: string;
  total_score: number;
  level: DisciplineLevel;
  habit_score: number;
  task_score: number;
  gym_score: number;
  goal_score: number;
  journal_score: number;
  breakdown: DisciplineBreakdown;
  calculated_at: string;
}

export interface DisciplineScoreHistory {
  id: string;
  user_id: string;
  score_date: string;
  score: number;
  level: DisciplineLevel;
  trigger_source: string;
  breakdown: DisciplineBreakdown;
  created_at: string;
}

export interface TransformationChallenge {
  id: string;
  user_id: string;
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  categories: string[];
  status: ChallengeStatus;
  starting_discipline_score: number | null;
  final_discipline_score: number | null;
  final_reflection: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChallengeObjective {
  id: string;
  user_id: string;
  challenge_id: string;
  phase: 1 | 2 | 3;
  title: string;
  target_metric: string;
  current_progress: number;
  target_value: number;
  completed: boolean;
  created_at: string;
}

export interface ChallengeDailyCheckin {
  id: string;
  user_id: string;
  challenge_id: string;
  checkin_date: string;
  day_number: number;
  completed_habits: boolean;
  finished_mit: boolean;
  exercised_or_recovered: boolean;
  learned_something: boolean;
  day_rating: number;
  mood: string;
  notes: string;
  created_at: string;
}

export interface ChallengeWeeklyMilestone {
  id: string;
  user_id: string;
  challenge_id: string;
  week_number: number;
  title: string;
  target_description: string;
  review_notes: string;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
}

export interface NoZeroDay {
  id: string;
  user_id: string;
  action_date: string;
  meaningful_action: string;
  category: string;
  completed: boolean;
  created_at: string;
}

export interface Achievement {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  icon: string;
  criteria_type: string;
  criteria_value: number;
  sort_order: number;
}

export interface UserAchievement {
  id: string;
  user_id: string;
  achievement_id: string;
  unlocked_at: string;
  metadata: Record<string, unknown>;
}

export interface YouTubeConnection {
  id: string;
  user_id: string;
  channel_id: string;
  channel_title: string;
  channel_description: string;
  channel_thumbnail_url: string;
  subscriber_count: number;
  video_count: number;
  scope: string;
  connected_at: string;
  updated_at: string;
}

export interface YouTubeVideoCategory {
  id: string;
  user_id: string;
  name: string;
  slug: string;
  is_default: boolean;
  created_at: string;
}

export interface YouTubePlaylist {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: string;
  youtube_playlist_id: string | null;
  is_watch_later: boolean;
  created_at: string;
  updated_at: string;
}

export interface SavedYouTubeVideo {
  id: string;
  user_id: string;
  video_id: string;
  title: string;
  channel_title: string;
  description: string;
  thumbnail_url: string;
  duration_seconds: number | null;
  category: string;
  playlist_id: string | null;
  is_watch_later: boolean;
  is_completed: boolean;
  completed_at: string | null;
  watch_progress_pct: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface YouTubeLearningHistory {
  id: string;
  user_id: string;
  video_id: string;
  saved_video_id: string | null;
  title: string;
  channel_title: string;
  category: string;
  duration_minutes: number;
  completed_date: string;
  habit_synced: boolean;
  completed_at: string;
}

export interface YouTubeLearningGoal {
  id: string;
  user_id: string;
  title: string;
  category: string;
  week_start: string;
  week_end: string;
  target_videos: number;
  status: "active" | "completed";
  created_at: string;
  updated_at: string;
}

export type FinanceAccountType = "bank" | "cash" | "upi" | "credit_card" | "other";
export type FinanceTransactionType = "income" | "expense";
export type FinancePaymentMethod =
  | "Cash"
  | "UPI"
  | "Debit card"
  | "Credit card"
  | "Bank transfer"
  | "Other";
export type FinanceBillingFrequency = "weekly" | "monthly" | "yearly";

export interface FinanceAccount {
  id: string;
  user_id: string;
  name: string;
  account_type: FinanceAccountType;
  currency: string;
  opening_balance: number;
  notes: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface FinanceCategory {
  id: string;
  user_id: string;
  name: string;
  type: FinanceTransactionType;
  is_default: boolean;
  created_at: string;
}

export interface FinanceTransaction {
  id: string;
  user_id: string;
  account_id: string | null;
  transaction_type: FinanceTransactionType;
  title: string;
  amount: number;
  category: string;
  transaction_date: string;
  payment_method: FinancePaymentMethod;
  description: string;
  notes: string;
  currency: string;
  client_request_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceBudget {
  id: string;
  user_id: string;
  month: string;
  category: string;
  limit_amount: number;
  currency: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface FinanceSavingsGoal {
  id: string;
  user_id: string;
  title: string;
  description: string;
  target_amount: number;
  current_amount: number;
  deadline: string | null;
  currency: string;
  status: "active" | "completed";
  created_at: string;
  updated_at: string;
}

export interface FinanceSavingsTransaction {
  id: string;
  user_id: string;
  goal_id: string;
  entry_type: "deposit" | "withdrawal";
  amount: number;
  transaction_date: string;
  notes: string;
  linked_transaction_id: string | null;
  created_at: string;
}

export interface FinanceSubscription {
  id: string;
  user_id: string;
  name: string;
  amount: number;
  billing_frequency: FinanceBillingFrequency;
  renewal_date: string;
  category: string;
  payment_method: FinancePaymentMethod;
  status: "active" | "cancelled";
  currency: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export type ProfileAchievementLevel =
  | "BEGINNER"
  | "WARRIOR"
  | "ELITE"
  | "LEGEND";

export interface UserAchievementLevel {
  id: string;
  user_id: string;
  current_level: ProfileAchievementLevel;
  highest_level: ProfileAchievementLevel;
  celebrated_level: ProfileAchievementLevel;
  current_score: number;
  previous_level: ProfileAchievementLevel | null;
  achieved_at: string;
  updated_at: string;
}

export interface UserLevelHistory {
  id: string;
  user_id: string;
  previous_level: ProfileAchievementLevel;
  new_level: ProfileAchievementLevel;
  score_at_change: number;
  achieved_at: string;
}
