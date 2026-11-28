import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  AlertTriangle,
  Edit2,
  Loader2,
  PiggyBank,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import {
  EXPENSE_CATEGORIES,
  MONTHLY_TOTAL_BUDGET_KEY,
  evaluateBudgetsForMonth,
  formatINR,
} from "@/lib/finance";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { FinanceBudget, FinanceTransaction } from "@/types/database";
import { cn } from "@/lib/utils";

export function FinanceBudgetsPage() {
  const { user } = useAuth();
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), "yyyy-MM"));
  const [loading, setLoading] = useState(true);
  const [budgets, setBudgets] = useState<FinanceBudget[]>([]);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [budgetCategory, setBudgetCategory] = useState<string>(MONTHLY_TOTAL_BUDGET_KEY);
  const [limitAmount, setLimitAmount] = useState("");
  const [notes, setNotes] = useState("");

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [bRes, tRes] = await Promise.all([
      supabase
        .from("finance_budgets")
        .select("*")
        .eq("user_id", user.id)
        .order("month", { ascending: false }),
      supabase
        .from("finance_transactions")
        .select("*")
        .eq("user_id", user.id)
        .eq("transaction_type", "expense"),
    ]);

    setBudgets((bRes.data || []) as FinanceBudget[]);
    setTransactions((tRes.data || []) as FinanceTransaction[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const evaluation = useMemo(
    () => evaluateBudgetsForMonth(budgets, transactions, selectedMonth),
    [budgets, transactions, selectedMonth]
  );

  const pastMonths = useMemo(() => {
    const months = Array.from(new Set(budgets.map((b) => b.month)))
      .filter((m) => m !== selectedMonth)
      .sort((a, b) => b.localeCompare(a));
    return months.map((m) => ({
      month: m,
      eval: evaluateBudgetsForMonth(budgets, transactions, m),
    }));
  }, [budgets, transactions, selectedMonth]);

  const openModal = (categoryPreset: string = MONTHLY_TOTAL_BUDGET_KEY, existing?: FinanceBudget) => {
    setBudgetCategory(categoryPreset);
    setLimitAmount(existing ? String(existing.limit_amount) : "");
    setNotes(existing?.notes || "");
    setDialogOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || saving) return;

    const num = Number(limitAmount);
    if (!Number.isFinite(num) || num < 0) {
      toast.error("Budget limit must be ₹0 or greater.");
      return;
    }

    setSaving(true);
    const { data, error } = await supabase
      .from("finance_budgets")
      .upsert(
        {
          user_id: user.id,
          month: selectedMonth,
          category: budgetCategory,
          limit_amount: Math.round(num * 100) / 100,
          currency: "INR",
          notes: notes.trim(),
        },
        { onConflict: "user_id,month,category" }
      )
      .select("*")
      .single();

    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }

    const saved = data as FinanceBudget;
    setBudgets((prev) => {
      const rest = prev.filter(
        (b) => !(b.month === saved.month && b.category === saved.category)
      );
      return [saved, ...rest];
    });
    setDialogOpen(false);
    toast.success("Budget saved.");
  };

  const handleDeleteBudget = async (id: string) => {
    const { error } = await supabase.from("finance_budgets").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setBudgets((prev) => prev.filter((b) => b.id !== id));
    toast.success("Budget deleted.");
  };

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
        title="Budget Management"
        description="Set monthly spending limits and category-wise budgets with real-time utilization tracking."
        actions={
          <>
            <Input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="h-8 w-40 text-xs"
            />
            <Button size="sm" onClick={() => openModal(EXPENSE_CATEGORIES[0])}>
              <Plus className="h-4 w-4" /> Set Budget
            </Button>
          </>
        }
      />

      <Tabs defaultValue="current">
        <TabsList>
          <TabsTrigger value="current">Active Month ({selectedMonth})</TabsTrigger>
          <TabsTrigger value="history">Budget History ({pastMonths.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="current" className="space-y-6">
          {/* Monthly Overall Spending Limit */}
          <Card className={cn(evaluation.overall?.isOverspent && "border-destructive/50")}>
            <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
              <div>
                <CardTitle>Monthly Spending Limit ({selectedMonth})</CardTitle>
                <CardDescription>
                  Tracks all expenses recorded in {selectedMonth}
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  openModal(MONTHLY_TOTAL_BUDGET_KEY, evaluation.overall?.budget)
                }
              >
                {evaluation.overall ? "Edit Limit" : "Set Limit"}
              </Button>
            </CardHeader>
            <CardContent>
              {evaluation.overall ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="font-mono text-xl font-semibold">
                      {formatINR(evaluation.overall.spent)}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        / {formatINR(Number(evaluation.overall.budget.limit_amount))}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {evaluation.overall.isOverspent ? (
                        <Badge variant="destructive" className="gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          Overspent by {formatINR(Math.abs(evaluation.overall.remaining))}
                        </Badge>
                      ) : (
                        <Badge variant="outline">
                          Remaining: {formatINR(evaluation.overall.remaining)}
                        </Badge>
                      )}
                      <span className="font-mono text-xs text-muted-foreground">
                        {evaluation.overall.utilizationPct}%
                      </span>
                    </div>
                  </div>
                  <Progress
                    value={Math.min(100, evaluation.overall.utilizationPct)}
                    className={cn(
                      "h-2",
                      evaluation.overall.isOverspent && "[&>div]:bg-destructive"
                    )}
                  />
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No monthly overall spending limit set for {selectedMonth} yet.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Category-wise Budgets */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-foreground">
                Category Budgets
              </h2>
              <span className="font-mono text-xs text-muted-foreground">
                {evaluation.categories.length} configured
              </span>
            </div>

            {evaluation.categories.length === 0 ? (
              <EmptyState
                icon={PiggyBank}
                title="No category budgets for this month"
                description="Assign spending limits to Food, Shopping, Bills, or any expense category."
                action={
                  <Button size="sm" onClick={() => openModal(EXPENSE_CATEGORIES[0])}>
                    <Plus className="h-4 w-4" /> Create Category Budget
                  </Button>
                }
              />
            ) : (
              <div className="surface-card divide-y divide-border rounded-md border border-border bg-card">
                {evaluation.categories.map((ev) => (
                  <div key={ev.budget.id} className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-medium">
                          {ev.budget.category}
                        </span>
                        {ev.isOverspent ? (
                          <Badge variant="destructive" className="gap-1">
                            <AlertTriangle className="h-3 w-3" /> Overspent
                          </Badge>
                        ) : ev.utilizationPct >= 80 ? (
                          <Badge variant="warning">Near limit</Badge>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs">
                          <strong>{formatINR(ev.spent)}</strong> /{" "}
                          {formatINR(Number(ev.budget.limit_amount))} ({ev.utilizationPct}%)
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => openModal(ev.budget.category, ev.budget)}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() => handleDeleteBudget(ev.budget.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <Progress
                      value={Math.min(100, ev.utilizationPct)}
                      className={cn(ev.isOverspent && "[&>div]:bg-destructive")}
                    />

                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>{ev.budget.notes || "Monthly category cap"}</span>
                      <span className="font-mono">
                        {ev.remaining >= 0
                          ? `${formatINR(ev.remaining)} remaining`
                          : `${formatINR(Math.abs(ev.remaining))} over`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          {pastMonths.length === 0 ? (
            <EmptyState
              icon={PiggyBank}
              title="No past budget history"
              description="Previous months with configured budgets will appear here."
            />
          ) : (
            pastMonths.map((pm) => (
              <Card key={pm.month}>
                <CardHeader className="pb-2">
                  <CardTitle>{pm.month}</CardTitle>
                  <CardDescription>
                    {pm.eval.overall
                      ? `Overall: ${formatINR(pm.eval.overall.spent)} / ${formatINR(
                          Number(pm.eval.overall.budget.limit_amount)
                        )} (${pm.eval.overall.utilizationPct}%)`
                      : `${pm.eval.categories.length} category budgets`}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {pm.eval.categories.map((c) => (
                    <div
                      key={c.budget.id}
                      className="flex items-center justify-between text-xs"
                    >
                      <span>{c.budget.category}</span>
                      <span className="font-mono text-muted-foreground">
                        {formatINR(c.spent)} / {formatINR(Number(c.budget.limit_amount))} (
                        {c.utilizationPct}%)
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Set / Edit Budget Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Configure Budget ({selectedMonth})</DialogTitle>
            <DialogDescription>
              Set an overall monthly cap or a category-specific spending limit.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveBudget} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Budget Scope</Label>
              <Select value={budgetCategory} onValueChange={setBudgetCategory}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={MONTHLY_TOTAL_BUDGET_KEY}>
                    Overall Monthly Spending Limit
                  </SelectItem>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="b-limit">Limit Amount (INR ₹)</Label>
              <Input
                id="b-limit"
                type="number"
                min="0"
                step="0.01"
                value={limitAmount}
                onChange={(e) => setLimitAmount(e.target.value)}
                placeholder="15000"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="b-notes">Notes (optional)</Label>
              <Input
                id="b-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Target monthly cap"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Budget"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
