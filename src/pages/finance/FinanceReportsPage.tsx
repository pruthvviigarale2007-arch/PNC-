import { useCallback, useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import {
  buildMonthlyFinanceReportCSV,
  calculateCashFlowSummary,
  evaluateBudgetsForMonth,
  formatINR,
  sumAmounts,
} from "@/lib/finance";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import type {
  FinanceAccount,
  FinanceBudget,
  FinanceSavingsTransaction,
  FinanceTransaction,
} from "@/types/database";
import { cn } from "@/lib/utils";

export function FinanceReportsPage() {
  const { user } = useAuth();
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), "yyyy-MM"));
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [budgets, setBudgets] = useState<FinanceBudget[]>([]);
  const [savingsTx, setSavingsTx] = useState<FinanceSavingsTransaction[]>([]);
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [tRes, bRes, sRes, aRes] = await Promise.all([
      supabase
        .from("finance_transactions")
        .select("*")
        .eq("user_id", user.id)
        .order("transaction_date", { ascending: false }),
      supabase.from("finance_budgets").select("*").eq("user_id", user.id),
      supabase.from("finance_savings_transactions").select("*").eq("user_id", user.id),
      supabase.from("finance_accounts").select("*").eq("user_id", user.id),
    ]);

    setTransactions((tRes.data || []) as FinanceTransaction[]);
    setBudgets((bRes.data || []) as FinanceBudget[]);
    setSavingsTx((sRes.data || []) as FinanceSavingsTransaction[]);
    setAccounts((aRes.data || []) as FinanceAccount[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.transaction_date.slice(0, 7) === selectedMonth),
    [transactions, selectedMonth]
  );

  const monthSavingsTx = useMemo(
    () => savingsTx.filter((s) => s.transaction_date.slice(0, 7) === selectedMonth),
    [savingsTx, selectedMonth]
  );

  const summary = useMemo(
    () =>
      calculateCashFlowSummary(
        monthTransactions,
        monthSavingsTx,
        transactions,
        accounts
      ),
    [monthTransactions, monthSavingsTx, transactions, accounts]
  );

  const budgetEval = useMemo(
    () => evaluateBudgetsForMonth(budgets, transactions, selectedMonth),
    [budgets, transactions, selectedMonth]
  );

  const topCategories = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of monthTransactions) {
      if (t.transaction_type !== "expense") continue;
      map.set(t.category, sumAmounts([map.get(t.category) || 0, t.amount]));
    }
    return Array.from(map.entries())
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total);
  }, [monthTransactions]);

  const largestTransactions = useMemo(
    () =>
      [...monthTransactions]
        .sort((a, b) => Number(b.amount) - Number(a.amount))
        .slice(0, 8),
    [monthTransactions]
  );

  const handleExportCSV = () => {
    const csv = buildMonthlyFinanceReportCSV({
      month: selectedMonth,
      summary,
      budgetOverall: budgetEval.overall,
      topCategories,
      transactions: monthTransactions,
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pnc-finance-report-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${selectedMonth} financial report CSV.`);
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
        title="Financial Reports"
        description="Monthly financial statements, category summaries, largest transactions, and CSV export."
        actions={
          <>
            <Input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="h-8 w-40 text-xs"
            />
            <Button size="sm" onClick={handleExportCSV}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </>
        }
      />

      {/* Statement Summary Strip */}
      <div className="surface-card grid divide-y divide-border rounded-md border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-5">
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Total Income</p>
          <p className="mt-1 font-mono text-xl font-semibold text-emerald-400">
            {formatINR(summary.totalIncome)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Total Expenses</p>
          <p className="mt-1 font-mono text-xl font-semibold">
            {formatINR(summary.totalExpenses)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Net Cash Flow</p>
          <p
            className={cn(
              "mt-1 font-mono text-xl font-semibold",
              summary.netCashFlow < 0 ? "text-destructive" : "text-foreground"
            )}
          >
            {formatINR(summary.netCashFlow)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Savings Rate</p>
          <p className="mt-1 font-mono text-xl font-semibold">{summary.savingsRate}%</p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Budget Utilization
          </p>
          <p className="mt-1 font-mono text-xl font-semibold">
            {budgetEval.overall ? `${budgetEval.overall.utilizationPct}%` : "No cap"}
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-primary" />
              Top Expense Categories ({selectedMonth})
            </CardTitle>
            <CardDescription>Ranked by total INR spent</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {topCategories.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No expenses recorded for {selectedMonth}.
              </p>
            ) : (
              topCategories.map((c) => {
                const pct =
                  summary.totalExpenses > 0
                    ? Math.round((c.total / summary.totalExpenses) * 100)
                    : 0;
                return (
                  <div key={c.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{c.category}</span>
                      <span className="font-mono text-muted-foreground">
                        {formatINR(c.total)} ({pct}%)
                      </span>
                    </div>
                    <Progress value={pct} className="h-1" />
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Largest Transactions ({selectedMonth})</CardTitle>
            <CardDescription>Highest value entries in the period</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border p-0">
            {largestTransactions.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground">
                No transactions recorded for {selectedMonth}.
              </p>
            ) : (
              largestTransactions.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between px-4 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{t.title}</span>
                      <Badge variant="outline">{t.category}</Badge>
                    </div>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {format(parseISO(t.transaction_date), "MMM d, yyyy")} ·{" "}
                      {t.payment_method}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "ml-2 shrink-0 font-mono font-semibold",
                      t.transaction_type === "income"
                        ? "text-emerald-400"
                        : "text-foreground"
                    )}
                  >
                    {t.transaction_type === "income" ? "+" : "-"}
                    {formatINR(Number(t.amount))}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
