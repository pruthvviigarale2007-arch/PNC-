import { beforeEach, describe, expect, it } from "vitest";
import {
  MONTHLY_TOTAL_BUDGET_KEY,
  buildMonthlyFinanceReportCSV,
  calculateCashFlowSummary,
  calculateSubscriptionSummary,
  evaluateBudgetsForMonth,
  generateSmartFinancialInsights,
  isValidISODate,
  resolveFinanceDateRange,
  subtractAmounts,
  sumAmounts,
} from "@/lib/finance";
import { localDb } from "@/lib/localDb";
import type {
  FinanceAccount,
  FinanceBudget,
  FinanceSavingsTransaction,
  FinanceSubscription,
  FinanceTransaction,
} from "@/types/database";

const makeTx = (
  overrides: Partial<FinanceTransaction> = {}
): FinanceTransaction => ({
  id: "tx-1",
  user_id: "u1",
  account_id: null,
  transaction_type: "expense",
  title: "Lunch",
  amount: 250,
  category: "Food",
  transaction_date: "2026-11-15",
  payment_method: "UPI",
  description: "",
  notes: "",
  currency: "INR",
  client_request_id: null,
  created_at: "",
  updated_at: "",
  ...overrides,
});

describe("Decimal-safe monetary math & date validation", () => {
  it("avoids floating point drift and validates ISO dates", () => {
    expect(sumAmounts([0.1, 0.2])).toBe(0.3);
    expect(subtractAmounts(1000.5, 400.2)).toBe(600.3);
    expect(isValidISODate("2026-11-28")).toBe(true);
    expect(isValidISODate("2026-02-30")).toBe(false);
    expect(isValidISODate("invalid")).toBe(false);
  });

  it("resolves date range presets accurately", () => {
    const now = new Date("2026-11-28T10:00:00Z");
    expect(resolveFinanceDateRange("this_month", undefined, undefined, now)).toEqual({
      startISO: "2026-11-01",
      endISO: "2026-11-30",
    });
    expect(resolveFinanceDateRange("last_month", undefined, undefined, now)).toEqual({
      startISO: "2026-10-01",
      endISO: "2026-10-31",
    });
  });
});

describe("Cash flow, budgets, subscriptions, insights & CSV", () => {
  it("computes cash flow and prevents division by zero when income is 0", () => {
    const txs: FinanceTransaction[] = [makeTx({ amount: 500 })];
    const res = calculateCashFlowSummary(txs, []);
    expect(res.totalIncome).toBe(0);
    expect(res.totalExpenses).toBe(500);
    expect(res.netCashFlow).toBe(-500);
    expect(res.savingsRate).toBe(0);
  });

  it("separates savings goal allocations from bank account balances", () => {
    const accounts: FinanceAccount[] = [
      {
        id: "acc-1",
        user_id: "u1",
        name: "Primary Bank",
        account_type: "bank",
        currency: "INR",
        opening_balance: 10000,
        notes: "",
        is_default: true,
        created_at: "",
        updated_at: "",
      },
    ];
    const txs: FinanceTransaction[] = [
      makeTx({ id: "t1", transaction_type: "income", category: "Salary", amount: 50000 }),
      makeTx({ id: "t2", transaction_type: "expense", category: "Food", amount: 10000 }),
    ];
    const savingsTx: FinanceSavingsTransaction[] = [
      {
        id: "s1",
        user_id: "u1",
        goal_id: "g1",
        entry_type: "deposit",
        amount: 15000,
        transaction_date: "2026-11-20",
        notes: "",
        linked_transaction_id: null,
        created_at: "",
      },
    ];

    const summary = calculateCashFlowSummary(txs, savingsTx, txs, accounts);
    expect(summary.totalIncome).toBe(50000);
    expect(summary.totalExpenses).toBe(10000);
    expect(summary.netCashFlow).toBe(40000);
    expect(summary.netSavingsAllocated).toBe(15000);
    expect(summary.savingsRate).toBe(30); // 15000 / 50000 * 100
    expect(summary.estimatedAccountBalances).toBe(50000); // 10000 + 50000 - 10000
  });

  it("evaluates monthly and category-wise budgets accurately", () => {
    const budgets: FinanceBudget[] = [
      {
        id: "b1",
        user_id: "u1",
        month: "2026-11",
        category: MONTHLY_TOTAL_BUDGET_KEY,
        limit_amount: 10000,
        currency: "INR",
        notes: "",
        created_at: "",
        updated_at: "",
      },
      {
        id: "b2",
        user_id: "u1",
        month: "2026-11",
        category: "Food",
        limit_amount: 2000,
        currency: "INR",
        notes: "",
        created_at: "",
        updated_at: "",
      },
    ];
    const txs: FinanceTransaction[] = [
      makeTx({ id: "t1", category: "Food", amount: 2500, transaction_date: "2026-11-10" }),
      makeTx({ id: "t2", category: "Bills", amount: 1500, transaction_date: "2026-11-12" }),
    ];

    const evalRes = evaluateBudgetsForMonth(budgets, txs, "2026-11");
    expect(evalRes.overall?.spent).toBe(4000);
    expect(evalRes.overall?.remaining).toBe(6000);
    expect(evalRes.overall?.utilizationPct).toBe(40);
    expect(evalRes.overall?.isOverspent).toBe(false);

    expect(evalRes.categories[0].isOverspent).toBe(true);
    expect(evalRes.categories[0].remaining).toBe(-500);
  });

  it("computes monthly and annual subscription costs across frequencies", () => {
    const subs: FinanceSubscription[] = [
      {
        id: "s1",
        user_id: "u1",
        name: "Gym",
        amount: 1000,
        billing_frequency: "monthly",
        renewal_date: "2026-12-01",
        category: "Fitness",
        payment_method: "UPI",
        status: "active",
        currency: "INR",
        notes: "",
        created_at: "",
        updated_at: "",
      },
      {
        id: "s2",
        user_id: "u1",
        name: "Cloud",
        amount: 1200,
        billing_frequency: "yearly",
        renewal_date: "2026-12-15",
        category: "Subscriptions",
        payment_method: "Credit card",
        status: "active",
        currency: "INR",
        notes: "",
        created_at: "",
        updated_at: "",
      },
      {
        id: "s3",
        user_id: "u1",
        name: "Cancelled App",
        amount: 500,
        billing_frequency: "monthly",
        renewal_date: "2026-12-10",
        category: "Subscriptions",
        payment_method: "UPI",
        status: "cancelled",
        currency: "INR",
        notes: "",
        created_at: "",
        updated_at: "",
      },
    ];

    const summary = calculateSubscriptionSummary(subs);
    expect(summary.activeCount).toBe(2);
    expect(summary.monthlyCost).toBe(1100);
    expect(summary.annualCost).toBe(13200);
  });

  it("generates factual rule-based insights and valid CSV export", () => {
    const now = new Date("2026-11-28T10:00:00Z");
    const txs: FinanceTransaction[] = [
      makeTx({ id: "1", category: "Food", amount: 3000, transaction_date: "2026-11-15" }),
      makeTx({ id: "2", category: "Food", amount: 1500, transaction_date: "2026-10-15" }),
    ];
    const insights = generateSmartFinancialInsights({
      transactions: txs,
      budgets: [],
      savingsTransactions: [],
      subscriptions: [],
      now,
    });

    expect(insights.some((i) => i.message.includes("Food"))).toBe(true);
    expect(insights.some((i) => i.id === "no-savings-month")).toBe(true);

    const summary = calculateCashFlowSummary(txs, []);
    const csv = buildMonthlyFinanceReportCSV({
      month: "2026-11",
      summary,
      budgetOverall: null,
      topCategories: [{ category: "Food", total: 3000 }],
      transactions: [makeTx({ title: 'Dinner, "Team"', amount: 3000 })],
    });
    expect(csv).toContain("PNC Finance Monthly Report,2026-11");
    expect(csv).toContain('"Dinner, ""Team"""');
  });
});

describe("Finance CRUD & user isolation in localDb", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("isolates finance transactions per user and cascades savings deletions", async () => {
    await localDb.from("finance_transactions").insert({
      user_id: "user-a",
      transaction_type: "expense",
      title: "Groceries",
      amount: 850,
      category: "Groceries",
      transaction_date: "2026-11-28",
      payment_method: "UPI",
    });

    await localDb.from("finance_transactions").insert({
      user_id: "user-b",
      transaction_type: "income",
      title: "Freelance",
      amount: 12000,
      category: "Freelancing",
      transaction_date: "2026-11-28",
      payment_method: "Bank transfer",
    });

    const { data: userARows } = await localDb
      .from("finance_transactions")
      .select("*")
      .eq("user_id", "user-a");
    expect((userARows as FinanceTransaction[]).length).toBe(1);
    expect((userARows as FinanceTransaction[])[0].title).toBe("Groceries");

    // Savings goal cascade delete
    const { data: goal } = await localDb
      .from("finance_savings_goals")
      .insert({
        user_id: "user-a",
        title: "Laptop",
        target_amount: 80000,
        current_amount: 10000,
      })
      .select("*")
      .single();

    const goalId = (goal as { id: string }).id;
    await localDb.from("finance_savings_transactions").insert({
      user_id: "user-a",
      goal_id: goalId,
      entry_type: "deposit",
      amount: 10000,
      transaction_date: "2026-11-28",
    });

    await localDb.from("finance_savings_goals").delete().eq("id", goalId);
    const { data: leftoverTx } = await localDb
      .from("finance_savings_transactions")
      .select("*")
      .eq("goal_id", goalId);
    expect((leftoverTx as unknown[]).length).toBe(0);
  });
});
