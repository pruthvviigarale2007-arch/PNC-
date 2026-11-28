import { useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Search,
  Send,
  Swords,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { DuoFriendship, DuoPublicProfile } from "@/types/database";
import {
  cancelOrRemoveFriendship,
  connectByInviteCode,
  respondToFriendRequest,
  searchDuoUsersByUsername,
  sendFriendRequest,
  updatePncUsername,
} from "@/lib/duo";
import { AchievementLevelBadge } from "@/components/profile/AchievementLevelBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface DuoFriendsPanelProps {
  currentUserId: string;
  currentDisplayName: string;
  myPublicProfile: DuoPublicProfile | null;
  friendships: DuoFriendship[];
  profilesMap: Record<string, DuoPublicProfile>;
  onRefresh: () => Promise<void>;
  onInviteFriendToChallenge: (partnerId: string) => void;
}

export function DuoFriendsPanel({
  currentUserId,
  currentDisplayName,
  myPublicProfile,
  friendships,
  profilesMap,
  onRefresh,
  onInviteFriendToChallenge,
}: DuoFriendsPanelProps) {
  const [usernameInput, setUsernameInput] = useState(
    myPublicProfile?.pnc_username || ""
  );
  const [savingUsername, setSavingUsername] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<DuoPublicProfile[]>([]);
  const [searching, setSearching] = useState(false);

  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const acceptedFriends = friendships.filter((f) => f.status === "accepted");
  const incomingRequests = friendships.filter(
    (f) => f.status === "pending" && f.recipient_id === currentUserId
  );
  const outgoingRequests = friendships.filter(
    (f) => f.status === "pending" && f.requester_id === currentUserId
  );

  const handleCopyInviteCode = async () => {
    if (!myPublicProfile?.invite_code) return;
    try {
      await navigator.clipboard.writeText(myPublicProfile.invite_code);
      toast.success(`Copied invite code: ${myPublicProfile.invite_code}`);
    } catch {
      toast.info(`Your invite code: ${myPublicProfile.invite_code}`);
    }
  };

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUsername(true);
    const { error } = await updatePncUsername(currentUserId, usernameInput);
    setSavingUsername(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success("PNC username updated.");
    await onRefresh();
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    const results = await searchDuoUsersByUsername(searchQuery, currentUserId);
    setSearchResults(results);
    setSearching(false);
  };

  const handleSendRequest = async (recipientId: string) => {
    setBusyAction(recipientId);
    const { error } = await sendFriendRequest({
      requesterId: currentUserId,
      requesterName: currentDisplayName,
      recipientId,
    });
    setBusyAction(null);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success("Friend request sent!");
    await onRefresh();
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction("redeem");
    const { error } = await connectByInviteCode({
      code: inviteCodeInput,
      requesterId: currentUserId,
      requesterName: currentDisplayName,
    });
    setBusyAction(null);
    if (error) {
      toast.error(error);
      return;
    }
    setInviteCodeInput("");
    toast.success("Friend request sent via invite code!");
    await onRefresh();
  };

  const handleRespond = async (f: DuoFriendship, accept: boolean) => {
    setBusyAction(f.id);
    const { error } = await respondToFriendRequest(
      f.id,
      currentUserId,
      f.requester_id,
      currentDisplayName,
      accept
    );
    setBusyAction(null);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success(accept ? "Friend connected!" : "Request declined.");
    await onRefresh();
  };

  const handleCancelOrRemove = async (
    f: DuoFriendship,
    mode: "cancel" | "remove"
  ) => {
    setBusyAction(f.id);
    const { error } = await cancelOrRemoveFriendship(f.id, mode);
    setBusyAction(null);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success(mode === "cancel" ? "Request cancelled." : "Friend removed.");
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      {/* Your Duo Identity & Invite Code */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-violet-500/25 bg-card/80">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Your Duo Identity</CardTitle>
            <CardDescription className="text-xs">
              Share your username or invitation code so friends can connect their independent PNC account.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={handleSaveUsername} className="flex gap-2">
              <div className="flex-1 space-y-1">
                <Label htmlFor="pnc-username" className="text-[11px] text-muted-foreground">
                  PNC Username
                </Label>
                <Input
                  id="pnc-username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="e.g. alex.builds"
                  className="h-8 font-mono text-xs"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={savingUsername}
                className="mt-5 h-8"
              >
                {savingUsername ? "Saving..." : "Save"}
              </Button>
            </form>

            <div className="flex items-center justify-between rounded-md border border-violet-500/30 bg-violet-500/10 px-3 py-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-3.5 w-3.5 text-violet-400" />
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Unique Invitation Code
                  </p>
                  <p className="font-mono text-sm font-semibold text-violet-300">
                    {myPublicProfile?.invite_code || "—"}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleCopyInviteCode}
                className="h-7 text-xs text-violet-200 hover:bg-violet-500/20"
              >
                <Copy className="mr-1.5 h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Connect via Username or Invite Code */}
        <Card className="border-violet-500/25 bg-card/80">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Connect a Friend</CardTitle>
            <CardDescription className="text-xs">
              Search by PNC username or enter a friend&apos;s invite code.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={handleRedeemCode} className="flex gap-2">
              <Input
                value={inviteCodeInput}
                onChange={(e) => setInviteCodeInput(e.target.value)}
                placeholder="Enter code (e.g. PNC-A1B2C3)"
                className="h-8 font-mono text-xs uppercase"
              />
              <Button
                type="submit"
                size="sm"
                disabled={busyAction === "redeem"}
                className="h-8 bg-violet-600 text-white hover:bg-violet-500"
              >
                <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                Connect
              </Button>
            </form>

            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search PNC username..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Button type="submit" size="sm" variant="secondary" disabled={searching} className="h-8">
                {searching ? "..." : "Search"}
              </Button>
            </form>

            {searchResults.length > 0 && (
              <div className="space-y-1.5 rounded-md border border-border bg-secondary/40 p-2">
                {searchResults.map((u) => (
                  <div
                    key={u.user_id}
                    className="flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {u.display_name}{" "}
                        <span className="font-mono text-[11px] text-violet-400">
                          @{u.pnc_username}
                        </span>
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyAction === u.user_id}
                      onClick={() => handleSendRequest(u.user_id)}
                      className="h-7 text-[11px]"
                    >
                      <Send className="mr-1 h-3 w-3" />
                      Add Friend
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Pending Requests */}
      {(incomingRequests.length > 0 || outgoingRequests.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {incomingRequests.length > 0 && (
            <Card className="border-amber-500/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Incoming Requests ({incomingRequests.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {incomingRequests.map((f) => {
                  const p = profilesMap[f.requester_id];
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-border bg-secondary/40 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">
                          {p?.display_name || "PNC Builder"}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          @{p?.pnc_username || f.requester_id.slice(0, 6)} · Pending
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          disabled={busyAction === f.id}
                          onClick={() => handleRespond(f, true)}
                          className="h-7 bg-emerald-600 px-2.5 text-[11px] text-white hover:bg-emerald-500"
                        >
                          <Check className="mr-1 h-3 w-3" />
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyAction === f.id}
                          onClick={() => handleRespond(f, false)}
                          className="h-7 px-2 text-[11px] text-rose-400 hover:bg-rose-500/10"
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}

          {outgoingRequests.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Sent Pending Requests ({outgoingRequests.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {outgoingRequests.map((f) => {
                  const p = profilesMap[f.recipient_id];
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-border bg-secondary/30 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">
                          {p?.display_name || "PNC User"}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          @{p?.pnc_username || f.recipient_id.slice(0, 6)} · Waiting acceptance
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyAction === f.id}
                        onClick={() => handleCancelOrRemove(f, "cancel")}
                        className="h-7 text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Cancel
                      </Button>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Connected Friends List */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <UserCheck className="h-4 w-4 text-violet-400" />
                Connected Friends ({acceptedFriends.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Active friendships unlock shared challenges, live progress comparison, and accountability.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {acceptedFriends.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              No connected friends yet. Share your invite code above or search a friend by username.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {acceptedFriends.map((f) => {
                const friendId =
                  f.requester_id === currentUserId ? f.recipient_id : f.requester_id;
                const fp = profilesMap[friendId];
                return (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-violet-500/25 bg-secondary/30 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-violet-500/40 bg-violet-500/15 font-semibold text-violet-200">
                        {fp?.avatar_url ? (
                          <img
                            src={fp.avatar_url}
                            alt={fp.display_name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          (fp?.display_name || "F")[0]?.toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-xs font-semibold">
                            {fp?.display_name || "PNC Friend"}
                          </p>
                          <Badge variant="outline" className="border-emerald-500/40 text-[10px] text-emerald-300">
                            Connected
                          </Badge>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            @{fp?.pnc_username || friendId.slice(0, 6)}
                          </span>
                          {fp?.achievement_level && (
                            <AchievementLevelBadge level={fp.achievement_level} size="sm" />
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="sm"
                        onClick={() => onInviteFriendToChallenge(friendId)}
                        className="h-7 bg-violet-600 px-2.5 text-[11px] text-white hover:bg-violet-500"
                      >
                        <Swords className="mr-1 h-3 w-3" />
                        Challenge
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyAction === f.id}
                        onClick={() => handleCancelOrRemove(f, "remove")}
                        title="Disconnect friend"
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-400"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
