import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppLayout } from "@/components/layout/AppLayout";
import { OnboardingPage } from "@/pages/OnboardingPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { HabitsPage } from "@/pages/HabitsPage";
import { JournalPage } from "@/pages/JournalPage";
import { TasksPage } from "@/pages/TasksPage";
import { StickyNotesPage } from "@/pages/StickyNotesPage";
import { GoalsPage } from "@/pages/GoalsPage";
import { ChallengePage } from "@/pages/ChallengePage";
import { GymTrackerPage } from "@/pages/GymTrackerPage";
import { DisciplineScorePage } from "@/pages/DisciplineScorePage";
import { NoZeroDaysPage } from "@/pages/NoZeroDaysPage";
import { AchievementsPage } from "@/pages/AchievementsPage";
import { AnalyticsPage } from "@/pages/AnalyticsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { YouTubeHubPage } from "@/pages/YouTubeHubPage";
import { DuoChallengePage } from "@/pages/DuoChallengePage";
import { FinanceDashboardPage } from "@/pages/finance/FinanceDashboardPage";
import { FinanceTransactionsPage } from "@/pages/finance/FinanceTransactionsPage";
import { FinanceBudgetsPage } from "@/pages/finance/FinanceBudgetsPage";
import { FinanceSavingsPage } from "@/pages/finance/FinanceSavingsPage";
import { FinanceSubscriptionsPage } from "@/pages/finance/FinanceSubscriptionsPage";
import { FinanceAnalyticsPage } from "@/pages/finance/FinanceAnalyticsPage";
import { FinanceReportsPage } from "@/pages/finance/FinanceReportsPage";

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<ProtectedRoute requireOnboarding={false} />}>
              <Route path="/onboarding" element={<OnboardingPage />} />
            </Route>

            <Route element={<ProtectedRoute requireOnboarding={false} />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/habits" element={<HabitsPage />} />
                <Route path="/journal" element={<JournalPage />} />
                <Route path="/tasks" element={<TasksPage />} />
                <Route path="/notes" element={<StickyNotesPage />} />
                <Route path="/goals/weekly" element={<GoalsPage timeframe="weekly" />} />
                <Route path="/goals/monthly" element={<GoalsPage timeframe="monthly" />} />
                <Route path="/goals/90-day" element={<GoalsPage timeframe="90_day" />} />
                <Route path="/challenge" element={<ChallengePage />} />
                <Route path="/gym" element={<GymTrackerPage />} />
                <Route path="/discipline" element={<DisciplineScorePage />} />
                <Route path="/no-zero-days" element={<NoZeroDaysPage />} />
                <Route path="/achievements" element={<AchievementsPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/youtube-hub" element={<YouTubeHubPage />} />
                <Route path="/duo" element={<DuoChallengePage />} />
                <Route path="/finance" element={<FinanceDashboardPage />} />
                <Route
                  path="/finance/expenses"
                  element={<FinanceTransactionsPage mode="expense" />}
                />
                <Route
                  path="/finance/income"
                  element={<FinanceTransactionsPage mode="income" />}
                />
                <Route path="/finance/budgets" element={<FinanceBudgetsPage />} />
                <Route path="/finance/savings" element={<FinanceSavingsPage />} />
                <Route
                  path="/finance/subscriptions"
                  element={<FinanceSubscriptionsPage />}
                />
                <Route path="/finance/analytics" element={<FinanceAnalyticsPage />} />
                <Route path="/finance/reports" element={<FinanceReportsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster richColors position="bottom-right" />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
