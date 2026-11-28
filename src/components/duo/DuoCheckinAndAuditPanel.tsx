import { useEffect, useState } from "react";
import { CheckCircle2, Clock, History, Lock, MessageSquareHeart, Send } from "lucide-react";
import { toast } from "sonner";
import type {
  DuoChallenge,
  DuoCheckinAuditLog,
  DuoCheckinStatus,
  DuoDailyCheckin,
  DuoPublicProfile,
} from "@/types/database";
import { CHECKIN_EDIT_WINDOW_HOURS, submitDuoCheckin } from "@/lib/duo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

interface DuoCheckinAndAuditPanelProps {
  challenge: DuoChallenge;
  todayISO: string;
  userId: string;
  userName: string;
  friendProfile: DuoPublicProfile | null;
  myTodayCheckin: DuoDailyCheckin | null;
  friendTodayCheckin: DuoDailyCheckin | null;
  friendCheckinsVisible: boolean;
  auditLogs: DuoCheckinAuditLog[];
  onRefresh: () => Promise<void>;
}

export function DuoCheckinAndAuditPanel({
  challenge,
  todayISO,
  userId,
  userName,
  friendProfile,
  myTodayCheckin,
  friendTodayCheckin,
  friendCheckinsVisible,
  auditLogs,
  onRefresh,
}: DuoCheckinAndAuditPanelProps) {
  const [status, setStatus] = useState<DuoCheckinStatus>(
    myTodayCheckin?.status || "completed"
  );
  const [targetsCompleted, setTargetsCompleted] = useState<string[]>(
    myTodayCheckin?.targets_completed || []
  );
  const [workoutCompleted, setWorkoutCompleted] = useState<boolean>(
    myTodayCheckin?.workout_completed || false
  );
  const [learningProgress, setLearningProgress] = useState(
    myTodayCheckin?.learning_progress || ""
  );
  const [reflection, setReflection] = useState(
    myTodayCheckin?.reflection || ""
  );
  const [motivationalMessage, setMotivationalMessage] = useState(
    myTodayCheckin?.motivational_message || ""
  );
  const [editReason, setEditReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setStatus(myTodayCheckin?.status || "completed");
    setTargetsCompleted(myTodayCheckin?.targets_completed || []);
    setWorkoutCompleted(myTodayCheckin?.workout_completed || false);
    setLearningProgress(myTodayCheckin?.learning_progress || "");
    setReflection(myTodayCheckin?.reflection || "");
    setMotivationalMessage(myTodayCheckin?.motivational_message || "");
  }, [myTodayCheckin]);

  const hoursSinceCreated = myTodayCheckin
    ? (Date.now() - new Date(myTodayCheckin.created_at).getTime()) / (1000 * 60 * 60)
    : 0;
  const editWindowExpired =
    Boolean(myTodayCheckin) && hoursSinceCreated > CHECKIN_EDIT_WINDOW_HOURS;

  const toggleTarget = (target: string) => {
    setTargetsCompleted((prev) =>
      prev.includes(target) ? prev.filter((t) => t !== target) : [...prev, target]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const { error } = await submitDuoCheckin({
      challenge,
      userId,
      userName,
      dateISO: todayISO,
      status,
      targetsCompleted,
      workoutCompleted,
      learningProgress,
      reflection,
      motivationalMessage,
      editReason,
    });
    setSubmitting(false);

    if (error) {
      toast.error(error);
      return;
    }

    toast.success(
      myTodayCheckin
        ? "Check-in updated and recorded in audit history."
        : "Daily Duo check-in submitted!"
    );
    setEditReason("");
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Daily Check-in Form */}
        <Card className="border-violet-500/30 lg:col-span-7">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-violet-400" />
                  Daily Check-In ({todayISO})
                </CardTitle>
                <CardDescription className="text-xs">
                  {myTodayCheckin
                    ? `Submitted today (editable for ${CHECKIN_EDIT_WINDOW_HOURS}h with audit trail)`
                    : "Record today's progress, targets, workout, and encouragement."}
                </CardDescription>
              </div>
              {myTodayCheckin && (
                <Badge variant="outline" className="border-violet-400/50 font-mono text-[10px]">
                  Edits: {myTodayCheckin.edited_count || 0}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {challenge.status !== "active" ? (
              <div className="rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
                Both participants must accept this challenge before daily check-ins open.
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Check-in Status</Label>
                    <Select
                      value={status}
                      onValueChange={(v) => setStatus(v as DuoCheckinStatus)}
                      disabled={editWindowExpired}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="partially_completed">Partially Completed</SelectItem>
                        <SelectItem value="missed">Missed</SelectItem>
                        <SelectItem value="not_submitted">Not Submitted</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center justify-between rounded-md border border-border bg-secondary/35 px-3 py-2 sm:mt-5">
                    <Label htmlFor="duo-workout-toggle" className="text-xs">
                      Workout Completed Today
                    </Label>
                    <Switch
                      id="duo-workout-toggle"
                      checked={workoutCompleted}
                      onCheckedChange={setWorkoutCompleted}
                      disabled={editWindowExpired}
                    />
                  </div>
                </div>

                {challenge.daily_targets.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-xs">Daily Targets</Label>
                    <div className="space-y-1.5 rounded-md border border-border bg-secondary/25 p-2.5">
                      {challenge.daily_targets.map((target) => (
                        <label
                          key={target}
                          className="flex cursor-pointer items-center gap-2 text-xs"
                        >
                          <Checkbox
                            checked={targetsCompleted.includes(target)}
                            onCheckedChange={() => toggleTarget(target)}
                            disabled={editWindowExpired}
                          />
                          <span>{target}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs">Learning Progress</Label>
                  <Input
                    value={learningProgress}
                    onChange={(e) => setLearningProgress(e.target.value)}
                    placeholder="e.g. Read 25 pages / Finished Module 4"
                    disabled={editWindowExpired}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Short Reflection</Label>
                  <Textarea
                    value={reflection}
                    onChange={(e) => setReflection(e.target.value)}
                    placeholder="What went well today?"
                    rows={2}
                    disabled={editWindowExpired}
                    className="text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Motivational Note for Friend</Label>
                  <Input
                    value={motivationalMessage}
                    onChange={(e) => setMotivationalMessage(e.target.value)}
                    placeholder="e.g. Let's lock in tomorrow morning!"
                    disabled={editWindowExpired}
                    className="h-8 text-xs"
                  />
                </div>

                {myTodayCheckin && !editWindowExpired && (
                  <div className="space-y-1.5">
                    <Label className="text-xs text-amber-300">
                      Correction Reason (logged in audit history)
                    </Label>
                    <Input
                      value={editReason}
                      onChange={(e) => setEditReason(e.target.value)}
                      placeholder="e.g. Logged evening workout completion"
                      className="h-8 text-xs"
                    />
                  </div>
                )}

                {editWindowExpired ? (
                  <p className="flex items-center gap-1.5 text-xs text-amber-300">
                    <Clock className="h-3.5 w-3.5" />
                    The {CHECKIN_EDIT_WINDOW_HOURS}-hour correction window for today has closed.
                  </p>
                ) : (
                  <Button
                    type="submit"
                    size="sm"
                    disabled={submitting}
                    className="bg-violet-600 text-white hover:bg-violet-500"
                  >
                    <Send className="mr-1.5 h-3.5 w-3.5" />
                    {submitting
                      ? "Saving..."
                      : myTodayCheckin
                        ? "Save Correction"
                        : "Submit Check-In"}
                  </Button>
                )}
              </form>
            )}
          </CardContent>
        </Card>

        {/* Friend Check-In Status + Audit Log */}
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <MessageSquareHeart className="h-4 w-4 text-sky-400" />
                Friend&apos;s Check-In ({todayISO})
              </CardTitle>
              <CardDescription className="text-xs">
                {friendProfile?.display_name || "Friend"}&apos;s submitted status (read-only)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {!friendCheckinsVisible ? (
                <div className="flex items-center gap-2 rounded-md border border-border bg-secondary/35 p-4 text-muted-foreground">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>Your friend chose to keep challenge check-ins private.</span>
                </div>
              ) : !friendTodayCheckin ? (
                <div className="rounded-md border border-dashed border-border p-4 text-muted-foreground">
                  Not submitted yet for {todayISO}.
                </div>
              ) : (
                <div className="space-y-2.5 rounded-md border border-sky-500/25 bg-sky-500/10 p-3">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="font-mono text-[10px] uppercase">
                      {friendTodayCheckin.status.replace("_", " ")}
                    </Badge>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      Workout: {friendTodayCheckin.workout_completed ? "Yes" : "No"}
                    </span>
                  </div>
                  {friendTodayCheckin.learning_progress && (
                    <p>
                      <span className="text-muted-foreground">Learning: </span>
                      {friendTodayCheckin.learning_progress}
                    </p>
                  )}
                  {friendTodayCheckin.reflection && (
                    <p>
                      <span className="text-muted-foreground">Reflection: </span>
                      {friendTodayCheckin.reflection}
                    </p>
                  )}
                  {friendTodayCheckin.motivational_message && (
                    <p className="rounded bg-black/30 px-2.5 py-1.5 italic text-violet-200">
                      &ldquo;{friendTodayCheckin.motivational_message}&rdquo;
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <History className="h-4 w-4 text-muted-foreground" />
                Check-In Audit History ({auditLogs.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No check-in edits recorded yet.
                </p>
              ) : (
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                  {auditLogs.slice(0, 10).map((log) => (
                    <div
                      key={log.id}
                      className="rounded border border-border bg-secondary/30 px-2.5 py-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground">
                        <span>
                          {log.previous_status || "none"} → {log.new_status}
                        </span>
                        <span>{log.edited_at.slice(0, 10)}</span>
                      </div>
                      <p className="mt-1 text-foreground">{log.edit_reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
