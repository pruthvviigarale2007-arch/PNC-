import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { toISODate } from "@/lib/date";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { HabitCategory } from "@/types/database";
import { cn } from "@/lib/utils";

const HABIT_PRESETS: { title: string; category: HabitCategory }[] = [
  { title: "Morning Hydration (500ml)", category: "Health" },
  { title: "30m Deep Work Block", category: "Productivity" },
  { title: "Strength Training / Mobility", category: "Fitness" },
  { title: "Read 20 Pages", category: "Learning" },
  { title: "Evening Reflection Journal", category: "Personal development" },
  { title: "No Screens 1h Before Sleep", category: "Lifestyle" },
];

const onboardingSchema = z.object({
  full_name: z.string().min(2, "Please enter your name"),
  age: z
    .string()
    .optional()
    .refine((v) => !v || (!Number.isNaN(Number(v)) && Number(v) >= 10 && Number(v) <= 120), {
      message: "Age must be between 10 and 120",
    }),
  main_goal: z.string().min(3, "Share your main personal development goal"),
  fitness_goal: z.string().min(2, "Share your fitness goal"),
  wake_up_time: z.string().min(1),
  working_hours_start: z.string().min(1),
  working_hours_end: z.string().min(1),
});

export function OnboardingPage() {
  const { user, profile, updateProfile, uploadAvatar } = useAuth();
  const navigate = useNavigate();
  const [selectedHabits, setSelectedHabits] = useState<string[]>([
    "Morning Hydration (500ml)",
    "30m Deep Work Block",
    "Evening Reflection Journal",
  ]);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile?.avatar_url ?? null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const form = useForm<z.infer<typeof onboardingSchema>>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      full_name: profile?.full_name || "",
      age: profile?.age ? String(profile.age) : "",
      main_goal: profile?.main_goal || "",
      fitness_goal: profile?.fitness_goal || "",
      wake_up_time: profile?.wake_up_time || "06:00",
      working_hours_start: profile?.working_hours_start || "09:00",
      working_hours_end: profile?.working_hours_end || "17:00",
    },
  });

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const { url, error } = await uploadAvatar(file);
    setUploading(false);
    if (error) {
      toast.error(`Avatar upload failed: ${error}`);
      return;
    }
    if (url) {
      setAvatarUrl(url);
      toast.success("Profile picture uploaded.");
    }
  };

  const togglePreset = (title: string) => {
    setSelectedHabits((prev) =>
      prev.includes(title) ? prev.filter((item) => item !== title) : [...prev, title]
    );
  };

  const onSubmit = async (values: z.infer<typeof onboardingSchema>) => {
    if (!user) return;
    setSaving(true);

    const { error } = await updateProfile({
      full_name: values.full_name.trim(),
      avatar_url: avatarUrl,
      age: values.age ? Number(values.age) : null,
      main_goal: values.main_goal.trim(),
      fitness_goal: values.fitness_goal.trim(),
      wake_up_time: values.wake_up_time,
      working_hours_start: values.working_hours_start,
      working_hours_end: values.working_hours_end,
      habit_preferences: selectedHabits,
      onboarding_completed: true,
    });

    if (error) {
      setSaving(false);
      toast.error(error);
      return;
    }

    // Seed starter habits chosen during onboarding if user has no habits yet
    if (selectedHabits.length > 0) {
      const { count } = await supabase
        .from("habits")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id);

      if ((count ?? 0) === 0) {
        const today = toISODate();
        const rows = selectedHabits.map((title) => {
          const preset = HABIT_PRESETS.find((p) => p.title === title);
          return {
            user_id: user.id,
            title,
            description: "Starter habit from onboarding",
            category: preset?.category || "Personal development",
            frequency_type: "daily" as const,
            frequency_days: [0, 1, 2, 3, 4, 5, 6],
            target_per_week: 7,
            start_date: today,
          };
        });
        await supabase.from("habits").insert(rows);
      }
    }

    setSaving(false);
    toast.success("Workspace personalized. Welcome to your Next Chapter.");
    navigate("/");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <Card className="w-full max-w-2xl border-border">
        <CardHeader className="border-b border-border pb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary font-mono text-xs font-bold text-primary-foreground">
              PNC
            </div>
            <div>
              <CardTitle className="text-base">Personalize Your Workspace</CardTitle>
              <CardDescription>
                Set your baseline routine, primary objectives, and daily habit preferences.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary text-sm font-semibold text-muted-foreground">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Avatar" className="h-full w-full object-cover" />
                ) : (
                  (form.watch("full_name")?.[0] || "P").toUpperCase()
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Profile picture (optional)</Label>
                <div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-secondary/50 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary">
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>{uploading ? "Uploading..." : "Upload photo"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarChange}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ob-name">Full name</Label>
                <Input id="ob-name" placeholder="Your name" {...form.register("full_name")} />
                {form.formState.errors.full_name && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.full_name.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-age">Age (optional)</Label>
                <Input id="ob-age" type="number" placeholder="25" {...form.register("age")} />
                {form.formState.errors.age && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.age.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ob-main-goal">Main personal development goal</Label>
                <Textarea
                  id="ob-main-goal"
                  rows={2}
                  placeholder="e.g., Build deep focus and ship my side project in 90 days"
                  {...form.register("main_goal")}
                />
                {form.formState.errors.main_goal && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.main_goal.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-fitness-goal">Fitness goal</Label>
                <Textarea
                  id="ob-fitness-goal"
                  rows={2}
                  placeholder="e.g., Train 4x/week and reach 75kg lean weight"
                  {...form.register("fitness_goal")}
                />
                {form.formState.errors.fitness_goal && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.fitness_goal.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="ob-wake">Preferred wake-up time</Label>
                <Input id="ob-wake" type="time" {...form.register("wake_up_time")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-work-start">Working hours start</Label>
                <Input id="ob-work-start" type="time" {...form.register("working_hours_start")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-work-end">Working hours end</Label>
                <Input id="ob-work-end" type="time" {...form.register("working_hours_end")} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Daily habit preferences (auto-added to your Habit Tracker)</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {HABIT_PRESETS.map((preset) => {
                  const active = selectedHabits.includes(preset.title);
                  return (
                    <button
                      key={preset.title}
                      type="button"
                      onClick={() => togglePreset(preset.title)}
                      className={cn(
                        "flex items-center justify-between rounded-md border px-3 py-2 text-left text-xs transition-colors",
                        active
                          ? "border-primary/50 bg-primary/10 text-foreground"
                          : "border-border bg-background text-muted-foreground hover:bg-secondary/50"
                      )}
                    >
                      <div>
                        <p className="font-medium">{preset.title}</p>
                        <p className="text-[11px] text-muted-foreground">{preset.category}</p>
                      </div>
                      {active && <Check className="h-4 w-4 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-border pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={async () => {
                  await updateProfile({ onboarding_completed: true });
                  navigate("/");
                }}
              >
                Skip for now
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Complete setup & open dashboard"
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
