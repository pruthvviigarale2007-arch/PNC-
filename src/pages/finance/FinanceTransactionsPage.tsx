import { useCallback, useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import {
  ArrowDownRight,
  ArrowUpRight,
  Edit2,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import {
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
import { toISODate } from "@/lib/date";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  formatINR,
  isValidISODate,
  sumAmounts,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type {
  FinanceAccount,
  FinanceCategory,
  FinancePaymentMethod,
  FinanceTransaction,
  FinanceTransactionType,
} from "@/types/database";
import { cn } from "@/lib/utils";

export function FinanceTransactionsPage({
  mode,
}: {
  mode: FinanceTransactionType;
}) {
  const { user } = useAuth();
  const todayISO = toISODate();
  const thisMonth = todayISO.slice(0, 7);
  const isExpense = mode === "expense";

  const defaultCats = isExpense ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [customCategories, setCustomCategories] = useState<FinanceCategory[]>([]);

  // Filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");

  // Modal state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>(defaultCats[0]);
  const [txDate, setTxDate] = useState(todayISO);
  const [paymentMethod, setPaymentMethod] = useState<FinancePaymentMethod>("UPI");
  const [accountId, setAccountId] = useState<string>("none");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");

  // Custom category inline
  const [newCategory, setNewCategory] = useState("");

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [txRes, accRes, catRes] = await Promise.all([
      supabase
        .from("finance_transactions")
        .select("*")
        .eq("user_id", user.id)
        .eq("transaction_type", mode)
        .order("transaction_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("finance_accounts").select("*").eq("user_id", user.id),
      supabase
        .from("finance_categories")
        .select("*")
        .eq("user_id", user.id)
        .eq("type", mode),
    ]);

    if (txRes.error) toast.error(txRes.error.message);
    setTransactions((txRes.data || []) as FinanceTransaction[]);
    setAccounts((accRes.data || []) as FinanceAccount[]);
    setCustomCategories((catRes.data || []) as FinanceCategory[]);
    setLoading(false);
  }, [user, mode]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const allCategories = useMemo(() => {
    const set = new Set<string>(defaultCats);
    for (const c of customCategories) set.add(c.name);
    return Array.from(set);
  }, [defaultCats, customCategories]);

  const openCreate = () => {
    setEditingTx(null);
    setTitle("");
    setAmount("");
    setCategory(allCategories[0]);
    setTxDate(todayISO);
    setPaymentMethod("UPI");
    setAccountId(accounts[0]?.id || "none");
    setDescription("");
    setNotes("");
    setDialogOpen(true);
  };

  const openEdit = (tx: FinanceTransaction) => {
    setEditingTx(tx);
    setTitle(tx.title);
    setAmount(String(tx.amount));
    setCategory(tx.category);
    setTxDate(tx.transaction_date);
    setPaymentMethod(tx.payment_method);
    setAccountId(tx.account_id || "none");
    setDescription(tx.description || "");
    setNotes(tx.notes || "");
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || saving) return;

    const numAmount = Number(amount);
    if (!title.trim()) {
      toast.error("Transaction title is required.");
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      toast.error("Amount must be greater than ₹0.");
      return;
    }
    if (!isValidISODate(txDate)) {
      toast.error("Enter a valid date (YYYY-MM-DD).");
      return;
    }

    const roundedAmount = Math.round(numAmount * 100) / 100;

    setSaving(true);
    const payload = {
      user_id: user.id,
      transaction_type: mode,
      title: title.trim(),
      amount: roundedAmount,
      category,
      transaction_date: txDate,
      payment_method: paymentMethod,
      account_id: accountId === "none" ? null : accountId,
      description: description.trim(),
      notes: notes.trim(),
      currency: "INR",
      client_request_id: editingTx
        ? editingTx.client_request_id
        : `${mode}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    };

    if (editingTx) {
      const { data, error } = await supabase
        .from("finance_transactions")
        .update(payload)
        .eq("id", editingTx.id)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setTransactions((prev) =>
        prev.map((t) => (t.id === editingTx.id ? (data as FinanceTransaction) : t))
      );
      toast.success(`${isExpense ? "Expense" : "Income"} updated.`);
    } else {
      const { data, error } = await supabase
        .from("finance_transactions")
        .insert(payload)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setTransactions((prev) => [data as FinanceTransaction, ...prev]);
      toast.success(`${isExpense ? "Expense" : "Income"} recorded.`);
    }

    setDialogOpen(false);
  };

  const handleDelete = async (tx: FinanceTransaction) => {
    const { error } = await supabase
      .from("finance_transactions")
      .delete()
      .eq("id", tx.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setTransactions((prev) => prev.filter((t) => t.id !== tx.id));
    toast.success("Transaction deleted.");
  };

  const handleAddCategory = async () => {
    if (!user || !newCategory.trim()) return;
    const name = newCategory.trim();
    const { data, error } = await supabase
      .from("finance_categories")
      .insert({
        user_id: user.id,
        name,
        type: mode,
        is_default: false,
      })
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setCustomCategories((prev) => [...prev, data as FinanceCategory]);
    setCategory(name);
    setNewCategory("");
    toast.success(`Added category "${name}".`);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
      if (paymentFilter !== "all" && t.payment_method !== paymentFilter) return false;
      if (dateFilter && t.transaction_date !== dateFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [transactions, search, categoryFilter, paymentFilter, dateFilter]);

  const stats = useMemo(() => {
    const totalAll = sumAmounts(filtered.map((t) => t.amount));
    const thisMonthTotal = sumAmounts(
      transactions
        .filter((t) => t.transaction_date.slice(0, 7) === thisMonth)
        .map((t) => t.amount)
    );
    const bySource = new Map<string, number>();
    for (const t of filtered) {
      bySource.set(t.category, sumAmounts([bySource.get(t.category) || 0, t.amount]));
    }
    const sourceData = Array.from(bySource.entries())
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total);
    return { totalAll, thisMonthTotal, sourceData };
  }, [filtered, transactions, thisMonth]);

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
        title={isExpense ? "Expense Tracker" : "Income Tracker"}
        description={
          isExpense
            ? "Record, search, and categorize personal expenses in INR (₹)."
            : "Log salary, freelancing, business income, scholarships, and view source breakdowns."
        }
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add {isExpense ? "Expense" : "Income"}
          </Button>
        }
      />

      {/* Metric Strip */}
      <div className="surface-card grid divide-y divide-border rounded-md border border-border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            This Month ({thisMonth})
          </p>
          <p
            className={cn(
              "mt-1 font-mono text-2xl font-semibold tabular-nums",
              !isExpense && "text-emerald-400"
            )}
          >
            {formatINR(stats.thisMonthTotal)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Filtered Total
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {formatINR(stats.totalAll)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Transactions Shown
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {filtered.length}
          </p>
        </div>
      </div>

      {/* Income Source Breakdown Chart */}
      {!isExpense && stats.sourceData.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Income Source Breakdown</CardTitle>
            <CardDescription>Distribution across recorded income categories</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.sourceData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <Tooltip
                  formatter={(v: number) => formatINR(v)}
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="total" fill="#10b981" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Search & Filter Bar */}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, notes..."
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {allCategories.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={paymentFilter} onValueChange={setPaymentFilter}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All payment methods</SelectItem>
            {PAYMENT_METHODS.map((pm) => (
              <SelectItem key={pm} value={pm}>
                {pm}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex gap-2">
          <Input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-8 text-xs"
          />
          {(search || categoryFilter !== "all" || paymentFilter !== "all" || dateFilter) && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs"
              onClick={() => {
                setSearch("");
                setCategoryFilter("all");
                setPaymentFilter("all");
                setDateFilter("");
              }}
            >
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Transaction Table / List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={isExpense ? ArrowUpRight : ArrowDownRight}
          title={`No ${isExpense ? "expenses" : "income"} recorded`}
          description={`Add your first ${
            isExpense ? "expense" : "income entry"
          } to calculate cash flow and insights.`}
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add {isExpense ? "Expense" : "Income"}
            </Button>
          }
        />
      ) : (
        <div className="surface-card divide-y divide-border rounded-md border border-border bg-card">
          {filtered.map((tx) => (
            <div
              key={tx.id}
              className="group flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-secondary/30 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-medium text-foreground">
                    {tx.title}
                  </span>
                  <Badge variant="outline">{tx.category}</Badge>
                  <Badge variant="secondary">{tx.payment_method}</Badge>
                </div>
                {(tx.description || tx.notes) && (
                  <p className="text-xs text-muted-foreground">
                    {[tx.description, tx.notes].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                <div className="text-right font-mono">
                  <p
                    className={cn(
                      "text-sm font-semibold",
                      !isExpense ? "text-emerald-400" : "text-foreground"
                    )}
                  >
                    {isExpense ? "-" : "+"}
                    {formatINR(Number(tx.amount))}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {format(parseISO(tx.transaction_date), "MMM d, yyyy")}
                  </p>
                </div>

                <div className="flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => openEdit(tx)}
                    aria-label="Edit transaction"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => handleDelete(tx)}
                    aria-label="Delete transaction"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Transaction Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingTx
                ? `Edit ${isExpense ? "Expense" : "Income"}`
                : `Add ${isExpense ? "Expense" : "Income"}`}
            </DialogTitle>
            <DialogDescription>
              Recorded in Indian Rupees (INR ₹).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ft-title">Transaction title</Label>
                <Input
                  id="ft-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={isExpense ? "Lunch / Metro pass" : "Monthly Salary"}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ft-amount">Amount (₹)</Label>
                <Input
                  id="ft-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="450"
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allCategories.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ft-date">Date</Label>
                <Input
                  id="ft-date"
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label>Payment Method</Label>
                <Select
                  value={paymentMethod}
                  onValueChange={(v) => setPaymentMethod(v as FinancePaymentMethod)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((pm) => (
                      <SelectItem key={pm} value={pm}>
                        {pm}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {accounts.length > 0 && (
              <div className="space-y-1.5">
                <Label>Account (optional)</Label>
                <Select value={accountId} onValueChange={setAccountId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="flex gap-2">
              <Input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Or add custom category..."
                className="h-8 text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={handleAddCategory}
              >
                Add Cat
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ft-desc">Description</Label>
              <Input
                id="ft-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Vendor or context..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ft-notes">Optional notes</Label>
              <Textarea
                id="ft-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  `Save ${isExpense ? "Expense" : "Income"}`
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
