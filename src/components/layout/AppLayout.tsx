import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckSquare,
  Command,
  CreditCard,
  Dumbbell,
  FileSpreadsheet,
  Flame,
  LayoutDashboard,
  Menu,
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
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { fetchProfileReportStats } from "@/lib/levels";
import type { ProfileAchievementLevel } from "@/types/database";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { ProfileReportModal } from "@/components/profile/ProfileReportModal";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const NAV_GROUPS = [
  {
    label: "Daily",
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
      { to: "/habits", label: "Habit Tracker", icon: Repeat },
      { to: "/tasks", label: "My Tasks", icon: CheckSquare },
      { to: "/journal", label: "Journal", icon: BookOpen },
      { to: "/notes", label: "Sticky Notes", icon: StickyNote },
      { to: "/youtube-hub", label: "YouTube Learning Hub", icon: PlaySquare },
    ],
  },
  {
    label: "Planning",
    items: [
      { to: "/goals/weekly", label: "Weekly Goals", icon: Calendar },
      { to: "/goals/monthly", label: "Monthly Goals", icon: CalendarDays },
      { to: "/goals/90-day", label: "90-Day Goals", icon: Target },
      { to: "/challenge", label: "90-Day Challenge", icon: Flame },
    ],
  },
  {
    label: "Performance",
    items: [
      { to: "/gym", label: "Gym Tracker", icon: Dumbbell },
      { to: "/discipline", label: "Discipline Score", icon: Activity },
      { to: "/no-zero-days", label: "No Zero Days", icon: ShieldCheck },
      { to: "/achievements", label: "Achievements", icon: Trophy },
      { to: "/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "DUO CHALLENGE",
    items: [{ to: "/duo", label: "Duo Challenge", icon: Swords }],
  },
  {
    label: "Finance",
    items: [
      { to: "/finance", label: "Finance Dashboard", icon: Wallet, end: true },
      { to: "/finance/expenses", label: "Expenses", icon: ArrowUpRight },
      { to: "/finance/income", label: "Income", icon: ArrowDownRight },
      { to: "/finance/budgets", label: "Budgets", icon: PiggyBank },
      { to: "/finance/savings", label: "Savings Goals", icon: Target },
      { to: "/finance/subscriptions", label: "Subscriptions", icon: CreditCard },
      { to: "/finance/analytics", label: "Analytics", icon: PieChart },
      { to: "/finance/reports", label: "Reports", icon: FileSpreadsheet },
    ],
  },
  {
    label: "Account",
    items: [{ to: "/settings", label: "Settings", icon: Settings }],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  "/": "Dashboard",
  "/habits": "Habit Tracker",
  "/journal": "Journal",
  "/tasks": "My Tasks",
  "/notes": "Sticky Notes",
  "/goals/weekly": "Weekly Goals",
  "/goals/monthly": "Monthly Goals",
  "/goals/90-day": "90-Day Goals",
  "/challenge": "90-Day Challenge",
  "/gym": "Gym Tracker",
  "/discipline": "Discipline Score",
  "/no-zero-days": "No Zero Days",
  "/achievements": "Achievements",
  "/analytics": "Analytics",
  "/youtube-hub": "YouTube Learning Hub",
  "/duo": "Duo Challenge",
  "/finance": "Finance Dashboard",
  "/finance/expenses": "Expenses",
  "/finance/income": "Income",
  "/finance/budgets": "Budgets",
  "/finance/savings": "Savings Goals",
  "/finance/subscriptions": "Subscriptions",
  "/finance/analytics": "Financial Analytics",
  "/finance/reports": "Financial Reports",
  "/settings": "Settings",
};

export function AppLayout() {
  const { profile, user, updateProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [profileLevel, setProfileLevel] =
    useState<ProfileAchievementLevel>("BEGINNER");
  const [profileScore, setProfileScore] = useState<number>(0);
  const [levelUpEvent, setLevelUpEvent] = useState<{
    previousLevel: ProfileAchievementLevel;
    newLevel: ProfileAchievementLevel;
    score: number;
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchProfileReportStats(user.id).then((stats) => {
      if (!active) return;
      setProfileLevel(stats.levelProgress.currentLevel);
      setProfileScore(stats.disciplineScore);
    });

    const onUpdated = (e: Event) => {
      const detail = (
        e as CustomEvent<{ level: ProfileAchievementLevel; score: number }>
      ).detail;
      if (detail) {
        setProfileLevel(detail.level);
        setProfileScore(detail.score);
      }
    };

    const onLevelUp = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          previousLevel: ProfileAchievementLevel;
          newLevel: ProfileAchievementLevel;
          score: number;
        }>
      ).detail;
      if (detail) {
        setProfileLevel(detail.newLevel);
        setProfileScore(detail.score);
        setLevelUpEvent(detail);
      }
    };

    window.addEventListener("pnc:profile-level-updated", onUpdated);
    window.addEventListener("pnc:level-up", onLevelUp);
    return () => {
      active = false;
      window.removeEventListener("pnc:profile-level-updated", onUpdated);
      window.removeEventListener("pnc:level-up", onLevelUp);
    };
  }, [user]);

  const handleToggleTheme = async () => {
    const next = theme === "dark" ? "light" : "dark";
    toggleTheme();
    if (user) {
      await updateProfile({ theme: next });
    }
  };

  const displayName =
    profile?.full_name || user?.email?.split("@")[0] || "Builder";
  const currentTitle = ROUTE_TITLES[location.pathname] || "Workspace";

  const sidebarContent = (
    <div className="flex h-full flex-col bg-card/70">
      {/* Brand Header */}
      <div className="flex h-12 items-center justify-between border-b border-border px-3.5">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded bg-foreground font-mono text-[10px] font-bold text-background">
            P
          </span>
          <span className="text-[13px] font-semibold tracking-tight text-foreground">
            PNC
          </span>
          <span className="text-[11px] text-muted-foreground">/ Next Chapter</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded p-1 text-muted-foreground hover:bg-secondary lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Quick Jump Command Trigger */}
      <div className="px-2.5 pt-2.5">
        <button
          type="button"
          onClick={() => setCmdOpen(true)}
          className="flex h-8 w-full items-center justify-between rounded-md border border-border bg-background/70 px-2.5 text-xs text-muted-foreground transition-colors hover:border-border/80 hover:text-foreground"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            <span>Quick jump...</span>
          </span>
          <kbd className="flex items-center gap-0.5 rounded border border-border bg-secondary px-1 py-0.5 font-mono text-[10px]">
            <Command className="h-2.5 w-2.5" />K
          </kbd>
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-0.5">
            <p className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">
              {group.label}
            </p>
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "group flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] transition-colors",
                    isActive
                      ? "bg-secondary font-medium text-foreground"
                      : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon
                      className={cn(
                        "h-3.5 w-3.5 shrink-0 transition-colors",
                        isActive
                          ? "text-primary"
                          : "text-muted-foreground group-hover:text-foreground"
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {/* Profile Footer */}
      <div className="border-t border-border p-2.5">
        <div className="flex items-center justify-between gap-2 rounded-md px-1 py-1">
          <ProfileAvatar
            displayName={displayName}
            avatarUrl={profile?.avatar_url ?? null}
            level={profileLevel}
            score={profileScore}
            onClick={() => {
              setMobileOpen(false);
              setReportOpen(true);
            }}
          />

          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 text-muted-foreground"
            onClick={handleToggleTheme}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden w-56 shrink-0 border-r border-border lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-60 border-r border-border bg-card">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar (mobile + desktop quiet utility bar) */}
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <span className="text-xs font-medium text-muted-foreground">
              PNC
            </span>
            <span className="text-xs text-muted-foreground/50">/</span>
            <span className="text-xs font-medium text-foreground">
              {currentTitle}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden items-center gap-1.5 rounded border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
            >
              <Search className="h-3 w-3" />
              <span>Command</span>
              <kbd className="font-mono text-[10px]">⌘K</kbd>
            </button>
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="flex h-7 w-7 items-center justify-center overflow-hidden rounded border border-border bg-secondary text-[11px] font-semibold text-foreground lg:hidden"
              aria-label="Open Achievement Report Card"
            >
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                displayName[0]?.toUpperCase() || "P"
              )}
            </button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground lg:hidden"
              onClick={handleToggleTheme}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
      <ProfileReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        levelUpEvent={levelUpEvent}
        onDismissLevelUp={() => setLevelUpEvent(null)}
      />
    </div>
  );
}
