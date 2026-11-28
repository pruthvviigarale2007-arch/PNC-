import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { format, parseISO, subMonths } from "date-fns";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Info,
  Landmark,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import {
  Area,
  AreaChart,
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
import {
  calculateCashFlowSummary,
  evaluateBudgetsForMonth,
  filterTransactionsByRange,
  formatINR,
  generateSmartFinancialInsights,
  resolveFinanceDateRange,
  sumAmounts,
  type FinanceDatePreset,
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
import type {
  FinanceAccount,
  FinanceAccountType,
  FinanceBudget,
  FinanceSavingsTransaction,
  FinanceSubscription,
  FinanceTransaction,
} from "@/types/database";
import { cn } from "@/lib/utils";

const PRESETS: { id: FinanceDatePreset; label: string }[] = [
  { id: "this_week", label: "This week" },
  { id: "this_month", label: "This month" },
  { id: "last_month", label: "Last month" },
  { id: "last_3_months", label: "Last 3 months" },
  { id: "custom", label: "Custom" },
];

export function FinanceDashboardPage() {
  const { user } = useAuth();
  const currentMonth = format(new Date(), "yyyy-MM");

  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [budgets, setBudgets] = useState<FinanceBudget[]>([]);
  const [savingsTx, setSavingsTx] = useState<FinanceSavingsTransaction[]>([]);
  const [subscriptions, setSubscriptions] = useState<FinanceSubscription[]>([]);

  const [preset, setPreset] = useState<FinanceDatePreset>("this_month");
  const [customStart, setCustomStart] = useState(
    format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), "yyyy-MM-dd")
  );
  const [customEnd, setCustomEnd] = useState(format(new Date(), "yyyy-MM-dd"));

  // Account modal
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<FinanceAccountType>("bank");
  const [accBalance, setAccBalance] = useState("0");
  const [savingAccount, setSavingAccount] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [aRes, tRes, bRes, stRes, subRes] = await Promise.all([
      supabase.from("finance_accounts").select("*").eq("user_id", user.id),
      supabase
        .from("finance_transactions")
        .select("*")
        .eq("user_id", user.id)
        .order("transaction_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("finance_budgets").select("*").eq("user_id", user.id),
      supabase.from("finance_savings_transactions").select("*").eq("user_id", user.id),
      supabase.from("finance_subscriptions").select("*").eq("user_id", user.id),
    ]);

    setAccounts((aRes.data || []) as FinanceAccount[]);
    setTransactions((tRes.data || []) as FinanceTransaction[]);
    setBudgets((bRes.data || []) as FinanceBudget[]);
    setSavingsTx((stRes.data || []) as FinanceSavingsTransaction[]);
    setSubscriptions((subRes.data || []) as FinanceSubscription[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const range = useMemo(
    () => resolveFinanceDateRange(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const periodTransactions = useMemo(
    () => filterTransactionsByRange(transactions, range.startISO, range.endISO),
    [transactions, range]
  );

  const periodSavingsTx = useMemo(
    () =>
      savingsTx.filter(
        (s) =>
          s.transaction_date >= range.startISO &&
          s.transaction_date <= range.endISO
      ),
    [savingsTx, range]
  );

  const summary = useMemo(
    () =>
      calculateCashFlowSummary(
        periodTransactions,
        periodSavingsTx,
        transactions,
        accounts
      ),
    [periodTransactions, periodSavingsTx, transactions, accounts]
  );

  const budgetEval = useMemo(
    () => evaluateBudgetsForMonth(budgets, transactions, currentMonth),
    [budgets, transactions, currentMonth]
  );

  const monthlyComparisonData = useMemo(() => {
    const rows = [];
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(new Date(), i);
      const ym = format(d, "yyyy-MM");
      const mTx = transactions.filter((t) => t.transaction_date.slice(0, 7) === ym);
      const income = sumAmounts(
        mTx.filter((t) => t.transaction_type === "income").map((t) => t.amount)
      );
      const expense = sumAmounts(
        mTx.filter((t) => t.transaction_type === "expense").map((t) => t.amount)
      );
      rows.push({
        month: format(d, "MMM"),
        income,
        expense,
      });
    }
    return rows;
  }, [transactions]);

  const categoryBreakdownData = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of periodTransactions) {
      if (t.transaction_type !== "expense") continue;
      map.set(t.category, sumAmounts([map.get(t.category) || 0, t.amount]));
    }
    return Array.from(map.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [periodTransactions]);

  const insights = useMemo(
    () =>
      generateSmartFinancialInsights({
        transactions,
        budgets,
        savingsTransactions: savingsTx,
        subscriptions,
      }),
    [transactions, budgets, savingsTx, subscriptions]
  );

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !accName.trim()) return;
    const bal = Math.max(0, Number(accBalance) || 0);
    setSavingAccount(true);
    const { data, error } = await supabase
      .from("finance_accounts")
      .insert({
        user_id: user.id,
        name: accName.trim(),
        account_type: accType,
        currency: "INR",
        opening_balance: bal,
      })
      .select("*")
      .single();
    setSavingAccount(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setAccounts((prev) => [...prev, data as FinanceAccount]);
    setAccName("");
    setAccBalance("0");
    toast.success("Account added.");
  };

  const handleDeleteAccount = async (id: string) => {
    const { error } = await supabase.from("finance_accounts").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setAccounts((prev) => prev.filter((a) => a.id !== id));
    toast.success("Account removed.");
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
        title="PNC Finance"
        description="Track income, expenses, budgets, savings goals, and cash flow in INR (₹)."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setAccountModalOpen(true)}>
              <Landmark className="h-3.5 w-3.5" /> Accounts ({accounts.length})
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/finance/income">+ Income</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/finance/expenses">+ Expense</Link>
            </Button>
          </>
        }
      />

      {/* Date Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={cn(
                "rounded border px-2.5 py-1 text-xs font-medium transition-colors",
                preset === p.id
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        {preset === "custom" ? (
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="h-8 w-36 text-xs"
            />
            <span className="text-xs text-muted-foreground">to</span>
            <Input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="h-8 w-36 text-xs"
            />
          </div>
        ) : (
          <span className="font-mono text-[11px] text-muted-foreground">
            {range.startISO} → {range.endISO}
          </span>
        )}
      </div>

      {/* Unified Financial Metric Strip */}
      <div className="surface-card grid divide-y divide-border rounded-md border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-6">
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Total Income</p>
          <p className="mt-1 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
            {formatINR(summary.totalIncome)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Total Expenses</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
            {formatINR(summary.totalExpenses)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Remaining Balance</p>
          <p
            className={cn(
              "mt-1 font-mono text-lg font-semibold tabular-nums",
              summary.netCashFlow < 0 ? "text-destructive" : "text-foreground"
            )}
          >
            {formatINR(summary.netCashFlow)}
          </p>
          <p className="mt-0.5 text-[10px] text-muted-foreground">Period cash flow</p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Total Savings</p>
          <p className="mt-1 font-mono text-lg font-semibold text-primary tabular-nums">
            {formatINR(summary.netSavingsAllocated)}
          </p>
          <p className="mt-0.5 text-[10px] text-muted-foreground">Goal deposits</p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Monthly Budget</p>
          {budgetEval.overall ? (
            <>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
                {budgetEval.overall.utilizationPct}%
              </p>
              <Progress value={budgetEval.overall.utilizationPct} className="mt-1.5 h-1" />
            </>
          ) : (
            <Link
              to="/finance/budgets"
              className="mt-2 block text-xs text-primary hover:underline"
            >
              Set budget →
            </Link>
          )}
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Savings Rate</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
            {summary.savingsRate}%
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
            Est. bal {formatINR(summary.estimatedAccountBalances)}
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Income vs Expense (6 Months)</CardTitle>
            <CardDescription>Recorded monthly cash flow comparison</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <Tooltip
                  formatter={(v: number) => formatINR(v)}
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="income" name="Income" fill="#10b981" radius={[3, 3, 0, 0]} />
                <Bar dataKey="expense" name="Expenses" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Monthly Spending Trend</CardTitle>
            <CardDescription>6-month expense trajectory</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <Tooltip
                  formatter={(v: number) => formatINR(v)}
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  name="Spending"
                  stroke="hsl(var(--primary))"
                  fill="hsl(var(--primary) / 0.2)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Category Breakdown + Smart Insights + Recent Transactions */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Expense Breakdown</CardTitle>
            <CardDescription>Selected period by category</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {categoryBreakdownData.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No expenses recorded in this period.
              </p>
            ) : (
              categoryBreakdownData.slice(0, 6).map((item) => {
                const pct =
                  summary.totalExpenses > 0
                    ? Math.round((item.amount / summary.totalExpenses) * 100)
                    : 0;
                return (
                  <div key={item.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{item.category}</span>
                      <span className="font-mono text-muted-foreground">
                        {formatINR(item.amount)} ({pct}%)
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
            <CardTitle>Smart Financial Insights</CardTitle>
            <CardDescription>Rule-based observations from your records</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {insights.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Add transactions and budgets to see spending insights.
              </p>
            ) : (
              insights.map((ins) => (
                <div
                  key={ins.id}
                  className="flex items-start gap-2.5 rounded border border-border bg-background/50 p-2.5 text-xs"
                >
                  {ins.severity === "warning" ? (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  ) : ins.severity === "positive" ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  )}
                  <span className="text-foreground/90">{ins.message}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Recent Transactions</CardTitle>
              <CardDescription>Latest recorded entries</CardDescription>
            </div>
            <Link
              to="/finance/expenses"
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              View all →
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-border p-0">
            {periodTransactions.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground">
                No transactions recorded in this date range.
              </p>
            ) : (
              periodTransactions.slice(0, 6).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between px-4 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {t.transaction_type === "income" ? (
                      <ArrowDownRight className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-medium">{t.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.category} · {t.payment_method}
                      </p>
                    </div>
                  </div>
                  <div className="ml-2 shrink-0 text-right font-mono">
                    <p
                      className={cn(
                        t.transaction_type === "income"
                          ? "text-emerald-400"
                          : "text-foreground"
                      )}
                    >
                      {t.transaction_type === "income" ? "+" : "-"}
                      {formatINR(Number(t.amount))}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {format(parseISO(t.transaction_date), "MMM d")}
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Accounts Modal */}
      <Dialog open={accountModalOpen} onOpenChange={setAccountModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manual Accounts & Opening Balances</DialogTitle>
            <DialogDescription>
              Track estimated balances from opening balances + recorded cash flow. PNC never requests bank passwords, card PINs, or UPI PINs.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {accounts.length > 0 && (
              <div className="divide-y divide-border rounded-md border border-border">
                {accounts.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium">{a.name}</p>
                      <Badge variant="outline" className="mt-0.5 capitalize">
                        {a.account_type.replace("_", " ")}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 font-mono">
                      <span>{formatINR(Number(a.opening_balance))}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => handleDeleteAccount(a.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleSaveAccount} className="space-y-3 border-t border-border pt-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Account Name</Label>
                  <Input
                    value={accName}
                    onChange={(e) => setAccName(e.target.value)}
                    placeholder="Primary Savings / Cash Wallet"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Type</Label>
                  <Select
                    value={accType}
                    onValueChange={(v) => setAccType(v as FinanceAccountType)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bank">Bank</SelectItem>
                      <SelectItem value="upi">UPI</SelectItem>
                      <SelectItem value="cash">Cash</SelectItem>
                      <SelectItem value="credit_card">Credit Card</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Opening Balance (INR ₹)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={accBalance}
                  onChange={(e) => setAccBalance(e.target.value)}
                />
              </div>
              <DialogFooter>
                <Button type="submit" size="sm" disabled={savingAccount}>
                  {savingAccount ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" /> Add Account
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
