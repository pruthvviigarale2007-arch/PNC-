import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckSquare,
  CornerDownLeft,
  CreditCard,
  Dumbbell,
  FileSpreadsheet,
  Flame,
  LayoutDashboard,
  Moon,
  PieChart,
  PiggyBank,
  PlaySquare,
  Repeat,
  Search,
  Settings,
  ShieldCheck,
  StickyNote,
  Sun,
  Swords,
  Target,
  Trophy,
  Wallet,
} from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import { useAuth } from "@/contexts/AuthContext";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const COMMAND_ROUTES = [
  { to: "/", label: "Dashboard", group: "Navigate", icon: LayoutDashboard },
  { to: "/habits", label: "Habit Tracker", group: "Navigate", icon: Repeat },
  { to: "/journal", label: "Journal", group: "Navigate", icon: BookOpen },
  { to: "/tasks", label: "My Tasks", group: "Navigate", icon: CheckSquare },
  { to: "/notes", label: "Sticky Notes", group: "Navigate", icon: StickyNote },
  { to: "/goals/weekly", label: "Weekly Goals", group: "Navigate", icon: Calendar },
  { to: "/goals/monthly", label: "Monthly Goals", group: "Navigate", icon: CalendarDays },
  { to: "/goals/90-day", label: "90-Day Goals", group: "Navigate", icon: Target },
  { to: "/challenge", label: "90-Day Transformation Challenge", group: "Navigate", icon: Flame },
  { to: "/gym", label: "Gym Tracker", group: "Navigate", icon: Dumbbell },
  { to: "/discipline", label: "Discipline Score", group: "Navigate", icon: Activity },
  { to: "/no-zero-days", label: "No Zero Days", group: "Navigate", icon: ShieldCheck },
  { to: "/achievements", label: "Achievements", group: "Navigate", icon: Trophy },
  { to: "/analytics", label: "Analytics", group: "Navigate", icon: BarChart3 },
  { to: "/youtube-hub", label: "YouTube Learning Hub", group: "Navigate", icon: PlaySquare },
  { to: "/duo", label: "DUO CHALLENGE: Compete Together", group: "Navigate", icon: Swords },
  { to: "/finance", label: "Finance Dashboard", group: "Finance", icon: Wallet },
  { to: "/finance/expenses", label: "Finance: Expenses", group: "Finance", icon: ArrowUpRight },
  { to: "/finance/income", label: "Finance: Income", group: "Finance", icon: ArrowDownRight },
  { to: "/finance/budgets", label: "Finance: Budgets", group: "Finance", icon: PiggyBank },
  { to: "/finance/savings", label: "Finance: Savings Goals", group: "Finance", icon: Target },
  { to: "/finance/subscriptions", label: "Finance: Subscriptions", group: "Finance", icon: CreditCard },
  { to: "/finance/analytics", label: "Finance: Analytics", group: "Finance", icon: PieChart },
  { to: "/finance/reports", label: "Finance: Reports", group: "Finance", icon: FileSpreadsheet },
  { to: "/settings", label: "Settings", group: "Navigate", icon: Settings },
];

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { user, updateProfile } = useAuth();
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = COMMAND_ROUTES.map((r) => ({
      id: r.to,
      label: r.label,
      group: r.group,
      icon: r.icon,
      run: () => {
        navigate(r.to);
        onOpenChange(false);
      },
    }));

    base.push({
      id: "action-theme",
      label: `Switch to ${theme === "dark" ? "Light" : "Dark"} Appearance`,
      group: "Actions",
      icon: theme === "dark" ? Sun : Moon,
      run: async () => {
        const next = theme === "dark" ? "light" : "dark";
        toggleTheme();
        onOpenChange(false);
        if (user) await updateProfile({ theme: next });
      },
    });

    if (!q) return base;
    return base.filter((i) => i.label.toLowerCase().includes(q));
  }, [query, navigate, onOpenChange, theme, toggleTheme, user, updateProfile]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((i) =>
        items.length ? (i - 1 + items.length) % items.length : 0
      );
    } else if (e.key === "Enter" && items[selectedIdx]) {
      e.preventDefault();
      items[selectedIdx].run();
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setQuery("");
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-w-lg gap-0 overflow-hidden p-0 [&>button]:hidden">
        <div className="flex items-center border-b border-border px-3.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Jump to a view or run an action..."
            className="h-11 w-full bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>
        <div className="max-h-72 overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No matching commands.
            </p>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => item.run()}
                className={cn(
                  "flex w-full items-center justify-between rounded px-2.5 py-2 text-left text-xs transition-colors",
                  idx === selectedIdx
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:bg-secondary/60"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className="h-3.5 w-3.5" />
                  <span className="font-medium">{item.label}</span>
                </span>
                {idx === selectedIdx && (
                  <CornerDownLeft className="h-3 w-3 text-muted-foreground" />
                )}
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
