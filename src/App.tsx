import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  Calculator,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Repeat,
  Settings,
  Target,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import type { DashboardSnapshot } from './types/finance.ts';
import { LandingPage } from './components/LandingPage.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { TransactionsView } from './components/TransactionsView.tsx';
import { GoalsNetWorthView } from './components/GoalsNetWorthView.tsx';
import { SplitsView } from './components/SplitsView.tsx';
import { SubscriptionsView } from './components/SubscriptionsView.tsx';
import { CoachView } from './components/CoachView.tsx';
import { AcademyView } from './components/AcademyView.tsx';
import { WealthLabView } from './components/WealthLabView.tsx';
import { SettingsView } from './components/SettingsView.tsx';

type NavKey =
  | 'overview'
  | 'transactions'
  | 'goals'
  | 'splits'
  | 'subscriptions'
  | 'coach'
  | 'academy'
  | 'lab'
  | 'settings';

const NAV_ITEMS: { key: NavKey; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'transactions', label: 'Transactions & Budgets', icon: Wallet },
  { key: 'goals', label: 'Goals & Net Worth', icon: Target },
  { key: 'splits', label: 'Split Expenses', icon: Users },
  { key: 'subscriptions', label: 'Subscriptions', icon: Repeat },
  { key: 'coach', label: 'AI Money Coach', icon: MessageSquare },
  { key: 'academy', label: 'Financial Academy', icon: BookOpen },
  { key: 'lab', label: 'Wealth Lab', icon: Calculator },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [activeTab, setActiveTab] = useState<NavKey>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [addTxTrigger, setAddTxTrigger] = useState(0);

  useEffect(() => {
    const unsub = onAuthStateChanged(
      auth,
      (user) => {
        setFirebaseUser(user);
        setAuthReady(true);
      },
      (err) => {
        setAuthError(err.message);
        setAuthReady(true);
      },
    );
    return () => unsub();
  }, []);

  const fetchDashboard = useCallback(async () => {
    setLoadingData(true);
    setDataError(null);
    try {
      const res = await authFetch('/api/dashboard');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load workspace.');
      setSnapshot(json as DashboardSnapshot);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to load workspace data.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (firebaseUser) {
      fetchDashboard();
    } else {
      setSnapshot(null);
    }
  }, [firebaseUser, fetchDashboard]);

  const handleSeedDemo = async () => {
    setSeeding(true);
    setDataError(null);
    try {
      const res = await authFetch('/api/seed-demo', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load sample data.');
      if (json.snapshot) setSnapshot(json.snapshot);
      else await fetchDashboard();
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Could not load sample data.');
    } finally {
      setSeeding(false);
    }
  };

  const handleQuickAddTransaction = () => {
    setAddTxTrigger((n) => n + 1);
    setActiveTab('transactions');
    setMobileMenuOpen(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F8F7] flex items-center justify-center">
        <p className="text-sm font-medium text-[#4D615C]">Loading PaisaIQ...</p>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LandingPage authError={authError} />;
  }

  const activeNavMeta = NAV_ITEMS.find((n) => n.key === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#112420] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/35 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[256px] bg-white border-r border-[#E2E8E5] flex flex-col transition-transform lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-6 flex items-center justify-between border-b border-[#EEF2F0]">
          <button
            type="button"
            onClick={() => {
              setActiveTab('overview');
              setMobileMenuOpen(false);
            }}
            className="font-display text-xl font-bold tracking-tight text-[#064E46] whitespace-nowrap"
          >
            PaisaIQ
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1 text-[#4D615C]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTab(item.key);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#EDF5F3] text-[#064E46]'
                    : 'text-[#4D615C] hover:bg-[#F6F8F7] hover:text-[#0E221E]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#EEF2F0]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0E221E] truncate">
                {snapshot?.user.displayName || firebaseUser.displayName || 'Account'}
              </p>
              <p className="text-[11px] text-[#64748B] truncate">{firebaseUser.email}</p>
            </div>
            <button
              type="button"
              onClick={() => logOut()}
              aria-label="Sign out"
              className="p-1.5 text-[#64748B] hover:text-[#DC2626] shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E2E8E5] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-[#4D615C] hover:text-[#0E221E]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-lg font-semibold text-[#0E221E] truncate">
              {activeNavMeta.label}
            </h1>
          </div>

          <button
            type="button"
            onClick={handleQuickAddTransaction}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add transaction
          </button>
        </header>

        <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {dataError && (
            <div className="mb-5 px-4 py-3 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-center justify-between gap-3">
              <span>{dataError}</span>
              <button
                type="button"
                onClick={fetchDashboard}
                className="text-xs font-semibold underline shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {loadingData && !snapshot ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 bg-white border border-[#E2E8E5] rounded-xl animate-pulse" />
              ))}
            </div>
          ) : snapshot ? (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  data={snapshot}
                  onNavigate={(k) => setActiveTab(k as NavKey)}
                  onOpenAddTransaction={handleQuickAddTransaction}
                  onSeedSampleData={handleSeedDemo}
                  seeding={seeding}
                />
              )}
              {activeTab === 'transactions' && (
                <TransactionsView
                  key={`tx-${addTxTrigger}`}
                  transactions={snapshot.transactions}
                  budgets={snapshot.budgets}
                  onRefresh={fetchDashboard}
                  openAddTrigger={addTxTrigger}
                />
              )}
              {activeTab === 'goals' && (
                <GoalsNetWorthView
                  goals={snapshot.goals}
                  netWorthItems={snapshot.netWorthItems}
                  onRefresh={fetchDashboard}
                />
              )}
              {activeTab === 'splits' && (
                <SplitsView splits={snapshot.splits} onRefresh={fetchDashboard} />
              )}
              {activeTab === 'subscriptions' && (
                <SubscriptionsView
                  subscriptions={snapshot.subscriptions}
                  onRefresh={fetchDashboard}
                />
              )}
              {activeTab === 'coach' && (
                <CoachView defaultLanguage={snapshot.user.preferredLanguage} />
              )}
              {activeTab === 'academy' && (
                <AcademyView
                  progress={snapshot.academyProgress}
                  onRefresh={fetchDashboard}
                />
              )}
              {activeTab === 'lab' && (
                <WealthLabView
                  virtualCash={snapshot.user.virtualCash}
                  positions={snapshot.paperPositions}
                  trades={snapshot.paperTrades}
                  onRefresh={fetchDashboard}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsView user={snapshot.user} onRefresh={fetchDashboard} />
              )}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
