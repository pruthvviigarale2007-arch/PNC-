import { useCallback, useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { Edit2, Loader2, Plus, Repeat, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { daysBetweenISO, toISODate } from "@/lib/date";
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  calculateSubscriptionSummary,
  formatINR,
  isValidISODate,
} from "@/lib/finance";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import type {
  FinanceBillingFrequency,
  FinancePaymentMethod,
  FinanceSubscription,
} from "@/types/database";

export function FinanceSubscriptionsPage() {
  const { user } = useAuth();
  const todayISO = toISODate();

  const [loading, setLoading] = useState(true);
  const [subscriptions, setSubscriptions] = useState<FinanceSubscription[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceSubscription | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<FinanceBillingFrequency>("monthly");
  const [renewalDate, setRenewalDate] = useState(todayISO);
  const [category, setCategory] = useState<string>("Subscriptions");
  const [paymentMethod, setPaymentMethod] = useState<FinancePaymentMethod>("UPI");
  const [status, setStatus] = useState<"active" | "cancelled">("active");

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("finance_subscriptions")
      .select("*")
      .eq("user_id", user.id)
      .order("renewal_date", { ascending: true });

    if (error) toast.error(error.message);
    setSubscriptions((data || []) as FinanceSubscription[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setAmount("");
    setFrequency("monthly");
    setRenewalDate(todayISO);
    setCategory("Subscriptions");
    setPaymentMethod("UPI");
    setStatus("active");
    setDialogOpen(true);
  };

  const openEdit = (sub: FinanceSubscription) => {
    setEditing(sub);
    setName(sub.name);
    setAmount(String(sub.amount));
    setFrequency(sub.billing_frequency);
    setRenewalDate(sub.renewal_date);
    setCategory(sub.category);
    setPaymentMethod(sub.payment_method);
    setStatus(sub.status);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || saving) return;

    const amt = Math.round((Number(amount) || 0) * 100) / 100;
    if (!name.trim()) {
      toast.error("Subscription name is required.");
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Amount must be greater than ₹0.");
      return;
    }
    if (!isValidISODate(renewalDate)) {
      toast.error("Enter a valid renewal date.");
      return;
    }

    setSaving(true);
    const payload = {
      user_id: user.id,
      name: name.trim(),
      amount: amt,
      billing_frequency: frequency,
      renewal_date: renewalDate,
      category,
      payment_method: paymentMethod,
      status,
      currency: "INR",
    };

    if (editing) {
      const { data, error } = await supabase
        .from("finance_subscriptions")
        .update(payload)
        .eq("id", editing.id)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setSubscriptions((prev) =>
        prev.map((s) => (s.id === editing.id ? (data as FinanceSubscription) : s))
      );
      toast.success("Subscription updated.");
    } else {
      const { data, error } = await supabase
        .from("finance_subscriptions")
        .insert(payload)
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setSubscriptions((prev) => [...prev, data as FinanceSubscription]);
      toast.success("Subscription added.");
    }

    setDialogOpen(false);
  };

  const toggleStatus = async (sub: FinanceSubscription) => {
    const next = sub.status === "active" ? "cancelled" : "active";
    const { data, error } = await supabase
      .from("finance_subscriptions")
      .update({ status: next })
      .eq("id", sub.id)
      .select("*")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setSubscriptions((prev) =>
      prev.map((s) => (s.id === sub.id ? (data as FinanceSubscription) : s))
    );
  };

  const deleteSub = async (sub: FinanceSubscription) => {
    const { error } = await supabase
      .from("finance_subscriptions")
      .delete()
      .eq("id", sub.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSubscriptions((prev) => prev.filter((s) => s.id !== sub.id));
    toast.success("Subscription deleted.");
  };

  const summary = useMemo(
    () => calculateSubscriptionSummary(subscriptions),
    [subscriptions]
  );

  const upcomingRenewals = useMemo(
    () =>
      subscriptions
        .filter((s) => s.status === "active" && s.renewal_date >= todayISO)
        .sort((a, b) => a.renewal_date.localeCompare(b.renewal_date))
        .slice(0, 5),
    [subscriptions, todayISO]
  );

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
        title="Subscription Tracker"
        description="Monitor weekly, monthly, and yearly recurring commitments and upcoming renewals."
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add Subscription
          </Button>
        }
      />

      <div className="surface-card grid divide-y divide-border rounded-md border border-border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Total Monthly Cost
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {formatINR(summary.monthlyCost)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Total Annual Cost
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {formatINR(summary.annualCost)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Active Subscriptions
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {summary.activeCount}
          </p>
        </div>
      </div>

      {upcomingRenewals.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-medium">Upcoming Renewals</h2>
          <div className="surface-card divide-y divide-border rounded-md border border-border bg-card">
            {upcomingRenewals.map((sub) => {
              const daysLeft = daysBetweenISO(todayISO, sub.renewal_date);
              return (
                <div
                  key={`up-${sub.id}`}
                  className="flex items-center justify-between px-4 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{sub.name}</span>
                    <Badge variant="outline" className="capitalize">
                      {sub.billing_frequency}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    <span>{formatINR(Number(sub.amount))}</span>
                    <span className="text-muted-foreground">
                      {daysLeft === 0 ? "Today" : `in ${daysLeft}d`} (
                      {format(parseISO(sub.renewal_date), "MMM d")})
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subscriptions.length === 0 ? (
        <EmptyState
          icon={Repeat}
          title="No subscriptions tracked"
          description="Add software, gym, cloud, or media subscriptions to see exact monthly and annual totals."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add Subscription
            </Button>
          }
        />
      ) : (
        <div className="surface-card divide-y divide-border rounded-md border border-border bg-card">
          {subscriptions.map((sub) => (
            <div
              key={sub.id}
              className="group flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-secondary/30 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-medium">{sub.name}</span>
                  <Badge variant={sub.status === "active" ? "success" : "secondary"}>
                    {sub.status}
                  </Badge>
                  <Badge variant="outline" className="capitalize">
                    {sub.billing_frequency}
                  </Badge>
                  <Badge variant="outline">{sub.payment_method}</Badge>
                </div>
                <p className="font-mono text-[11px] text-muted-foreground">
                  Renews {format(parseISO(sub.renewal_date), "MMM d, yyyy")} ·{" "}
                  {sub.category}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <span className="font-mono text-sm font-semibold">
                  {formatINR(Number(sub.amount))}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => toggleStatus(sub)}
                  >
                    {sub.status === "active" ? "Cancel" : "Reactivate"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => openEdit(sub)}
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => deleteSub(sub)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Subscription Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Subscription" : "Add Subscription"}
            </DialogTitle>
            <DialogDescription>
              Track recurring expenses across weekly, monthly, or yearly cycles.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Subscription Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Gym Membership / Spotify"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Amount (₹)</Label>
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Billing Frequency</Label>
                <Select
                  value={frequency}
                  onValueChange={(v) => setFrequency(v as FinanceBillingFrequency)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="yearly">Yearly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Next Renewal Date</Label>
                <Input
                  type="date"
                  value={renewalDate}
                  onChange={(e) => setRenewalDate(e.target.value)}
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
                    {EXPENSE_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as "active" | "cancelled")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
