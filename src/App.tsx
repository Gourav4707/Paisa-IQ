import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Bell, Plus, Settings } from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import type { DashboardSnapshot } from './types/finance.ts';
import {
  clearOfflineQueueForUser,
  flushOfflineQueue,
  readOfflineQueue,
  type PendingOfflineTransaction,
} from './lib/offlineQueue.ts';
import { useOnlineStatus } from './hooks/useOnlineStatus.ts';
import { OfflineBanner } from './components/OfflineBanner.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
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

  const [unauthRoute, setUnauthRoute] = useState<'landing' | 'login'>('landing');
  const [prefillEmail, setPrefillEmail] = useState('');

  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [activeTab, setActiveTab] = useState<NavKey>(() => {
    if (typeof window !== 'undefined') {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (
        tabParam &&
        ['overview', 'transactions', 'goals', 'splits', 'subscriptions', 'coach', 'academy', 'lab', 'profile'].includes(
          tabParam,
        )
      ) {
        return tabParam as NavKey;
      }
    }
    return 'overview';
  });
  const [addTxTrigger, setAddTxTrigger] = useState(0);

  const online = useOnlineStatus();
  const [pendingOffline, setPendingOffline] = useState<PendingOfflineTransaction[]>([]);
  const [syncingOffline, setSyncingOffline] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(
      auth,
      (user) => {
        if (!user) {
          clearOfflineQueueForUser();
          setPendingOffline([]);
        } else {
          setPendingOffline(readOfflineQueue(user.uid));
        }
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
      if (res.status === 401 && json.code === 'TOKEN_EXPIRED') {
        setAuthError('Your session expired. Please sign in again.');
        clearOfflineQueueForUser();
        await logOut();
        return;
      }
      if (!res.ok) throw new Error(json.error || 'Failed to load workspace.');
      setSnapshot(json as DashboardSnapshot);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to load workspace data.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  const handleSyncOffline = useCallback(async () => {
    if (!firebaseUser || !online) return;
    const queue = readOfflineQueue(firebaseUser.uid);
    if (queue.length === 0) return;
    setSyncingOffline(true);
    try {
      const result = await flushOfflineQueue(firebaseUser.uid, async (item) => {
        const res = await authFetch('/api/transactions', {
          method: 'POST',
          body: JSON.stringify({
            type: item.type,
            amount: item.amount,
            category: item.category,
            merchant: item.merchant,
            note: item.note,
            paymentMethod: item.paymentMethod,
            accountId: item.accountId,
            toAccountId: item.toAccountId,
            date: item.date,
            source: 'manual',
            clientRequestId: item.clientRequestId,
            isRecurring: item.isRecurring,
            recurrenceRule: item.recurrenceRule,
          }),
        });
        return { ok: res.ok, status: res.status };
      });
      setPendingOffline(result.remaining);
      if (result.synced > 0) {
        await fetchDashboard();
      }
    } finally {
      setSyncingOffline(false);
    }
  }, [firebaseUser, online, fetchDashboard]);

  useEffect(() => {
    if (firebaseUser) {
      fetchDashboard();
    } else {
      setSnapshot(null);
    }
  }, [firebaseUser, fetchDashboard]);

  // Auto-flush offline queue when connectivity returns
  useEffect(() => {
    if (firebaseUser && online && pendingOffline.length > 0 && !syncingOffline) {
      handleSyncOffline();
    }
  }, [firebaseUser, online, pendingOffline.length, syncingOffline, handleSyncOffline]);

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
      <div className="min-h-[100dvh] bg-[#ECEEF0] flex flex-col items-center justify-center gap-3">
        <span className="w-11 h-11 rounded-2xl bg-[#0B0B0D] text-white font-display font-bold text-lg inline-flex items-center justify-center shadow-sm">
          P
        </span>
        <p className="text-sm font-medium text-[#52525B]">Loading PaisaIQ…</p>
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
    <div className="min-h-[100dvh] bg-[#ECEEF0] text-[#0B0B0D] flex flex-col">
      {/* Centered Floating Pill Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#ECEEF0]/90 backdrop-blur-md border-b border-black/[0.03]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 pt-3.5 pb-2.5 flex items-center justify-between gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="inline-flex items-center gap-2 bg-white px-3.5 sm:px-4 py-2 rounded-full border border-black/[0.045] shadow-[0_2px_10px_rgba(15,23,42,0.035)] hover:bg-[#FAFAFC] transition-colors whitespace-nowrap shrink-0"
          >
            <span className="w-6 h-6 rounded-full bg-[#0B0B0D] text-white inline-flex items-center justify-center font-display text-xs font-bold shrink-0">
              P
            </span>
            <span className="font-display text-[15px] font-bold tracking-tight text-[#0B0B0D]">
              PaisaIQ
            </span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-1 bg-white p-1.5 rounded-full border border-black/[0.045] shadow-[0_2px_10px_rgba(15,23,42,0.035)]"
          >
            {PRIMARY_PILLS.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`px-4 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0B0B0D] text-white shadow-xs'
                      : 'text-[#52525B] hover:text-[#0B0B0D] hover:bg-[#F4F5F7]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={handleQuickAddTransaction}
              title="Add transaction"
              aria-label="Add transaction"
              className="inline-flex items-center justify-center gap-1 w-10 h-10 sm:w-auto sm:px-4 sm:py-2 text-xs font-semibold text-white bg-[#0B0B0D] rounded-full hover:bg-[#232329] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="hidden sm:inline">Add</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('subscriptions')}
              aria-label="Subscriptions & renewals"
              title="Subscriptions"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors border border-black/[0.045] shadow-[0_2px_10px_rgba(15,23,42,0.035)] ${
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
              className={`hidden sm:flex w-10 h-10 rounded-full items-center justify-center transition-colors border border-black/[0.045] shadow-[0_2px_10px_rgba(15,23,42,0.035)] ${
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
              className={`w-10 h-10 rounded-full font-display text-xs font-bold flex items-center justify-center transition-colors ${
                activeTab === 'profile'
                  ? 'bg-[#845CF6] text-white'
                  : 'bg-[#0B0B0D] text-white hover:bg-[#232329]'
              }`}
            >
              {initials}
            </button>
          </div>
        </div>

        <div className="lg:hidden px-4 pb-3 pt-0.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {PRIMARY_PILLS.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                aria-current={active ? 'page' : undefined}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#0B0B0D] text-white border-[#0B0B0D]'
                    : 'bg-white text-[#52525B] border-black/[0.045]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 pb-10 pt-2">
        <OfflineBanner
          online={online}
          pendingCount={pendingOffline.length}
          syncing={syncingOffline}
          onSync={handleSyncOffline}
        />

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
                uid={firebaseUser.uid}
                accounts={snapshot.accounts}
                transactions={snapshot.transactions}
                budgets={snapshot.budgets}
                pendingOffline={pendingOffline}
                onPendingChange={setPendingOffline}
                onSyncOffline={handleSyncOffline}
                online={online}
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
                onGoToTransactions={() => setActiveTab('transactions')}
              />
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}
