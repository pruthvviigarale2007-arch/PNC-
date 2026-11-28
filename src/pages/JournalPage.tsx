import { useCallback, useEffect, useMemo, useState } from "react";
import { eachDayOfInterval, endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import {
  BookOpen,
  Calendar as CalendarIcon,
  Edit2,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { toISODate } from "@/lib/date";
import { recalculateDisciplineAndAchievements } from "@/lib/sync";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { JournalEntry, JournalEntryType, JournalMood } from "@/types/database";
import { cn } from "@/lib/utils";

const MOODS: JournalMood[] = [
  "Happy",
  "Motivated",
  "Productive",
  "Neutral",
  "Sad",
  "Stressed",
];

const MOOD_SCORES: Record<JournalMood, number> = {
  Happy: 5,
  Motivated: 5,
  Productive: 4,
  Neutral: 3,
  Stressed: 2,
  Sad: 1,
};

export function JournalPage() {
  const { user } = useAuth();
  const todayISO = toISODate();

  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [entryDate, setEntryDate] = useState(todayISO);
  const [entryType, setEntryType] = useState<JournalEntryType>("daily_reflection");
  const [title, setTitle] = useState("");
  const [mood, setMood] = useState<JournalMood>("Productive");
  const [tagsInput, setTagsInput] = useState("");
  const [content, setContent] = useState("");
  const [accomplished, setAccomplished] = useState("");
  const [learned, setLearned] = useState("");
  const [improve, setImprove] = useState("");
  const [gratefulFor, setGratefulFor] = useState("");
  const [tomorrowPriority, setTomorrowPriority] = useState("");

  const loadEntries = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("journal_entries")
      .select("*")
      .eq("user_id", user.id)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) toast.error(error.message);
    setEntries((data || []) as JournalEntry[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const openNewEntry = (presetType: JournalEntryType = "daily_reflection") => {
    setEditingEntry(null);
    setEntryDate(todayISO);
    setEntryType(presetType);
    setTitle("");
    setMood("Productive");
    setTagsInput("");
    setContent("");
    setAccomplished("");
    setLearned("");
    setImprove("");
    setGratefulFor("");
    setTomorrowPriority("");
    setDialogOpen(true);
  };

  const openEditEntry = (entry: JournalEntry) => {
    setEditingEntry(entry);
    setEntryDate(entry.entry_date);
    setEntryType(entry.entry_type);
    setTitle(entry.title || "");
    setMood(entry.mood);
    setTagsInput(entry.tags.join(", "));
    setContent(entry.content || "");
    setAccomplished(entry.accomplished || "");
    setLearned(entry.learned || "");
    setImprove(entry.improve || "");
    setGratefulFor(entry.grateful_for || "");
    setTomorrowPriority(entry.tomorrow_priority || "");
    setDialogOpen(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const tags = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      user_id: user.id,
      entry_date: entryDate || todayISO,
      entry_type: entryType,
      title:
        title.trim() ||
        (entryType === "daily_reflection"
          ? `Daily Reflection — ${entryDate}`
          : entryType === "weekly_reflection"
            ? `Weekly Reflection — ${entryDate}`
            : `Journal Note — ${entryDate}`),
      mood,
      tags,
      content: content.trim(),
      accomplished: accomplished.trim(),
      learned: learned.trim(),
      improve: improve.trim(),
      grateful_for: gratefulFor.trim(),
      tomorrow_priority: tomorrowPriority.trim(),
    };

    setSaving(true);
    if (editingEntry) {
      const { data, error } = await supabase
        .from("journal_entries")
        .update(payload)
        .eq("id", editingEntry.id)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setEntries((prev) =>
        prev.map((item) => (item.id === editingEntry.id ? (data as JournalEntry) : item))
      );
      toast.success("Journal entry updated.");
    } else {
      const { data, error } = await supabase
        .from("journal_entries")
        .insert(payload)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setEntries((prev) => [data as JournalEntry, ...prev]);
      toast.success("Journal entry saved privately.");
    }

    setDialogOpen(false);
    await recalculateDisciplineAndAchievements(
      user.id,
      "journal_saved",
      entryDate || todayISO
    );
  };

  const handleDeleteEntry = async (entry: JournalEntry) => {
    if (!user) return;
    const { error } = await supabase
      .from("journal_entries")
      .delete()
      .eq("id", entry.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setEntries((prev) => prev.filter((item) => item.id !== entry.id));
    toast.success("Journal entry deleted.");
    await recalculateDisciplineAndAchievements(user.id, "journal_deleted", entry.entry_date);
  };

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (dateFilter && entry.entry_date !== dateFilter) return false;
      if (typeFilter !== "all" && entry.entry_type !== typeFilter) return false;
      if (!q) return true;
      const haystack = [
        entry.title,
        entry.content,
        entry.accomplished,
        entry.learned,
        entry.improve,
        entry.grateful_for,
        entry.tomorrow_priority,
        entry.mood,
        ...entry.tags,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [entries, searchQuery, dateFilter, typeFilter]);

  const moodChartData = useMemo(() => {
    const counts: Record<JournalMood, number> = {
      Happy: 0,
      Motivated: 0,
      Productive: 0,
      Neutral: 0,
      Sad: 0,
      Stressed: 0,
    };
    for (const e of entries) {
      counts[e.mood] = (counts[e.mood] || 0) + 1;
    }
    return MOODS.map((m) => ({
      mood: m,
      count: counts[m],
      score: MOOD_SCORES[m],
    }));
  }, [entries]);

  const monthCalendar = useMemo(() => {
    const start = startOfMonth(new Date());
    const end = endOfMonth(new Date());
    const byDate = new Map<string, JournalEntry[]>();
    for (const e of entries) {
      const list = byDate.get(e.entry_date) || [];
      list.push(e);
      byDate.set(e.entry_date, list);
    }
    return eachDayOfInterval({ start, end }).map((d) => {
      const iso = toISODate(d);
      return {
        iso,
        day: format(d, "d"),
        entries: byDate.get(iso) || [],
      };
    });
  }, [entries]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Journal"
        description="Private daily reflections, weekly reviews, mood tracking, and free writing."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => openNewEntry("free_write")}>
              Free Write
            </Button>
            <Button size="sm" onClick={() => openNewEntry("daily_reflection")}>
              <Plus className="h-4 w-4" /> Daily Reflection
            </Button>
          </>
        }
      />

      <Tabs defaultValue="entries">
        <TabsList>
          <TabsTrigger value="entries">Entries ({entries.length})</TabsTrigger>
          <TabsTrigger value="insights">Mood Chart & Calendar</TabsTrigger>
        </TabsList>

        <TabsContent value="entries" className="space-y-4">
          {/* Search & Filters */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reflections, tags, moods..."
                className="pl-9"
              />
            </div>
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
            <div className="flex gap-2">
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All entry types</SelectItem>
                  <SelectItem value="daily_reflection">Daily reflection</SelectItem>
                  <SelectItem value="weekly_reflection">Weekly reflection</SelectItem>
                  <SelectItem value="free_write">Free writing</SelectItem>
                </SelectContent>
              </Select>
              {(searchQuery || dateFilter || typeFilter !== "all") && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchQuery("");
                    setDateFilter("");
                    setTypeFilter("all");
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>

          {filteredEntries.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No journal entries found"
              description="Capture your daily wins, lessons, gratitude, and tomorrow's top priority."
              action={
                <Button size="sm" onClick={() => openNewEntry("daily_reflection")}>
                  <Plus className="h-4 w-4" /> Write First Entry
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredEntries.map((entry) => (
                <Card key={entry.id} className="border-border">
                  <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base">{entry.title}</CardTitle>
                        <Badge variant="default">{entry.mood}</Badge>
                        <Badge variant="outline" className="capitalize">
                          {entry.entry_type.replace("_", " ")}
                        </Badge>
                      </div>
                      <CardDescription className="mt-1 font-mono text-[11px]">
                        {format(parseISO(entry.entry_date), "EEEE, MMM d, yyyy")} · Saved{" "}
                        {format(new Date(entry.created_at), "h:mm a")}
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditEntry(entry)}
                        aria-label="Edit entry"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeleteEntry(entry)}
                        className="text-muted-foreground hover:text-destructive"
                        aria-label="Delete entry"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 text-sm">
                    {entry.entry_type === "daily_reflection" && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {entry.accomplished && (
                          <div className="rounded-md border border-border bg-background/50 p-3">
                            <p className="text-[11px] font-medium text-muted-foreground">
                              1. Accomplished today
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-xs">{entry.accomplished}</p>
                          </div>
                        )}
                        {entry.learned && (
                          <div className="rounded-md border border-border bg-background/50 p-3">
                            <p className="text-[11px] font-medium text-muted-foreground">
                              2. Learned today
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-xs">{entry.learned}</p>
                          </div>
                        )}
                        {entry.improve && (
                          <div className="rounded-md border border-border bg-background/50 p-3">
                            <p className="text-[11px] font-medium text-muted-foreground">
                              3. Could have done better
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-xs">{entry.improve}</p>
                          </div>
                        )}
                        {entry.grateful_for && (
                          <div className="rounded-md border border-border bg-background/50 p-3">
                            <p className="text-[11px] font-medium text-muted-foreground">
                              4. Grateful for
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-xs">{entry.grateful_for}</p>
                          </div>
                        )}
                        {entry.tomorrow_priority && (
                          <div className="rounded-md border border-primary/30 bg-primary/5 p-3 sm:col-span-2">
                            <p className="text-[11px] font-medium text-primary">
                              5. Priority for tomorrow
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-xs">{entry.tomorrow_priority}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {entry.content && (
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground/90">
                        {entry.content}
                      </p>
                    )}

                    {entry.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {entry.tags.map((tag) => (
                          <Badge key={tag} variant="secondary" className="text-[10px]">
                            #{tag}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="insights" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Mood Distribution</CardTitle>
              <CardDescription>Frequency of recorded moods across your entries</CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={moodChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="mood" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <CalendarIcon className="h-4 w-4 text-primary" />
                {format(new Date(), "MMMM yyyy")} Journal Calendar
              </CardTitle>
              <CardDescription>Click a highlighted date to filter entries</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-2">
                {monthCalendar.map((day) => {
                  const hasEntries = day.entries.length > 0;
                  return (
                    <button
                      key={day.iso}
                      type="button"
                      onClick={() => setDateFilter(hasEntries ? day.iso : "")}
                      className={cn(
                        "flex flex-col items-center justify-center rounded-md border py-2 font-mono text-xs transition-colors",
                        hasEntries
                          ? "border-primary/50 bg-primary/15 text-foreground hover:bg-primary/25"
                          : "border-border bg-background/50 text-muted-foreground"
                      )}
                    >
                      <span>{day.day}</span>
                      {hasEntries && (
                        <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-primary" />
                      )}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create / Edit Entry Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingEntry ? "Edit Journal Entry" : "New Journal Entry"}
            </DialogTitle>
            <DialogDescription>
              All entries are private and encrypted in your personal account.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEntry} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="j-date">Date</Label>
                <Input
                  id="j-date"
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Mode</Label>
                <Select
                  value={entryType}
                  onValueChange={(v) => setEntryType(v as JournalEntryType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily_reflection">Daily Reflection</SelectItem>
                    <SelectItem value="weekly_reflection">Weekly Reflection</SelectItem>
                    <SelectItem value="free_write">Free Writing</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Mood</Label>
                <Select value={mood} onValueChange={(v) => setMood(v as JournalMood)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MOODS.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="j-title">Title (optional)</Label>
                <Input
                  id="j-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Today's headline..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="j-tags">Tags (comma separated)</Label>
                <Input
                  id="j-tags"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="focus, gym, mindset"
                />
              </div>
            </div>

            {entryType === "daily_reflection" && (
              <div className="space-y-3 rounded-md border border-border bg-background/50 p-3.5">
                <div className="space-y-1">
                  <Label>1. What did I accomplish today?</Label>
                  <Textarea
                    rows={2}
                    value={accomplished}
                    onChange={(e) => setAccomplished(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>2. What did I learn today?</Label>
                  <Textarea
                    rows={2}
                    value={learned}
                    onChange={(e) => setLearned(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>3. What could I have done better?</Label>
                  <Textarea
                    rows={2}
                    value={improve}
                    onChange={(e) => setImprove(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>4. What am I grateful for?</Label>
                  <Textarea
                    rows={2}
                    value={gratefulFor}
                    onChange={(e) => setGratefulFor(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>5. What is my priority for tomorrow?</Label>
                  <Input
                    value={tomorrowPriority}
                    onChange={(e) => setTomorrowPriority(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="j-content">
                {entryType === "daily_reflection"
                  ? "Additional thoughts (optional)"
                  : entryType === "weekly_reflection"
                    ? "Weekly wins, bottlenecks & adjustments"
                    : "Free writing"}
              </Label>
              <Textarea
                id="j-content"
                rows={entryType === "daily_reflection" ? 3 : 6}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write freely..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Entry"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
