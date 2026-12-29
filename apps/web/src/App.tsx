import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Spinner } from './components/kit';
import { SessionProvider } from './lib/session';
import { AccountPage } from './pages/Account';
import { LoginPage, RegisterPage } from './pages/Auth';
import { BudgetsPage } from './pages/Budgets';
import { DashboardPage } from './pages/Dashboard';
import { DebtsPage } from './pages/Debts';
import { GoalsPage } from './pages/Goals';
import { InboxPage } from './pages/Inbox';
import { RemindersPage } from './pages/Reminders';
import { DailyReminderPage } from './pages/DailyReminder';
import { ImportPage } from './pages/Import';
import { IntegrationsPage } from './pages/Integrations';
import { CategorizePage } from './pages/Categorize';
import { HoldingDetailPage, InvestmentsPage, MarketPage } from './pages/Investments';
import { ReportsPage } from './pages/Reports';
import { SpacesPage } from './pages/Spaces';
import { TransactionsPage } from './pages/Transactions';
import { WalletsPage } from './pages/Wallets';
import { WalletDetailPage } from './pages/WalletDetail';
import { NetWorthPage } from './pages/NetWorth';
import { ConverterPage } from './pages/Converter';
import { StreakPage } from './pages/Streak';

export function App() {
  return (
    <Routes>
      <Route path="/masuk" element={<LoginPage />} />
      <Route path="/daftar" element={<RegisterPage />} />
      <Route
        element={
          <SessionProvider onLoggedOut={() => {}} loading={<Spinner />} signedOut={<Navigate to="/masuk" replace />}>
            <Layout />
          </SessionProvider>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="kotak-masuk" element={<InboxPage />} />
        <Route path="transaksi" element={<TransactionsPage />} />
        <Route path="laporan" element={<ReportsPage />} />
        <Route path="anggaran" element={<BudgetsPage />} />
        <Route path="investasi" element={<InvestmentsPage />} />
        <Route path="investasi/:id" element={<HoldingDetailPage />} />
        <Route path="pasar" element={<MarketPage />} />
        <Route path="pengingat" element={<RemindersPage />} />
        <Route path="pengingat-harian" element={<DailyReminderPage />} />
        <Route path="impor" element={<ImportPage />} />
        <Route path="integrasi" element={<IntegrationsPage />} />
        <Route path="beri-kategori" element={<CategorizePage />} />
        <Route path="dompet" element={<WalletsPage />} />
        <Route path="dompet/:id" element={<WalletDetailPage />} />
        <Route path="kekayaan" element={<NetWorthPage />} />
        <Route path="kurs" element={<ConverterPage />} />
        <Route path="streak" element={<StreakPage />} />
        <Route path="tujuan" element={<GoalsPage />} />
        <Route path="hutang" element={<DebtsPage />} />
        <Route path="space" element={<SpacesPage />} />
        <Route path="akun" element={<AccountPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
