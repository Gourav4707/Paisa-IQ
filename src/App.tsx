import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Bell, Plus, Settings } from 'lucide-react';
import { auth, authFetch } from './lib/firebase.ts';
import type { DashboardSnapshot } from './types/finance.ts';
import { LandingPage } from './components/LandingPage.tsx';
import { LoginPage } from './components/LoginPage.tsx';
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
  | 'profile';

const PRIMARY_PILLS: { key: NavKey; label: string }[] = [
  { key: 'overview', label: 'Dashboard' },
  { key: 'transactions', label: 'Ledger' },
  { key: 'goals', label: 'Goals' },
  { key: 'splits', label: 'Splits' },
  { key: 'coach', label: 'AI Coach' },
  { key: 'academy', label: 'Academy' },
  { key: 'lab', label: 'Wealth Lab' },
];

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Unauthenticated routing: landing -> login
  const [unauthRoute, setUnauthRoute] = useState<'landing' | 'login'>('landing');
  const [prefillEmail, setPrefillEmail] = useState('');

  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [activeTab, setActiveTab] = useState<NavKey>('overview');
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
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#ECEEF0] flex items-center justify-center">
        <p className="text-sm font-medium text-[#52525B]">Loading PaisaIQ...</p>
      </div>
    );
  }

  if (!firebaseUser) {
    if (unauthRoute === 'login') {
      return (
        <LoginPage
          initialEmail={prefillEmail}
          authError={authError}
          onBack={() => setUnauthRoute('landing')}
        />
      );
    }
    return (
      <LandingPage
        onGoToLogin={(email) => {
          if (email) setPrefillEmail(email);
          setUnauthRoute('login');
        }}
      />
    );
  }

  const initials = (snapshot?.user.displayName || firebaseUser.displayName || firebaseUser.email || 'PQ')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="min-h-screen bg-[#ECEEF0] text-[#0B0B0D] flex flex-col">
      {/* Image 2 Inspired Centered Floating Pill Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#ECEEF0]/90 backdrop-blur-md">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 pt-4 pb-3 flex items-center justify-between gap-4">
          {/* Left brand badge pill */}
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="inline-flex items-center gap-2 bg-white px-4 py-2 rounded-full shadow-[0_2px_10px_rgba(15,23,42,0.04)] whitespace-nowrap shrink-0"
          >
            <span className="font-display text-base font-extrabold tracking-tight text-[#0B0B0D]">
              PAISAIQ
            </span>
          </button>

          {/* Center pill nav strip (active tab is solid black pill!) */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-1 bg-white p-1.5 rounded-full shadow-[0_2px_10px_rgba(15,23,42,0.04)]"
          >
            {PRIMARY_PILLS.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`px-4 py-2 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0B0B0D] text-white'
                      : 'text-[#52525B] hover:text-[#0B0B0D] hover:bg-[#F4F5F7]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right circular action icons matching Image 2 (Settings, Alerts/Subs, Monogram Profile) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleQuickAddTransaction}
              title="Add transaction"
              className="hidden sm:inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B0B0D] rounded-full hover:bg-[#232329] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('subscriptions')}
              aria-label="Subscriptions & renewals"
              title="Subscriptions"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shadow-[0_2px_10px_rgba(15,23,42,0.04)] ${
                activeTab === 'subscriptions'
                  ? 'bg-[#0B0B0D] text-white'
                  : 'bg-white text-[#0B0B0D] hover:bg-[#F4F5F7]'
              }`}
            >
              <Bell className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              aria-label="Profile settings"
              title="Profile settings"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shadow-[0_2px_10px_rgba(15,23,42,0.04)] ${
                activeTab === 'profile'
                  ? 'bg-[#845CF6] text-white'
                  : 'bg-white text-[#0B0B0D] hover:bg-[#F4F5F7]'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              aria-label="Open profile"
              className="w-10 h-10 rounded-full bg-[#0B0B0D] text-white font-display text-xs font-bold flex items-center justify-center hover:bg-[#232329] transition-colors"
            >
              {initials}
            </button>
          </div>
        </div>

        {/* Mobile scrollable pill strip */}
        <div className="lg:hidden px-4 pb-3 flex items-center gap-1.5 overflow-x-auto">
          {PRIMARY_PILLS.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'bg-[#0B0B0D] text-white' : 'bg-white text-[#52525B]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 pb-10 pt-2">
        {dataError && (
          <div className="mb-5 px-5 py-3 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-2xl flex items-center justify-between gap-3">
            <span>{dataError}</span>
            <button type="button" onClick={fetchDashboard} className="text-xs font-semibold underline shrink-0">
              Retry
            </button>
          </div>
        )}

        {loadingData && !snapshot ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-[290px] bento-card animate-pulse" />
            ))}
          </div>
        ) : snapshot ? (
          <>
            {activeTab === 'overview' && (
              <OverviewView
                data={snapshot}
                onNavigate={(k) => setActiveTab(k === 'settings' ? 'profile' : (k as NavKey))}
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
            {activeTab === 'profile' && (
              <SettingsView
                user={snapshot.user}
                data={snapshot}
                onRefresh={fetchDashboard}
                onBack={() => setActiveTab('overview')}
              />
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}
