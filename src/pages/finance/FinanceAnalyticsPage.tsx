import { useCallback, useEffect, useMemo, useState } from "react";
import {
  eachDayOfInterval,
  format,
  parseISO,
  startOfWeek,
  subMonths,
} from "date-fns";
import { Loader2 } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { daysBetweenISO, toISODate } from "@/lib/date";
import {
  filterTransactionsByRange,
  formatINR,
  resolveFinanceDateRange,
  subtractAmounts,
  sumAmounts,
  type FinanceDatePreset,
} from "@/lib/finance";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  FinanceSavingsTransaction,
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

export function FinanceAnalyticsPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [savingsTx, setSavingsTx] = useState<FinanceSavingsTransaction[]>([]);

  const [preset, setPreset] = useState<FinanceDatePreset>("this_month");
  const [customStart, setCustomStart] = useState(
    format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), "yyyy-MM-dd")
  );
  const [customEnd, setCustomEnd] = useState(toISODate());

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [tRes, sRes] = await Promise.all([
      supabase
        .from("finance_transactions")
        .select("*")
        .eq("user_id", user.id)
        .order("transaction_date", { ascending: true }),
      supabase
        .from("finance_savings_transactions")
        .select("*")
        .eq("user_id", user.id)
        .order("transaction_date", { ascending: true }),
    ]);

    setTransactions((tRes.data || []) as FinanceTransaction[]);
    setSavingsTx((sRes.data || []) as FinanceSavingsTransaction[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const range = useMemo(
    () => resolveFinanceDateRange(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const periodTx = useMemo(
    () => filterTransactionsByRange(transactions, range.startISO, range.endISO),
    [transactions, range]
  );

  const metrics = useMemo(() => {
    const periodExpenses = periodTx.filter((t) => t.transaction_type === "expense");
    const totalExpense = sumAmounts(periodExpenses.map((e) => e.amount));
    const spanDays = Math.max(1, daysBetweenISO(range.startISO, range.endISO) + 1);
    const avgDailySpending = Math.round((totalExpense / spanDays) * 100) / 100;

    // Category breakdown
    const catMap = new Map<string, number>();
    for (const e of periodExpenses) {
      catMap.set(e.category, sumAmounts([catMap.get(e.category) || 0, e.amount]));
    }
    const categoryData = Array.from(catMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
    const highestCategory = categoryData[0] || null;

    // 6-month average & MoM comparison
    const thisMonth = format(new Date(), "yyyy-MM");
    const lastMonth = format(subMonths(new Date(), 1), "yyyy-MM");
    const thisMonthExp = sumAmounts(
      transactions
        .filter((t) => t.transaction_type === "expense" && t.transaction_date.slice(0, 7) === thisMonth)
        .map((t) => t.amount)
    );
    const lastMonthExp = sumAmounts(
      transactions
        .filter((t) => t.transaction_type === "expense" && t.transaction_date.slice(0, 7) === lastMonth)
        .map((t) => t.amount)
    );
    const momDeltaPct =
      lastMonthExp > 0
        ? Math.round(((thisMonthExp - lastMonthExp) / lastMonthExp) * 1000) / 10
        : 0;

    const monthsSet = new Set(
      transactions
        .filter((t) => t.transaction_type === "expense")
        .map((t) => t.transaction_date.slice(0, 7))
    );
    const allExpTotal = sumAmounts(
      transactions
        .filter((t) => t.transaction_type === "expense")
        .map((t) => t.amount)
    );
    const avgMonthlyExpense =
      monthsSet.size > 0 ? Math.round((allExpTotal / monthsSet.size) * 100) / 100 : 0;

    return {
      avgDailySpending,
      avgMonthlyExpense,
      highestCategory,
      momDeltaPct,
      thisMonthExp,
      lastMonthExp,
      categoryData,
    };
  }, [periodTx, transactions, range]);

  const dailyChartData = useMemo(() => {
    const start = parseISO(range.startISO);
    const end = parseISO(range.endISO);
    const days = eachDayOfInterval({ start, end });
    const byDate = new Map<string, number>();
    for (const t of periodTx) {
      if (t.transaction_type !== "expense") continue;
      byDate.set(
        t.transaction_date,
        sumAmounts([byDate.get(t.transaction_date) || 0, t.amount])
      );
    }
    return days.slice(-31).map((d) => {
      const iso = toISODate(d);
      return {
        day: format(d, "MMM d"),
        expense: byDate.get(iso) || 0,
      };
    });
  }, [periodTx, range]);

  const weeklyChartData = useMemo(() => {
    const byWeek = new Map<string, number>();
    for (const t of periodTx) {
      if (t.transaction_type !== "expense") continue;
      const wkStart = toISODate(
        startOfWeek(parseISO(t.transaction_date), { weekStartsOn: 1 })
      );
      byWeek.set(wkStart, sumAmounts([byWeek.get(wkStart) || 0, t.amount]));
    }
    return Array.from(byWeek.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([wk, expense]) => ({
        week: format(parseISO(wk), "MMM d"),
        expense,
      }));
  }, [periodTx]);

  const monthlySeries = useMemo(() => {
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
      const deposits = sumAmounts(
        savingsTx
          .filter((s) => s.entry_type === "deposit" && s.transaction_date.slice(0, 7) === ym)
          .map((s) => s.amount)
      );
      const withdrawals = sumAmounts(
        savingsTx
          .filter(
            (s) => s.entry_type === "withdrawal" && s.transaction_date.slice(0, 7) === ym
          )
          .map((s) => s.amount)
      );
      rows.push({
        month: format(d, "MMM yy"),
        income,
        expense,
        savings: Math.max(0, subtractAmounts(deposits, withdrawals)),
      });
    }
    return rows;
  }, [transactions, savingsTx]);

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
        title="Financial Analytics"
        description="Daily, weekly, and monthly spending analysis, category leaders, and savings trends."
      />

      {/* Date Filter */}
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

      {/* KPI Strip */}
      <div className="surface-card grid divide-y divide-border rounded-md border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Highest Spending Category
          </p>
          <p className="mt-1 truncate text-base font-semibold">
            {metrics.highestCategory ? metrics.highestCategory.category : "—"}
          </p>
          <p className="font-mono text-xs text-muted-foreground">
            {metrics.highestCategory ? formatINR(metrics.highestCategory.amount) : "₹0"}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Average Daily Spending
          </p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {formatINR(metrics.avgDailySpending)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Average Monthly Expenses
          </p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {formatINR(metrics.avgMonthlyExpense)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Month-to-Month Change
          </p>
          <p
            className={cn(
              "mt-1 font-mono text-xl font-semibold tabular-nums",
              metrics.momDeltaPct > 0
                ? "text-amber-400"
                : metrics.momDeltaPct < 0
                  ? "text-emerald-400"
                  : "text-foreground"
            )}
          >
            {metrics.momDeltaPct > 0 ? `+${metrics.momDeltaPct}%` : `${metrics.momDeltaPct}%`}
          </p>
          <p className="font-mono text-[10px] text-muted-foreground">
            vs {formatINR(metrics.lastMonthExp)} last mo
          </p>
        </div>
      </div>

      {/* Daily / Weekly / Monthly Expense Charts */}
      <Card>
        <CardHeader>
          <CardTitle>Expense Cadence</CardTitle>
          <CardDescription>Switch between daily, weekly, and monthly expense views</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="daily">
            <TabsList>
              <TabsTrigger value="daily">Daily Expenses</TabsTrigger>
              <TabsTrigger value="weekly">Weekly Expenses</TabsTrigger>
              <TabsTrigger value="monthly">Monthly Expenses</TabsTrigger>
            </TabsList>

            <TabsContent value="daily" className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                  <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <Tooltip
                    formatter={(v: number) => formatINR(v)}
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="expense" name="Spent" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </TabsContent>

            <TabsContent value="weekly" className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="week" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <Tooltip
                    formatter={(v: number) => formatINR(v)}
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="expense" name="Weekly Spent" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </TabsContent>

            <TabsContent value="monthly" className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlySeries}>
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
                    name="Monthly Spent"
                    stroke="hsl(var(--primary))"
                    fill="hsl(var(--primary) / 0.2)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Category Breakdown + Income vs Expense + Savings Trend */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Category Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.categoryData.slice(0, 8)} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis type="number" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis
                  dataKey="category"
                  type="category"
                  width={90}
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                />
                <Tooltip
                  formatter={(v: number) => formatINR(v)}
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="amount" fill="hsl(var(--primary))" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Income vs Expense</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                <Tooltip
                  formatter={(v: number) => formatINR(v)}
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="income" name="Income" fill="#10b981" />
                <Bar dataKey="expense" name="Expense" fill="hsl(var(--primary))" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Savings Trend</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                <Tooltip
                  formatter={(v: number) => formatINR(v)}
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    fontSize: "12px",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="savings"
                  name="Net Savings"
                  stroke="#10b981"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
