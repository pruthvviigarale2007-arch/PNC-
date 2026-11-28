import { useEffect, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { Swords } from "lucide-react";
import { toast } from "sonner";
import type {
  DuoChallengeCategory,
  DuoChallengeTemplateKey,
  DuoCompletionCriteria,
  DuoPublicProfile,
} from "@/types/database";
import { toISODate } from "@/lib/date";
import {
  DUO_CATEGORIES,
  DUO_CHALLENGE_TEMPLATES,
  createDuoChallenge,
} from "@/lib/duo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

interface DuoChallengeBuilderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  creatorId: string;
  creatorName: string;
  connectedFriends: DuoPublicProfile[];
  initialPartnerId?: string | null;
  onCreated: () => Promise<void>;
}

export function DuoChallengeBuilderModal({
  open,
  onOpenChange,
  creatorId,
  creatorName,
  connectedFriends,
  initialPartnerId,
  onCreated,
}: DuoChallengeBuilderModalProps) {
  const [templateKey, setTemplateKey] =
    useState<DuoChallengeTemplateKey>("21_day_habit");
  const [partnerId, setPartnerId] = useState(
    initialPartnerId || connectedFriends[0]?.user_id || ""
  );
  const [title, setTitle] = useState(DUO_CHALLENGE_TEMPLATES[0].title);
  const [description, setDescription] = useState(
    DUO_CHALLENGE_TEMPLATES[0].description
  );
  const [category, setCategory] = useState<DuoChallengeCategory>(
    DUO_CHALLENGE_TEMPLATES[0].category
  );
  const [startDate, setStartDate] = useState(toISODate());
  const [durationDays, setDurationDays] = useState(
    DUO_CHALLENGE_TEMPLATES[0].durationDays
  );
  const [dailyTargetsText, setDailyTargetsText] = useState(
    DUO_CHALLENGE_TEMPLATES[0].dailyTargets.join("\n")
  );
  const [weeklyTargetsText, setWeeklyTargetsText] = useState(
    DUO_CHALLENGE_TEMPLATES[0].weeklyTargets.join("\n")
  );
  const [criteria, setCriteria] = useState<DuoCompletionCriteria>(
    DUO_CHALLENGE_TEMPLATES[0].defaultCriteria
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialPartnerId) {
      setPartnerId(initialPartnerId);
    } else if (!partnerId && connectedFriends[0]) {
      setPartnerId(connectedFriends[0].user_id);
    }
  }, [initialPartnerId, connectedFriends, partnerId]);

  const applyTemplate = (key: DuoChallengeTemplateKey) => {
    setTemplateKey(key);
    const tpl = DUO_CHALLENGE_TEMPLATES.find((t) => t.key === key);
    if (!tpl) return;
    setTitle(tpl.title);
    setDescription(tpl.description);
    setCategory(tpl.category);
    setDurationDays(tpl.durationDays);
    setDailyTargetsText(tpl.dailyTargets.join("\n"));
    setWeeklyTargetsText(tpl.weeklyTargets.join("\n"));
    setCriteria(tpl.defaultCriteria);
  };

  const endDate = startDate
    ? format(
        addDays(parseISO(startDate), Math.max(1, Number(durationDays) || 1) - 1),
        "yyyy-MM-dd"
      )
    : startDate;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerId) {
      toast.error("Select a connected friend to invite.");
      return;
    }
    if (!title.trim()) {
      toast.error("Enter a challenge name.");
      return;
    }

    setSubmitting(true);
    const { error } = await createDuoChallenge({
      creatorId,
      creatorName,
      partnerId,
      templateKey,
      title,
      description,
      category,
      startDate,
      durationDays: Math.max(1, Number(durationDays) || 1),
      dailyTargets: dailyTargetsText.split("\n"),
      weeklyTargets: weeklyTargetsText.split("\n"),
      completionCriteria: criteria,
    });
    setSubmitting(false);

    if (error) {
      toast.error(error);
      return;
    }

    toast.success("Duo Challenge invitation sent! Waiting for friend acceptance.");
    onOpenChange(false);
    await onCreated();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto border-violet-500/30">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Swords className="h-4 w-4 text-violet-400" />
            Create Duo Challenge Invitation
          </DialogTitle>
          <DialogDescription className="text-xs">
            Choose a proven template or build a custom challenge. The challenge starts only after both participants accept.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Challenge Preset</Label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {DUO_CHALLENGE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => applyTemplate(tpl.key)}
                  className={`rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
                    templateKey === tpl.key
                      ? "border-violet-400 bg-violet-500/20 text-foreground"
                      : "border-border bg-secondary/30 text-muted-foreground hover:bg-secondary/60"
                  }`}
                >
                  <p className="font-medium text-foreground">{tpl.title}</p>
                  <p className="font-mono text-[10px] text-violet-300">
                    {tpl.durationDays}d · {tpl.category}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Invite Connected Friend</Label>
              <Select value={partnerId} onValueChange={setPartnerId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Choose friend" />
                </SelectTrigger>
                <SelectContent>
                  {connectedFriends.map((f) => (
                    <SelectItem key={f.user_id} value={f.user_id}>
                      {f.display_name} (@{f.pnc_username})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Category</Label>
              <Select
                value={category}
                onValueChange={(v) => setCategory(v as DuoChallengeCategory)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DUO_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="duo-title" className="text-xs">
              Challenge Name
            </Label>
            <Input
              id="duo-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="duo-desc" className="text-xs">
              Description
            </Label>
            <Textarea
              id="duo-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="text-xs"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Start Date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Duration (Days)</Label>
              <Input
                type="number"
                min={1}
                max={365}
                value={durationDays}
                onChange={(e) => setDurationDays(Number(e.target.value))}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">End Date</Label>
              <Input value={endDate} readOnly className="h-9 bg-secondary/40 font-mono text-xs" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Scoring Criteria</Label>
              <Select
                value={criteria}
                onValueChange={(v) => setCriteria(v as DuoCompletionCriteria)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="competitive">Competitive (Points)</SelectItem>
                  <SelectItem value="collaborative">Collaborative</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Daily Targets (one per line)</Label>
              <Textarea
                value={dailyTargetsText}
                onChange={(e) => setDailyTargetsText(e.target.value)}
                rows={3}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Weekly Targets (one per line)</Label>
              <Textarea
                value={weeklyTargetsText}
                onChange={(e) => setWeeklyTargetsText(e.target.value)}
                rows={3}
                className="font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting || connectedFriends.length === 0}
              className="bg-violet-600 text-white hover:bg-violet-500"
            >
              {submitting ? "Sending Invite..." : "Send Challenge Invite"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
