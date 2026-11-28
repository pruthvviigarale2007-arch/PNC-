import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  Edit2,
  Loader2,
  Pin,
  PinOff,
  Plus,
  Search,
  StickyNote as StickyNoteIcon,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import type { StickyNote, StickyNoteColor } from "@/types/database";
import { cn } from "@/lib/utils";

const NOTE_COLORS: {
  id: StickyNoteColor;
  label: string;
  stripeClass: string;
  swatchClass: string;
}[] = [
  {
    id: "charcoal",
    label: "Charcoal",
    stripeClass: "border-l-zinc-500",
    swatchClass: "bg-zinc-500",
  },
  {
    id: "violet",
    label: "Violet",
    stripeClass: "border-l-violet-500",
    swatchClass: "bg-violet-500",
  },
  {
    id: "amber",
    label: "Amber",
    stripeClass: "border-l-amber-500",
    swatchClass: "bg-amber-500",
  },
  {
    id: "emerald",
    label: "Emerald",
    stripeClass: "border-l-emerald-500",
    swatchClass: "bg-emerald-500",
  },
  {
    id: "sky",
    label: "Sky",
    stripeClass: "border-l-sky-500",
    swatchClass: "bg-sky-500",
  },
  {
    id: "rose",
    label: "Rose",
    stripeClass: "border-l-rose-500",
    swatchClass: "bg-rose-500",
  },
];

export function StickyNotesPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<StickyNote[]>([]);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<StickyNote | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [color, setColor] = useState<StickyNoteColor>("violet");
  const [isPinned, setIsPinned] = useState(false);

  const loadNotes = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("sticky_notes")
      .select("*")
      .eq("user_id", user.id)
      .order("is_pinned", { ascending: false })
      .order("updated_at", { ascending: false });

    if (error) toast.error(error.message);
    setNotes((data || []) as StickyNote[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const openCreate = () => {
    setEditingNote(null);
    setTitle("");
    setContent("");
    setColor("violet");
    setIsPinned(false);
    setDialogOpen(true);
  };

  const openEdit = (note: StickyNote) => {
    setEditingNote(note);
    setTitle(note.title);
    setContent(note.content);
    setColor(note.color);
    setIsPinned(note.is_pinned);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!title.trim() && !content.trim()) {
      toast.error("Note cannot be empty.");
      return;
    }

    const payload = {
      user_id: user.id,
      title: title.trim() || "Untitled Note",
      content: content.trim(),
      color,
      is_pinned: isPinned,
    };

    setSaving(true);
    if (editingNote) {
      const { data, error } = await supabase
        .from("sticky_notes")
        .update(payload)
        .eq("id", editingNote.id)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setNotes((prev) =>
        prev.map((n) => (n.id === editingNote.id ? (data as StickyNote) : n))
      );
      toast.success("Note updated.");
    } else {
      const { data, error } = await supabase
        .from("sticky_notes")
        .insert(payload)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setNotes((prev) => [data as StickyNote, ...prev]);
      toast.success("Note created.");
    }

    setDialogOpen(false);
  };

  const togglePin = async (note: StickyNote) => {
    const { data, error } = await supabase
      .from("sticky_notes")
      .update({ is_pinned: !note.is_pinned })
      .eq("id", note.id)
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setNotes((prev) =>
      prev
        .map((n) => (n.id === note.id ? (data as StickyNote) : n))
        .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned))
    );
  };

  const deleteNote = async (note: StickyNote) => {
    const { error } = await supabase.from("sticky_notes").delete().eq("id", note.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setNotes((prev) => prev.filter((n) => n.id !== note.id));
    toast.success("Note deleted.");
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...notes].sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      return b.updated_at.localeCompare(a.updated_at);
    });
    if (!q) return sorted;
    return sorted.filter(
      (n) =>
        n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
    );
  }, [notes, search]);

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
        title="Sticky Notes"
        description="Capture fast ideas, mental cues, and pinned reminders."
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Note
          </Button>
        }
      />

      <div className="relative max-w-xs">
        <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search notes..."
          className="h-8 pl-8 text-xs"
        />
      </div>

      {filteredNotes.length === 0 ? (
        <EmptyState
          icon={StickyNoteIcon}
          title="No sticky notes"
          description="Pin quick thoughts, quotes, or daily reminders right here."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Create Note
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredNotes.map((note) => {
            const colorCfg =
              NOTE_COLORS.find((c) => c.id === note.color) || NOTE_COLORS[0];
            return (
              <div
                key={note.id}
                className={cn(
                  "surface-card group flex flex-col justify-between rounded-md border border-border border-l-2 bg-card",
                  colorCfg.stripeClass
                )}
              >
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[13px] font-medium text-foreground">
                      {note.title}
                    </h3>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-60 sm:group-hover:opacity-100">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => togglePin(note)}
                        title={note.is_pinned ? "Unpin" : "Pin"}
                      >
                        {note.is_pinned ? (
                          <Pin className="h-3 w-3 text-primary" />
                        ) : (
                          <PinOff className="h-3 w-3 text-muted-foreground" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => openEdit(note)}
                      >
                        <Edit2 className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-destructive"
                        onClick={() => deleteNote(note)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                    {note.content}
                  </p>
                </div>
                <div className="border-t border-border/60 px-4 py-2 font-mono text-[10px] text-muted-foreground">
                  {format(new Date(note.updated_at), "MMM d · h:mm a")}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingNote ? "Edit Note" : "New Sticky Note"}</DialogTitle>
            <DialogDescription>Choose an accent marker and pin if essential.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="n-title">Title</Label>
              <Input
                id="n-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Key principle or reminder..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="n-content">Content</Label>
              <Textarea
                id="n-content"
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write your note..."
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1.5">
                <Label>Marker</Label>
                <div className="flex items-center gap-2">
                  {NOTE_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColor(c.id)}
                      title={c.label}
                      className={cn(
                        "h-5 w-5 rounded-full border-2 transition-transform",
                        c.swatchClass,
                        color === c.id ? "scale-110 border-foreground" : "border-transparent opacity-60"
                      )}
                    />
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsPinned((p) => !p)}
                className={cn(
                  "flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium",
                  isPinned
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border text-muted-foreground"
                )}
              >
                <Pin className="h-3.5 w-3.5" />
                {isPinned ? "Pinned" : "Pin note"}
              </button>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Note"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
