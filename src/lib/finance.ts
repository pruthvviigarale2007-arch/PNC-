import {
  format,
  isValid,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  subMonths,
} from "date-fns";
import { toISODate } from "@/lib/date";
import type {
  FinanceAccount,
  FinanceBudget,
  FinancePaymentMethod,
  FinanceSavingsTransaction,
  FinanceSubscription,
  FinanceTransaction,
} from "@/types/database";

export const EXPENSE_CATEGORIES = [
  "Food",
  "Groceries",
  "Transportation",
  "Education",
  "Shopping",
  "Entertainment",
  "Health",
  "Fitness",
  "Bills",
  "Subscriptions",
  "Travel",
  "Personal",
  "Other",
] as const;

export const INCOME_CATEGORIES = [
  "Salary",
  "Freelancing",
  "Business income",
  "Pocket money",
  "Scholarships",
  "Other income",
] as const;

export const PAYMENT_METHODS: FinancePaymentMethod[] = [
  "Cash",
  "UPI",
  "Debit card",
  "Credit card",
  "Bank transfer",
  "Other",
];

export const MONTHLY_TOTAL_BUDGET_KEY = "__monthly_total__";

// ============================================================================
// DECIMAL-SAFE MONETARY HELPERS (Integer Paise)
// ============================================================================
export function toPaise(amount: number | string): number {
  const num = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function sumAmounts(amounts: Array<number | string>): number {
  const totalPaise = amounts.reduce<number>((acc, val) => acc + toPaise(val), 0);
  return fromPaise(totalPaise);
}

export function subtractAmounts(a: number, b: number): number {
  return fromPaise(toPaise(a) - toPaise(b));
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: Number.isInteger(safe) ? 0 : 2,
  }).format(safe);
}

export function isValidISODate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = parseISO(dateStr);
  return isValid(parsed) && format(parsed, "yyyy-MM-dd") === dateStr;
}

// ============================================================================
// DATE RANGE FILTERS
// ============================================================================
export type FinanceDatePreset =
  | "this_week"
  | "this_month"
  | "last_month"
  | "last_3_months"
  | "custom";

export function resolveFinanceDateRange(
  preset: FinanceDatePreset,
  customStart?: string,
  customEnd?: string,
  now: Date = new Date()
): { startISO: string; endISO: string } {
  switch (preset) {
    case "this_week":
      return {
        startISO: toISODate(startOfWeek(now, { weekStartsOn: 1 })),
        endISO: toISODate(endOfWeek(now, { weekStartsOn: 1 })),
      };
    case "last_month": {
      const prev = subMonths(now, 1);
      return {
        startISO: toISODate(startOfMonth(prev)),
        endISO: toISODate(endOfMonth(prev)),
      };
    }
    case "last_3_months": {
      const start = startOfMonth(subMonths(now, 2));
      return {
        startISO: toISODate(start),
        endISO: toISODate(endOfMonth(now)),
      };
    }
    case "custom": {
      const fallbackStart = toISODate(startOfMonth(now));
      const fallbackEnd = toISODate(endOfMonth(now));
      const s = customStart && isValidISODate(customStart) ? customStart : fallbackStart;
      const e = customEnd && isValidISODate(customEnd) ? customEnd : fallbackEnd;
      return s <= e ? { startISO: s, endISO: e } : { startISO: e, endISO: s };
    }
    case "this_month":
    default:
      return {
        startISO: toISODate(startOfMonth(now)),
        endISO: toISODate(endOfMonth(now)),
      };
  }
}

export function filterTransactionsByRange(
  transactions: FinanceTransaction[],
  startISO: string,
  endISO: string
): FinanceTransaction[] {
  return transactions.filter(
    (t) => t.transaction_date >= startISO && t.transaction_date <= endISO
  );
}

// ============================================================================
// CORE FINANCIAL CALCULATIONS
// ============================================================================
export interface CashFlowSummary {
  totalIncome: number;
  totalExpenses: number;
  netCashFlow: number;
  netSavingsAllocated: number;
  savingsRate: number;
  estimatedAccountBalances: number;
}

export function calculateCashFlowSummary(
  periodTransactions: FinanceTransaction[],
  periodSavingsTransactions: FinanceSavingsTransaction[],
  allTransactions: FinanceTransaction[] = periodTransactions,
  accounts: FinanceAccount[] = []
): CashFlowSummary {
  const totalIncome = sumAmounts(
    periodTransactions
      .filter((t) => t.transaction_type === "income")
      .map((t) => t.amount)
  );
  const totalExpenses = sumAmounts(
    periodTransactions
      .filter((t) => t.transaction_type === "expense")
      .map((t) => t.amount)
  );
  const netCashFlow = subtractAmounts(totalIncome, totalExpenses);

  const deposits = sumAmounts(
    periodSavingsTransactions
      .filter((s) => s.entry_type === "deposit")
      .map((s) => s.amount)
  );
  const withdrawals = sumAmounts(
    periodSavingsTransactions
      .filter((s) => s.entry_type === "withdrawal")
      .map((s) => s.amount)
  );
  const netSavingsAllocated = Math.max(0, subtractAmounts(deposits, withdrawals));

  // If explicit savings deposits exist use them; otherwise positive cash flow is unallocated surplus (not auto-counted as savings goal)
  const savingsRate =
    totalIncome > 0
      ? Math.round((netSavingsAllocated / totalIncome) * 1000) / 10
      : 0;

  // Estimated account balances = opening balances + all recorded income - all recorded expenses
  const openingTotal = sumAmounts(accounts.map((a) => a.opening_balance));
  const allIncome = sumAmounts(
    allTransactions
      .filter((t) => t.transaction_type === "income")
      .map((t) => t.amount)
  );
  const allExpenses = sumAmounts(
    allTransactions
      .filter((t) => t.transaction_type === "expense")
      .map((t) => t.amount)
  );
  const estimatedAccountBalances = fromPaise(
    toPaise(openingTotal) + toPaise(allIncome) - toPaise(allExpenses)
  );

  return {
    totalIncome,
    totalExpenses,
    netCashFlow,
    netSavingsAllocated,
    savingsRate,
    estimatedAccountBalances,
  };
}

export interface BudgetEvaluation {
  budget: FinanceBudget;
  spent: number;
  remaining: number;
  utilizationPct: number;
  isOverspent: boolean;
}

export function evaluateBudgetsForMonth(
  budgets: FinanceBudget[],
  transactions: FinanceTransaction[],
  monthYYYYMM: string
): {
  overall: BudgetEvaluation | null;
  categories: BudgetEvaluation[];
} {
  const monthExpenses = transactions.filter(
    (t) =>
      t.transaction_type === "expense" &&
      t.transaction_date.slice(0, 7) === monthYYYYMM
  );

  const monthBudgets = budgets.filter((b) => b.month === monthYYYYMM);
  const overallBudget = monthBudgets.find(
    (b) => b.category === MONTHLY_TOTAL_BUDGET_KEY
  );

  const evaluate = (b: FinanceBudget): BudgetEvaluation => {
    const eligible =
      b.category === MONTHLY_TOTAL_BUDGET_KEY
        ? monthExpenses
        : monthExpenses.filter((t) => t.category === b.category);
    const spent = sumAmounts(eligible.map((e) => e.amount));
    const limit = Number(b.limit_amount) || 0;
    const remaining = subtractAmounts(limit, spent);
    const utilizationPct =
      limit > 0 ? Math.round((spent / limit) * 1000) / 10 : spent > 0 ? 100 : 0;
    return {
      budget: b,
      spent,
      remaining,
      utilizationPct,
      isOverspent: spent > limit,
    };
  };

  return {
    overall: overallBudget ? evaluate(overallBudget) : null,
    categories: monthBudgets
      .filter((b) => b.category !== MONTHLY_TOTAL_BUDGET_KEY)
      .map(evaluate)
      .sort((a, b) => b.utilizationPct - a.utilizationPct),
  };
}

export function calculateSubscriptionSummary(
  subscriptions: FinanceSubscription[]
): {
  activeCount: number;
  monthlyCost: number;
  annualCost: number;
} {
  const active = subscriptions.filter((s) => s.status === "active");
  let monthlyPaise = 0;
  let annualPaise = 0;

  for (const sub of active) {
    const p = toPaise(sub.amount);
    if (sub.billing_frequency === "weekly") {
      annualPaise += p * 52;
      monthlyPaise += Math.round((p * 52) / 12);
    } else if (sub.billing_frequency === "yearly") {
      annualPaise += p;
      monthlyPaise += Math.round(p / 12);
    } else {
      monthlyPaise += p;
      annualPaise += p * 12;
    }
  }

  return {
    activeCount: active.length,
    monthlyCost: fromPaise(monthlyPaise),
    annualCost: fromPaise(annualPaise),
  };
}

// ============================================================================
// RULE-BASED SMART FINANCIAL INSIGHTS (Factual Observations Only)
// ============================================================================
export interface SmartFinanceInsight {
  id: string;
  severity: "info" | "warning" | "positive";
  message: string;
}

export function generateSmartFinancialInsights({
  transactions,
  budgets,
  savingsTransactions,
  subscriptions,
  now = new Date(),
}: {
  transactions: FinanceTransaction[];
  budgets: FinanceBudget[];
  savingsTransactions: FinanceSavingsTransaction[];
  subscriptions: FinanceSubscription[];
  now?: Date;
}): SmartFinanceInsight[] {
  const insights: SmartFinanceInsight[] = [];
  const thisMonth = format(now, "yyyy-MM");
  const lastMonth = format(subMonths(now, 1), "yyyy-MM");

  const thisExpenses = transactions.filter(
    (t) =>
      t.transaction_type === "expense" &&
      t.transaction_date.slice(0, 7) === thisMonth
  );
  const lastExpenses = transactions.filter(
    (t) =>
      t.transaction_type === "expense" &&
      t.transaction_date.slice(0, 7) === lastMonth
  );

  const thisTotal = sumAmounts(thisExpenses.map((e) => e.amount));
  const lastTotal = sumAmounts(lastExpenses.map((e) => e.amount));

  if (lastTotal > 0 && thisTotal > 0) {
    if (thisTotal < lastTotal) {
      const diffPct = Math.round(((lastTotal - thisTotal) / lastTotal) * 100);
      insights.push({
        id: "total-expense-down",
        severity: "positive",
        message: `Your total expenses this month (${formatINR(
          thisTotal
        )}) are ${diffPct}% lower than last month (${formatINR(lastTotal)}).`,
      });
    } else if (thisTotal > lastTotal) {
      const diffPct = Math.round(((thisTotal - lastTotal) / lastTotal) * 100);
      insights.push({
        id: "total-expense-up",
        severity: "warning",
        message: `Your total expenses this month (${formatINR(
          thisTotal
        )}) are ${diffPct}% higher than last month (${formatINR(lastTotal)}).`,
      });
    }
  }

  // Category month-over-month deltas
  const thisByCat = new Map<string, number>();
  const lastByCat = new Map<string, number>();
  for (const e of thisExpenses) {
    thisByCat.set(e.category, sumAmounts([thisByCat.get(e.category) || 0, e.amount]));
  }
  for (const e of lastExpenses) {
    lastByCat.set(e.category, sumAmounts([lastByCat.get(e.category) || 0, e.amount]));
  }

  for (const [cat, curr] of thisByCat.entries()) {
    const prev = lastByCat.get(cat) || 0;
    if (prev > 0 && curr > prev * 1.15) {
      insights.push({
        id: `cat-up-${cat}`,
        severity: "info",
        message: `You spent more on ${cat} this month (${formatINR(
          curr
        )} vs ${formatINR(prev)} last month).`,
      });
    }
  }

  // Budget threshold checks
  const evals = evaluateBudgetsForMonth(budgets, transactions, thisMonth);
  const allEvals = [
    ...(evals.overall ? [evals.overall] : []),
    ...evals.categories,
  ];
  for (const ev of allEvals) {
    const label =
      ev.budget.category === MONTHLY_TOTAL_BUDGET_KEY
        ? "monthly spending"
        : `${ev.budget.category} budget`;
    if (ev.isOverspent) {
      insights.push({
        id: `budget-over-${ev.budget.category}`,
        severity: "warning",
        message: `You exceeded your ${label} limit (${formatINR(
          ev.spent
        )} / ${formatINR(Number(ev.budget.limit_amount))}).`,
      });
    } else if (ev.utilizationPct >= 80) {
      insights.push({
        id: `budget-close-${ev.budget.category}`,
        severity: "warning",
        message: `You are close to exceeding your ${label} (${ev.utilizationPct}% used).`,
      });
    }
  }

  // Savings check this month
  const thisMonthDeposits = savingsTransactions.filter(
    (s) =>
      s.entry_type === "deposit" && s.transaction_date.slice(0, 7) === thisMonth
  );
  if (thisMonthDeposits.length === 0 && transactions.length > 0) {
    insights.push({
      id: "no-savings-month",
      severity: "info",
      message: "You have not recorded any savings goal deposits this month.",
    });
  }

  // Subscription check
  const subSummary = calculateSubscriptionSummary(subscriptions);
  if (subSummary.activeCount > 0) {
    insights.push({
      id: "sub-summary",
      severity: "info",
      message: `Active recurring subscriptions total ${formatINR(
        subSummary.monthlyCost
      )}/month (${formatINR(subSummary.annualCost)}/year).`,
    });
  }

  return insights.slice(0, 6);
}

// ============================================================================
// CSV REPORT BUILDER
// ============================================================================
function csvEscape(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildMonthlyFinanceReportCSV({
  month,
  summary,
  budgetOverall,
  topCategories,
  transactions,
}: {
  month: string;
  summary: CashFlowSummary;
  budgetOverall: BudgetEvaluation | null;
  topCategories: Array<{ category: string; total: number }>;
  transactions: FinanceTransaction[];
}): string {
  const lines: string[] = [];
  lines.push(["PNC Finance Monthly Report", month].map(csvEscape).join(","));
  lines.push("");
  lines.push("Summary Metric,Amount (INR)");
  lines.push(["Total Income", summary.totalIncome].map(csvEscape).join(","));
  lines.push(["Total Expenses", summary.totalExpenses].map(csvEscape).join(","));
  lines.push(["Net Cash Flow", summary.netCashFlow].map(csvEscape).join(","));
  lines.push(
    ["Savings Goal Deposits (Net)", summary.netSavingsAllocated]
      .map(csvEscape)
      .join(",")
  );
  lines.push(["Savings Rate (%)", `${summary.savingsRate}%`].map(csvEscape).join(","));
  if (budgetOverall) {
    lines.push(
      [
        "Monthly Budget Utilization (%)",
        `${budgetOverall.utilizationPct}%`,
      ]
        .map(csvEscape)
        .join(",")
    );
  }

  lines.push("");
  lines.push("Top Expense Categories,Total Spent (INR)");
  for (const c of topCategories) {
    lines.push([c.category, c.total].map(csvEscape).join(","));
  }

  lines.push("");
  lines.push("Date,Type,Title,Category,Payment Method,Amount (INR),Description");
  for (const t of transactions) {
    lines.push(
      [
        t.transaction_date,
        t.transaction_type,
        t.title,
        t.category,
        t.payment_method,
        t.amount,
        t.description,
      ]
        .map(csvEscape)
        .join(",")
    );
  }

  return lines.join("\r\n");
}
