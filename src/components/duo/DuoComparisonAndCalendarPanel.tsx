import { useMemo, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { CalendarDays, GitCompare, Lock, Star } from "lucide-react";
import type {
  DuoChallenge,
  DuoDailyActivitySnapshot,
  DuoDailyCheckin,
  DuoPrivacySettings,
  DuoPublicProfile,
} from "@/types/database";
import { buildActivityComparisonRows } from "@/lib/duo";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface DuoComparisonAndCalendarPanelProps {
  challenge: DuoChallenge;
  todayISO: string;
  myId: string;
  friendId: string;
  myProfile: DuoPublicProfile | null;
  friendProfile: DuoPublicProfile | null;
  snapshots: DuoDailyActivitySnapshot[];
  checkins: DuoDailyCheckin[];
  myPrivacy: DuoPrivacySettings | null;
  friendPrivacy: DuoPrivacySettings | null;
}

export function DuoComparisonAndCalendarPanel({
  challenge,
  todayISO,
  myId,
  friendId,
  myProfile,
  friendProfile,
  snapshots,
  checkins,
  myPrivacy,
  friendPrivacy,
}: DuoComparisonAndCalendarPanelProps) {
  const [timeframe, setTimeframe] = useState<
    "today" | "week" | "month" | "challenge"
  >("week");
  const [selectedDay, setSelectedDay] = useState<string>(todayISO);

  const comparisonRows = useMemo(
    () =>
      buildActivityComparisonRows({
        timeframe,
        todayISO,
        challenge,
        myId,
        friendId,
        snapshots,
        myPrivacy,
        friendPrivacy,
      }),
    [timeframe, todayISO, challenge, myId, friendId, snapshots, myPrivacy, friendPrivacy]
  );

  const calendarDays = useMemo(() => {
    const start = parseISO(challenge.start_date);
    const myMap = new Map<string, DuoDailyCheckin>();
    const friendMap = new Map<string, DuoDailyCheckin>();
    for (const c of checkins) {
      if (c.challenge_id !== challenge.id) continue;
      if (c.user_id === myId) myMap.set(c.checkin_date, c);
      if (c.user_id === friendId) friendMap.set(c.checkin_date, c);
    }

    const canSeeFriendCheckins = friendPrivacy?.share_checkins ?? true;
    const days = [];
    for (let i = 0; i < Math.min(90, challenge.duration_days); i++) {
      const iso = format(addDays(start, i), "yyyy-MM-dd");
      const dayNumber = i + 1;
      const myStatus = myMap.get(iso)?.status;
      const friendStatus = canSeeFriendCheckins
        ? friendMap.get(iso)?.status
        : undefined;
      const myDone = myStatus === "completed" || myStatus === "partially_completed";
      const friendDone =
        friendStatus === "completed" || friendStatus === "partially_completed";
      const anyMissed = myStatus === "missed" || friendStatus === "missed";
      const isMilestone =
        dayNumber === 7 ||
        dayNumber === 14 ||
        dayNumber === 21 ||
        dayNumber === 30 ||
        dayNumber === challenge.duration_days;

      days.push({
        iso,
        dayNumber,
        myDone,
        friendDone,
        anyMissed,
        isMilestone,
        myCheckin: myMap.get(iso) || null,
        friendCheckin: canSeeFriendCheckins ? friendMap.get(iso) || null : null,
      });
    }
    return days;
  }, [challenge, checkins, myId, friendId, friendPrivacy]);

  const selectedDayInfo =
    calendarDays.find((d) => d.iso === selectedDay) || calendarDays[0] || null;
  const canSeeFriendCheckins = friendPrivacy?.share_checkins ?? true;

  return (
    <div className="space-y-4">
      {/* Daily Activity Comparison Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <GitCompare className="h-4 w-4 text-violet-400" />
                Daily Activity Comparison
              </CardTitle>
              <CardDescription className="text-xs">
                Verified activity side-by-side (strictly enforces privacy sharing toggles).
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1 rounded-md border border-border bg-secondary/40 p-1">
              {(
                [
                  { id: "today", label: "Today" },
                  { id: "week", label: "This Week" },
                  { id: "month", label: "This Month" },
                  { id: "challenge", label: "Entire Challenge" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTimeframe(tab.id)}
                  className={cn(
                    "rounded px-2.5 py-1 text-[11px] font-medium transition-colors",
                    timeframe === tab.id
                      ? "bg-violet-600 text-white"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-hidden rounded-md border border-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-secondary/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3.5 py-2.5">Activity</th>
                  <th className="px-3.5 py-2.5 text-violet-300">
                    {myProfile?.display_name || "My Progress"}
                  </th>
                  <th className="px-3.5 py-2.5 text-sky-300">
                    {friendProfile?.display_name || "Friend Progress"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {comparisonRows.map((row) => (
                  <tr key={row.label} className="hover:bg-secondary/20">
                    <td className="px-3.5 py-2.5 font-medium">{row.label}</td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums">{row.myValue}</td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums">
                      {row.friendValue === "Private" ? (
                        <span className="inline-flex items-center gap-1 text-muted-foreground">
                          <Lock className="h-3 w-3" /> Private
                        </span>
                      ) : (
                        row.friendValue
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Shared Challenge Calendar */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <CalendarDays className="h-4 w-4 text-violet-400" />
                Shared Challenge Calendar
              </CardTitle>
              <CardDescription className="text-xs">
                Click any day to inspect completion status &amp; milestone checkpoints.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[10px]">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Both
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-violet-500" /> You
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> Friend
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/80" /> Missed
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-10">
            {calendarDays.map((d) => {
              let tileClass = "border-border bg-secondary/30 text-muted-foreground";
              if (d.myDone && d.friendDone) {
                tileClass = "border-emerald-400/60 bg-emerald-500/25 text-emerald-100";
              } else if (d.myDone) {
                tileClass = "border-violet-400/60 bg-violet-500/25 text-violet-100";
              } else if (d.friendDone) {
                tileClass = "border-sky-400/60 bg-sky-500/25 text-sky-100";
              } else if (d.anyMissed) {
                tileClass = "border-rose-400/50 bg-rose-500/15 text-rose-200";
              }

              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setSelectedDay(d.iso)}
                  className={cn(
                    "relative flex h-11 flex-col items-center justify-center rounded-md border text-[11px] font-mono transition-all",
                    tileClass,
                    selectedDay === d.iso && "ring-2 ring-violet-400"
                  )}
                >
                  <span>D{d.dayNumber}</span>
                  {d.isMilestone && (
                    <Star className="mt-0.5 h-2.5 w-2.5 text-amber-300" />
                  )}
                </button>
              );
            })}
          </div>

          {selectedDayInfo && (
            <div className="rounded-md border border-border bg-secondary/30 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                <span className="font-mono font-semibold">
                  Day {selectedDayInfo.dayNumber} · {selectedDayInfo.iso}
                </span>
                {selectedDayInfo.isMilestone && (
                  <Badge className="bg-amber-500/20 text-amber-200 border border-amber-400/40 text-[10px]">
                    Challenge Milestone Day
                  </Badge>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded border border-border bg-background/40 p-2.5">
                  <p className="font-semibold text-violet-300">
                    {myProfile?.display_name || "You"}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    Status:{" "}
                    <span className="font-mono text-foreground">
                      {selectedDayInfo.myCheckin?.status.replace("_", " ") || "not submitted"}
                    </span>
                  </p>
                </div>
                <div className="rounded border border-border bg-background/40 p-2.5">
                  <p className="font-semibold text-sky-300">
                    {friendProfile?.display_name || "Friend"}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    Status:{" "}
                    <span className="font-mono text-foreground">
                      {!canSeeFriendCheckins
                        ? "Private"
                        : selectedDayInfo.friendCheckin?.status.replace("_", " ") ||
                          "not submitted"}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
