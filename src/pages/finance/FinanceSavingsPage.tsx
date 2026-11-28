import { useCallback, useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Edit2,
  Info,
  Loader2,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { toISODate } from "@/lib/date";
import { formatINR, isValidISODate, subtractAmounts, sumAmounts } from "@/lib/finance";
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
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import type {
  FinanceSavingsGoal,
  FinanceSavingsTransaction,
} from "@/types/database";
import { cn } from "@/lib/utils";

export function FinanceSavingsPage() {
  const { user } = useAuth();
  const todayISO = toISODate();

  const [loading, setLoading] = useState(true);
  const [goals, setGoals] = useState<FinanceSavingsGoal[]>([]);
  const [history, setHistory] = useState<FinanceSavingsTransaction[]>([]);

  // Goal dialog
  const [goalOpen, setGoalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<FinanceSavingsGoal | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [deadline, setDeadline] = useState("");

  // Deposit / Withdrawal dialog
  const [txGoal, setTxGoal] = useState<FinanceSavingsGoal | null>(null);
  const [txType, setTxType] = useState<"deposit" | "withdrawal">("deposit");
  const [txAmount, setTxAmount] = useState("");
  const [txDate, setTxDate] = useState(todayISO);
  const [txNotes, setTxNotes] = useState("");
  const [savingTx, setSavingTx] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [gRes, hRes] = await Promise.all([
      supabase
        .from("finance_savings_goals")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("finance_savings_transactions")
        .select("*")
        .eq("user_id", user.id)
        .order("transaction_date", { ascending: false })
        .order("created_at", { ascending: false }),
    ]);

    setGoals((gRes.data || []) as FinanceSavingsGoal[]);
    setHistory((hRes.data || []) as FinanceSavingsTransaction[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingGoal(null);
    setTitle("");
    setDescription("");
    setTargetAmount("");
    setDeadline("");
    setGoalOpen(true);
  };

  const openEdit = (g: FinanceSavingsGoal) => {
    setEditingGoal(g);
    setTitle(g.title);
    setDescription(g.description || "");
    setTargetAmount(String(g.target_amount));
    setDeadline(g.deadline || "");
    setGoalOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || savingGoal) return;
    const tVal = Number(targetAmount);
    if (!title.trim()) {
      toast.error("Goal title is required.");
      return;
    }
    if (!Number.isFinite(tVal) || tVal <= 0) {
      toast.error("Target amount must be greater than ₹0.");
      return;
    }
    if (deadline && !isValidISODate(deadline)) {
      toast.error("Invalid deadline date.");
      return;
    }

    setSavingGoal(true);
    const roundedTarget = Math.round(tVal * 100) / 100;
    const currentAmt = editingGoal ? Number(editingGoal.current_amount) : 0;
    const payload = {
      user_id: user.id,
      title: title.trim(),
      description: description.trim(),
      target_amount: roundedTarget,
      current_amount: currentAmt,
      deadline: deadline || null,
      currency: "INR",
      status: currentAmt >= roundedTarget ? ("completed" as const) : ("active" as const),
    };

    if (editingGoal) {
      const { data, error } = await supabase
        .from("finance_savings_goals")
        .update(payload)
        .eq("id", editingGoal.id)
        .select("*")
        .single();
      setSavingGoal(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setGoals((prev) =>
        prev.map((g) => (g.id === editingGoal.id ? (data as FinanceSavingsGoal) : g))
      );
      toast.success("Savings goal updated.");
    } else {
      const { data, error } = await supabase
        .from("finance_savings_goals")
        .insert(payload)
        .select("*")
        .single();
      setSavingGoal(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setGoals((prev) => [data as FinanceSavingsGoal, ...prev]);
      toast.success("Savings goal created.");
    }

    setGoalOpen(false);
  };

  const handleDeleteGoal = async (g: FinanceSavingsGoal) => {
    const { error } = await supabase
      .from("finance_savings_goals")
      .delete()
      .eq("id", g.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setGoals((prev) => prev.filter((x) => x.id !== g.id));
    setHistory((prev) => prev.filter((h) => h.goal_id !== g.id));
    toast.success("Savings goal deleted.");
  };

  const openMovement = (g: FinanceSavingsGoal, type: "deposit" | "withdrawal") => {
    setTxGoal(g);
    setTxType(type);
    setTxAmount("");
    setTxDate(todayISO);
    setTxNotes("");
  };

  const handleSaveMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !txGoal || savingTx) return;

    const amt = Math.round((Number(txAmount) || 0) * 100) / 100;
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Amount must be greater than ₹0.");
      return;
    }
    if (!isValidISODate(txDate)) {
      toast.error("Invalid date.");
      return;
    }
    if (txType === "withdrawal" && amt > Number(txGoal.current_amount)) {
      toast.error("Withdrawal cannot exceed the current saved amount in this goal.");
      return;
    }

    const nextAmount =
      txType === "deposit"
        ? sumAmounts([txGoal.current_amount, amt])
        : Math.max(0, subtractAmounts(Number(txGoal.current_amount), amt));

    setSavingTx(true);
    const { data: txRow, error: txErr } = await supabase
      .from("finance_savings_transactions")
      .insert({
        user_id: user.id,
        goal_id: txGoal.id,
        entry_type: txType,
        amount: amt,
        transaction_date: txDate,
        notes: txNotes.trim(),
      })
      .select("*")
      .single();

    if (txErr) {
      setSavingTx(false);
      toast.error(txErr.message);
      return;
    }

    const { data: updatedGoal, error: gErr } = await supabase
      .from("finance_savings_goals")
      .update({
        current_amount: nextAmount,
        status:
          nextAmount >= Number(txGoal.target_amount) ? "completed" : "active",
      })
      .eq("id", txGoal.id)
      .select("*")
      .single();

    setSavingTx(false);
    if (gErr) {
      toast.error(gErr.message);
      return;
    }

    setHistory((prev) => [txRow as FinanceSavingsTransaction, ...prev]);
    setGoals((prev) =>
      prev.map((g) => (g.id === txGoal.id ? (updatedGoal as FinanceSavingsGoal) : g))
    );
    setTxGoal(null);
    toast.success(
      txType === "deposit"
        ? `Deposited ${formatINR(amt)} to ${txGoal.title}.`
        : `Withdrew ${formatINR(amt)} from ${txGoal.title}.`
    );
  };

  const totals = useMemo(() => {
    const saved = sumAmounts(goals.map((g) => g.current_amount));
    const target = sumAmounts(goals.map((g) => g.target_amount));
    const pct = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
    return { saved, target, pct };
  }, [goals]);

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
        title="Savings Goals"
        description="Allocate funds toward laptops, emergency funds, travel, education, and investment capital."
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> New Savings Goal
          </Button>
        }
      />

      <div className="flex items-start gap-2.5 rounded-md border border-border bg-card/70 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <span>
          Savings goal deposits track your target allocations independently and do not modify your estimated bank account balance unless you also record a corresponding cash-flow transaction.
        </span>
      </div>

      {/* Summary Strip */}
      <div className="surface-card grid divide-y divide-border rounded-md border border-border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Total Allocated</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-primary tabular-nums">
            {formatINR(totals.saved)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Combined Targets</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {formatINR(totals.target)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Overall Progress</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{totals.pct}%</p>
        </div>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No savings goals yet"
          description="Create a target like Emergency Fund, Laptop, or Education and track every deposit."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Create Savings Goal
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {goals.map((goal) => {
            const pct =
              Number(goal.target_amount) > 0
                ? Math.min(
                    100,
                    Math.round(
                      (Number(goal.current_amount) / Number(goal.target_amount)) * 100
                    )
                  )
                : 0;
            const remaining = Math.max(
              0,
              subtractAmounts(Number(goal.target_amount), Number(goal.current_amount))
            );
            return (
              <Card key={goal.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-base">{goal.title}</CardTitle>
                        <Badge variant={goal.status === "completed" ? "success" : "default"}>
                          {pct}%
                        </Badge>
                      </div>
                      {goal.description && (
                        <CardDescription className="mt-1">{goal.description}</CardDescription>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => openEdit(goal)}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => handleDeleteGoal(goal)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-baseline justify-between font-mono text-xs">
                    <span>
                      <strong className="text-sm text-foreground">
                        {formatINR(Number(goal.current_amount))}
                      </strong>{" "}
                      / {formatINR(Number(goal.target_amount))}
                    </span>
                    <span className="text-muted-foreground">
                      {remaining > 0 ? `${formatINR(remaining)} left` : "Target reached"}
                    </span>
                  </div>
                  <Progress value={pct} />
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {goal.deadline ? `Deadline: ${goal.deadline}` : "No deadline"}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => openMovement(goal, "withdrawal")}
                      >
                        Withdraw
                      </Button>
                      <Button
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => openMovement(goal, "deposit")}
                      >
                        + Deposit
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Savings History */}
      <Card>
        <CardHeader>
          <CardTitle>Savings History</CardTitle>
          <CardDescription>Recorded deposits and withdrawals</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border p-0">
          {history.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              No savings deposits or withdrawals recorded yet.
            </p>
          ) : (
            history.slice(0, 25).map((item) => {
              const goal = goals.find((g) => g.id === item.goal_id);
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between px-4 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    {item.entry_type === "deposit" ? (
                      <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <ArrowUpRight className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    <div>
                      <p className="font-medium">
                        {goal?.title || "Savings Goal"} ·{" "}
                        <span className="capitalize">{item.entry_type}</span>
                      </p>
                      {item.notes && (
                        <p className="text-[11px] text-muted-foreground">{item.notes}</p>
                      )}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <p
                      className={cn(
                        item.entry_type === "deposit"
                          ? "text-emerald-400"
                          : "text-amber-400"
                      )}
                    >
                      {item.entry_type === "deposit" ? "+" : "-"}
                      {formatINR(Number(item.amount))}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {format(parseISO(item.transaction_date), "MMM d, yyyy")}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Goal Dialog */}
      <Dialog open={goalOpen} onOpenChange={setGoalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingGoal ? "Edit Savings Goal" : "Create Savings Goal"}
            </DialogTitle>
            <DialogDescription>Set a clear target in INR (₹).</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveGoal} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Goal Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Emergency Fund / Laptop"
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Target Amount (₹)</Label>
                <Input
                  type="number"
                  min="1"
                  step="0.01"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  placeholder="100000"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Deadline (optional)</Label>
                <Input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setGoalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingGoal}>
                {savingGoal ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Goal"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deposit / Withdrawal Dialog */}
      <Dialog open={Boolean(txGoal)} onOpenChange={(o) => !o && setTxGoal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {txType === "deposit" ? "Record Deposit" : "Record Withdrawal"} —{" "}
              {txGoal?.title}
            </DialogTitle>
            <DialogDescription>
              Current balance: {formatINR(Number(txGoal?.current_amount || 0))}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveMovement} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Amount (₹)</Label>
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Notes (optional)</Label>
              <Input
                value={txNotes}
                onChange={(e) => setTxNotes(e.target.value)}
                placeholder="Monthly allocation"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTxGoal(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingTx}>
                {savingTx ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
