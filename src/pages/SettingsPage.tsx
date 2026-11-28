import { useState } from "react";
import { Download, Loader2, Moon, Sun, Upload } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { supabase } from "@/lib/supabase";
import { toISODate } from "@/lib/date";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

export function SettingsPage() {
  const { user, profile, updateProfile, uploadAvatar, updatePassword } = useAuth();
  const { theme, setTheme } = useTheme();

  const [fullName, setFullName] = useState(profile?.full_name || "");
  const [age, setAge] = useState(profile?.age ? String(profile.age) : "");
  const [mainGoal, setMainGoal] = useState(profile?.main_goal || "");
  const [fitnessGoal, setFitnessGoal] = useState(profile?.fitness_goal || "");
  const [wakeUpTime, setWakeUpTime] = useState(profile?.wake_up_time || "06:00");
  const [workStart, setWorkStart] = useState(profile?.working_hours_start || "09:00");
  const [workEnd, setWorkEnd] = useState(profile?.working_hours_end || "17:00");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [notifPrefs, setNotifPrefs] = useState(
    profile?.notification_preferences || {
      habit_reminders: true,
      daily_checkin: true,
      weekly_review: true,
    }
  );

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    const { error } = await updateProfile({
      full_name: fullName.trim(),
      age: age ? Number(age) : null,
      main_goal: mainGoal.trim(),
      fitness_goal: fitnessGoal.trim(),
      wake_up_time: wakeUpTime,
      working_hours_start: workStart,
      working_hours_end: workEnd,
      notification_preferences: notifPrefs,
    });
    setSavingProfile(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success("Profile & preferences saved.");
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    const { url, error } = await uploadAvatar(file);
    if (error) {
      setUploadingAvatar(false);
      toast.error(error);
      return;
    }
    if (url) {
      await updateProfile({ avatar_url: url });
      toast.success("Profile picture updated.");
    }
    setUploadingAvatar(false);
  };

  const handleThemeChange = async (isDark: boolean) => {
    const next = isDark ? "dark" : "light";
    setTheme(next);
    await updateProfile({ theme: next });
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    setSavingPw(true);
    const { error } = await updatePassword(newPassword);
    setSavingPw(false);
    if (error) {
      toast.error(error);
      return;
    }
    setNewPassword("");
    setConfirmPassword("");
    toast.success("Password updated.");
  };

  const handleExportAllData = async () => {
    if (!user) return;
    setExporting(true);
    const tables = [
      "profiles",
      "habits",
      "habit_completions",
      "journal_entries",
      "sticky_notes",
      "tasks",
      "daily_focus_items",
      "goals",
      "goal_milestones",
      "workout_routines",
      "routine_exercises",
      "workout_sessions",
      "workout_exercises",
      "body_metrics",
      "discipline_daily_scores",
      "transformation_challenges",
      "challenge_objectives",
      "challenge_daily_checkins",
      "challenge_weekly_milestones",
      "no_zero_days",
      "user_achievements",
      "youtube_connections",
      "youtube_video_categories",
      "youtube_playlists",
      "saved_youtube_videos",
      "youtube_learning_history",
      "youtube_learning_goals",
      "finance_accounts",
      "finance_categories",
      "finance_transactions",
      "finance_budgets",
      "finance_savings_goals",
      "finance_savings_transactions",
      "finance_subscriptions",
      "user_achievement_levels",
      "user_level_history",
      "duo_public_profiles",
      "duo_privacy_settings",
      "duo_notification_preferences",
      "duo_daily_checkins",
      "duo_daily_activity_snapshots",
      "duo_notifications",
      "duo_user_achievements",
    ];

    const exportObj: Record<string, unknown> = {
      exportedAt: new Date().toISOString(),
      userId: user.id,
      email: user.email,
    };

    for (const tbl of tables) {
      const col = tbl === "profiles" ? "id" : "user_id";
      const { data } = await supabase.from(tbl).select("*").eq(col, user.id);
      exportObj[tbl] = data || [];
    }

    const blob = new Blob([JSON.stringify(exportObj, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pnc-full-backup-${toISODate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExporting(false);
    toast.success("Full personal data archive exported.");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your profile, theme, notifications, password, and data exports."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile & Routine */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Profile & Routine Preferences</CardTitle>
            <CardDescription>Personal details and daily schedule anchors</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary text-sm font-semibold">
                  {profile?.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt="Profile"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    (fullName[0] || "P").toUpperCase()
                  )}
                </div>
                <div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-secondary/50 px-3 py-1.5 text-xs font-medium hover:bg-secondary">
                    {uploadingAvatar ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Change profile picture
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarUpload}
                    />
                  </label>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Full Name</Label>
                  <Input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Age</Label>
                  <Input
                    type="number"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Main Personal Development Goal</Label>
                <Textarea
                  rows={2}
                  value={mainGoal}
                  onChange={(e) => setMainGoal(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Fitness Goal</Label>
                <Textarea
                  rows={2}
                  value={fitnessGoal}
                  onChange={(e) => setFitnessGoal(e.target.value)}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Wake-up Time</Label>
                  <Input
                    type="time"
                    value={wakeUpTime}
                    onChange={(e) => setWakeUpTime(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Work Start</Label>
                  <Input
                    type="time"
                    value={workStart}
                    onChange={(e) => setWorkStart(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Work End</Label>
                  <Input
                    type="time"
                    value={workEnd}
                    onChange={(e) => setWorkEnd(e.target.value)}
                  />
                </div>
              </div>

              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Changes"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          {/* Appearance & Notifications */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Appearance & Notifications</CardTitle>
              <CardDescription>Customize theme mode and reminder preferences</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between rounded-md border border-border bg-background/50 p-3">
                <div className="flex items-center gap-2.5">
                  {theme === "dark" ? (
                    <Moon className="h-4 w-4 text-primary" />
                  ) : (
                    <Sun className="h-4 w-4 text-amber-400" />
                  )}
                  <div>
                    <p className="text-xs font-medium">Dark Mode</p>
                    <p className="text-[11px] text-muted-foreground">
                      Deep charcoal + violet theme (default)
                    </p>
                  </div>
                </div>
                <Switch
                  checked={theme === "dark"}
                  onCheckedChange={handleThemeChange}
                />
              </div>

              {[
                { key: "habit_reminders" as const, label: "Daily habit reminders" },
                { key: "daily_checkin" as const, label: "90-day challenge check-in prompts" },
                { key: "weekly_review" as const, label: "Weekly performance review prompts" },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-md border border-border bg-background/50 p-3"
                >
                  <span className="text-xs font-medium">{item.label}</span>
                  <Switch
                    checked={notifPrefs[item.key]}
                    onCheckedChange={async (checked) => {
                      const next = { ...notifPrefs, [item.key]: checked };
                      setNotifPrefs(next);
                      await updateProfile({ notification_preferences: next });
                    }}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Password Management */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Password Management</CardTitle>
              <CardDescription>Update your Supabase account password</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordChange} className="space-y-3">
                <div className="space-y-1.5">
                  <Label>New Password</Label>
                  <Input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Confirm Password</Label>
                  <Input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="outline" size="sm" disabled={savingPw}>
                  {savingPw ? <Loader2 className="h-4 w-4 animate-spin" /> : "Update Password"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Data Export & Account Management */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Data & Account Management</CardTitle>
              <CardDescription>
                Signed in as <span className="font-mono">{user?.email}</span>
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button variant="outline" size="sm" onClick={handleExportAllData} disabled={exporting}>
                {exporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                Export All Data (JSON)
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
