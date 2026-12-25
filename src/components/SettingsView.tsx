import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  CreditCard,
  Landmark,
  LogOut,
  PiggyBank,
  Repeat,
  ShieldAlert,
  Smartphone,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  BankStatusResponse,
  BillingStatusResponse,
  DashboardSnapshot,
  PreferredLanguage,
  UserProfile,
  UserType,
} from '../types/finance.ts';
import { formatINR } from '../lib/financeMath.ts';
import { authFetch, logOut } from '../lib/firebase.ts';
import { clearOfflineQueueForUser } from '../lib/offlineQueue.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface SettingsViewProps {
  user: UserProfile;
  data: DashboardSnapshot;
  onRefresh: () => Promise<void>;
  onBack: () => void;
  onGoToTransactions: () => void;
}

export function SettingsView({
  user,
  data,
  onRefresh,
  onBack,
  onGoToTransactions,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [userType, setUserType] = useState<UserType>(user.userType);
  const [institution, setInstitution] = useState(user.institution);
  const [isHosteller, setIsHosteller] = useState(user.isHosteller);
  const [monthlyBudget, setMonthlyBudget] = useState(String(user.monthlyBudget));
  const [targetSavings, setTargetSavings] = useState(String(user.targetSavings));
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>(
    user.preferredLanguage,
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedDayIdx, setSelectedDayIdx] = useState(6);

  // Bank sync & billing status
  const [bankStatus, setBankStatus] = useState<BankStatusResponse | null>(null);
  const [billingStatus, setBillingStatus] = useState<BillingStatusResponse | null>(null);
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingMsg, setBillingMsg] = useState<string | null>(null);

  // Account deletion modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const initials = (user.displayName || user.email || 'P')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const loadStatuses = useCallback(async () => {
    try {
      const [bRes, pRes] = await Promise.all([
        authFetch('/api/bank/status'),
        authFetch('/api/billing/status'),
      ]);
      if (bRes.ok) setBankStatus((await bRes.json()) as BankStatusResponse);
      if (pRes.ok) setBillingStatus((await pRes.json()) as BillingStatusResponse);
    } catch {
      // Ignore quietly when offline
    }
  }, []);

  useEffect(() => {
    loadStatuses();
  }, [loadStatuses]);

  const balanceSummary = useMemo(() => {
    const assets = data.netWorthItems
      .filter((n) => n.kind === 'asset')
      .reduce((s, n) => s + n.amount, 0);
    const liabilities = data.netWorthItems
      .filter((n) => n.kind === 'liability')
      .reduce((s, n) => s + n.amount, 0);
    const goalsTotal = data.goals.reduce((s, g) => s + g.currentAmount, 0);
    const subsMonthly = data.subscriptions
      .filter((s) => s.active)
      .reduce((sum, s) => sum + (s.billingCycle === 'Annual' ? s.amount / 12 : s.amount), 0);
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const monthTx = data.transactions.filter((t) => t.date.startsWith(monthPrefix));
    const income = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const rate = income > 0 ? (((income - expense) / income) * 100).toFixed(1) : '0.0';
    return {
      netWorth: assets - liabilities,
      assets,
      liabilities,
      goalsTotal,
      subsMonthly,
      income,
      expense,
      rate,
    };
  }, [data]);

  // REAL trailing 7 calendar days derived directly from PostgreSQL transactions (zero simulated multipliers!)
  const trendPoints = useMemo(() => {
    const today = new Date();
    const byDate = new Map<string, { income: number; expense: number }>();
    for (const tx of data.transactions) {
      if (tx.type === 'transfer') continue;
      const cur = byDate.get(tx.date) ?? { income: 0, expense: 0 };
      if (tx.type === 'income') cur.income += tx.amount;
      else cur.expense += tx.amount;
      byDate.set(tx.date, cur);
    }

    return Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - i));
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}`;
      const bucket = byDate.get(ymd) ?? { income: 0, expense: 0 };
      return {
        ymd,
        day: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        dateNum: d.getDate(),
        income: Math.round(bucket.income * 100) / 100,
        expense: Math.round(bucket.expense * 100) / 100,
        net: Math.round((bucket.income - bucket.expense) * 100) / 100,
      };
    });
  }, [data.transactions]);

  const has7DayActivity = trendPoints.some((p) => p.income > 0 || p.expense > 0);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await authFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim(),
          userType,
          institution: institution.trim(),
          isHosteller,
          monthlyBudget: Math.max(0, parseFloat(monthlyBudget) || 0),
          targetSavings: Math.max(0, parseFloat(targetSavings) || 0),
          preferredLanguage,
          onboarded: true,
        }),
      });
      if (!res.ok) throw new Error('Could not save profile.');
      setSavedMsg('Profile preferences saved.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleStartTrial = async () => {
    setBillingBusy(true);
    setBillingMsg(null);
    setError(null);
    try {
      const res = await authFetch('/api/billing/trial', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not start free trial.');
      setBillingMsg('Your 7-day free trial is now active.');
      await loadStatuses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Trial activation failed.');
    } finally {
      setBillingBusy(false);
    }
  };

  const handlePaidPlan = async (plan: 'monthly' | 'annual') => {
    setBillingBusy(true);
    setBillingMsg(null);
    setError(null);
    try {
      const res = await authFetch('/api/billing/orders', {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Payment checkout is currently unavailable.');
      setBillingMsg(
        `Payment order ${json.orderId} created (${formatINR(json.amountPaise / 100)}). Complete verification through Razorpay Checkout once configured.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment order creation failed.');
    } finally {
      setBillingBusy(false);
    }
  };

  const handleCancelPlan = async () => {
    setBillingBusy(true);
    setBillingMsg(null);
    try {
      const res = await authFetch('/api/billing/cancel', { method: 'POST' });
      if (!res.ok) throw new Error('Could not cancel subscription.');
      setBillingMsg('Subscription marked as cancelled.');
      await loadStatuses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setBillingBusy(false);
    }
  };

  const handleSignOut = async () => {
    clearOfflineQueueForUser(user.uid);
    await logOut();
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeletingAccount(true);
    setError(null);
    try {
      const res = await authFetch('/api/me', { method: 'DELETE' });
      if (!res.ok) throw new Error('Unable to delete account right now.');
      clearOfflineQueueForUser(user.uid);
      await logOut();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account deletion failed.');
      setDeletingAccount(false);
    }
  };

  // Build SVG polyline coords for REAL 7-day income vs expense
  const width = 360;
  const height = 148;
  const pillW = 92;
  const maxVal = Math.max(...trendPoints.flatMap((p) => [p.income, p.expense]), 100);
  const mapX = (i: number) => (i / (trendPoints.length - 1)) * (width - 28) + 14;
  const mapY = (v: number) => height - 20 - (v / maxVal) * (height - 56);
  const incomeLine = trendPoints.map((p, i) => `${mapX(i)},${mapY(p.income)}`).join(' ');
  const expenseLine = trendPoints.map((p, i) => `${mapX(i)},${mapY(p.expense)}`).join(' ');

  const activeIdx = Math.min(Math.max(selectedDayIdx, 0), trendPoints.length - 1);
  const activePt = trendPoints[activeIdx];
  const activeX = mapX(activeIdx);
  const activeY = mapY(Math.max(activePt.income, activePt.expense));
  const pillX = Math.min(Math.max(activeX - pillW / 2, 4), width - pillW - 4);
  const pillY = Math.max(activeY - 34, 4);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Airy Sky-to-Cream Profile Balance Card */}
      <section className="xl:col-span-5 bg-profile-aura rounded-[32px] p-6 sm:p-7 shadow-[0_18px_48px_rgba(15,23,42,0.06)] border border-white/80">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to dashboard"
            className="w-10 h-10 rounded-2xl bg-white/85 backdrop-blur-sm flex items-center justify-center text-[#0B0B0D] hover:bg-white transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <p className="font-display text-sm font-semibold text-[#0B0B0D]">Profile Balance</p>
          <div className="w-10 h-10 rounded-2xl bg-[#0B0B0D] text-white flex items-center justify-center font-display font-bold text-sm">
            {initials}
          </div>
        </div>

        <div className="mt-7 text-center">
          <p className="font-display text-4xl sm:text-[46px] font-bold tracking-tight text-[#0B0B0D] tabular-nums leading-none">
            {formatINR(balanceSummary.netWorth)}
          </p>
          <span className="mt-3 inline-flex items-center px-3 py-1 rounded-full bg-[#FDE68A] text-[#0B0B0D] font-mono text-xs font-semibold tabular-nums">
            {balanceSummary.rate}% savings rate
          </span>
        </div>

        {/* Real 7-Day Daily Cashflow Chart */}
        <div className="mt-5 relative">
          {!has7DayActivity ? (
            <div className="py-10 text-center text-xs text-[#52525B] bg-white/50 rounded-2xl">
              No transactions logged in the past 7 days yet.
            </div>
          ) : (
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
              <polyline
                fill="none"
                stroke="#FF5428"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={expenseLine}
              />
              <polyline
                fill="none"
                stroke="#00A86B"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={incomeLine}
              />
              <line x1={activeX} y1={activeY} x2={activeX} y2={height - 14} stroke="#0B0B0D" strokeWidth="1.6" />
              <circle cx={activeX} cy={activeY} r="4.5" fill="#0B0B0D" />
              <rect x={pillX} y={pillY} width={pillW} height="24" rx="12" fill="#0B0B0D" />
              <text
                x={pillX + pillW / 2}
                y={pillY + 16}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="10.5"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                {activePt.net >= 0 ? '+' : ''}
                {formatINR(activePt.net)}
              </text>
            </svg>
          )}

          <div className="grid grid-cols-7 gap-1 text-[11px] text-[#52525B] mt-2">
            {trendPoints.map((pt, i) => (
              <button
                key={pt.ymd}
                type="button"
                onClick={() => setSelectedDayIdx(i)}
                className={`py-1 rounded-xl text-center transition-colors ${
                  i === activeIdx
                    ? 'font-bold text-[#0B0B0D] bg-white/75'
                    : 'hover:bg-white/45'
                }`}
              >
                <p className="font-mono tabular-nums">{pt.dateNum}</p>
                <p>{pt.day}</p>
              </button>
            ))}
          </div>
          {has7DayActivity && (
            <p className="mt-2 text-center text-[11px] text-[#52525B] tabular-nums">
              {activePt.day}: <span className="text-[#00A86B] font-semibold">+{formatINR(activePt.income)}</span> in ·{' '}
              <span className="text-[#FF5428] font-semibold">−{formatINR(activePt.expense)}</span> out
            </p>
          )}
        </div>

        <div className="mt-6 relative bg-white/80 backdrop-blur-md rounded-[26px] p-4 pt-6 border border-white">
          <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-white text-[11px] font-semibold text-[#0B0B0D] shadow-xs whitespace-nowrap">
            This Month
          </span>
          <div className="space-y-2.5">
            {[
              {
                icon: Wallet,
                title: 'Monthly Income',
                sub: 'Allowance & stipends',
                subClass: 'text-[#00A86B]',
                value: `+${formatINR(balanceSummary.income)}`,
              },
              {
                icon: TrendingUp,
                title: 'Monthly Spend',
                sub: `Budget ${formatINR(user.monthlyBudget)}`,
                subClass: 'text-[#FF5428]',
                value: `−${formatINR(balanceSummary.expense)}`,
              },
              {
                icon: PiggyBank,
                title: 'Goals Funded',
                sub: `${data.goals.length} active jars`,
                subClass: 'text-[#6B7280]',
                value: `+${formatINR(balanceSummary.goalsTotal)}`,
              },
              {
                icon: Repeat,
                title: 'Subscriptions',
                sub: 'Monthly run-rate',
                subClass: 'text-[#6B7280]',
                value: `−${formatINR(balanceSummary.subsMonthly)}`,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-center justify-between gap-3 bg-white/92 rounded-2xl px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#F4F5F7] flex items-center justify-center text-[#0B0B0D] shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B0B0D] truncate">{item.title}</p>
                      <p className={`text-[11px] ${item.subClass}`}>{item.sub}</p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#0B0B0D] tabular-nums shrink-0">
                    {item.value}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Right Column */}
      <div className="xl:col-span-7 space-y-5">
        <form onSubmit={handleSave} className="bento-card p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#0B0B0D]">Account Preferences</h2>
            <p className="text-xs text-[#6B7280] mt-1">
              Signed in as {user.email}. Changes persist in PostgreSQL and tune your AI Coach advice.
            </p>
          </div>

          {error && (
            <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-2xl px-4 py-3">
              {error}
            </p>
          )}
          {savedMsg && (
            <p className="text-xs text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl px-4 py-3">
              {savedMsg}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">Full Name</span>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="paisa-input mt-1.5"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">Profile Stage</span>
              <select
                value={userType}
                onChange={(e) => setUserType(e.target.value as UserType)}
                className="paisa-input mt-1.5"
              >
                <option value="Student">Student</option>
                <option value="Professional">Young Professional</option>
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-[#52525B]">College / Organization</span>
              <input
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="e.g., NIT Trichy / TCS"
                className="paisa-input mt-1.5"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">Monthly Budget (₹)</span>
              <input
                type="number"
                min="0"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                className="paisa-input mt-1.5 font-mono"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">Target Savings (₹)</span>
              <input
                type="number"
                min="0"
                value={targetSavings}
                onChange={(e) => setTargetSavings(e.target.value)}
                className="paisa-input mt-1.5 font-mono"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">AI Coach Language</span>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as PreferredLanguage)}
                className="paisa-input mt-1.5"
              >
                <option value="Hinglish">Hinglish</option>
                <option value="Hindi">Hindi</option>
                <option value="English">English</option>
              </select>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-[#3F3F46] pt-4 sm:pt-6 cursor-pointer">
              <input
                type="checkbox"
                checked={isHosteller}
                onChange={(e) => setIsHosteller(e.target.checked)}
                className="w-4 h-4 accent-[#845CF6] rounded"
              />
              Living in hostel, PG, or shared flat
            </label>
          </div>

          <div className="pt-2">
            <button type="submit" disabled={saving} className="paisa-btn-primary px-6 py-2.5 text-sm">
              {saving ? 'Saving…' : 'Save profile changes'}
            </button>
          </div>
        </form>

        {/* Bank Sync (Account Aggregator) Status */}
        <section className="bento-card p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-[#845CF6]" />
              <h3 className="font-display text-base font-semibold text-[#0B0B0D]">
                Bank Connections (Account Aggregator)
              </h3>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F4F5F7] text-[#52525B]">
              {bankStatus?.configured ? 'Configured' : 'Pending credentials'}
            </span>
          </div>
          <p className="text-xs text-[#6B7280] leading-relaxed">
            {bankStatus?.message ||
              'Production bank connections are disabled until Account Aggregator provider credentials are configured. Use CSV statement import or manual entry in the Ledger tab.'}
          </p>
          <button
            type="button"
            onClick={onGoToTransactions}
            className="paisa-btn-soft text-xs px-4 py-2"
          >
            Import bank CSV statement
          </button>
        </section>

        {/* Subscription & Billing */}
        <section className="bento-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#0B0B0D]" />
              <h3 className="font-display text-base font-semibold text-[#0B0B0D]">
                PaisaIQ Plan &amp; Billing
              </h3>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F4F1FF] text-[#6D28D9] capitalize">
              {billingStatus?.subscription.entitled
                ? `${billingStatus.subscription.plan} · ${billingStatus.subscription.status}`
                : 'Free tier'}
            </span>
          </div>

          {billingMsg && (
            <p className="text-xs text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl px-3.5 py-2.5">
              {billingMsg}
            </p>
          )}

          <p className="text-xs text-[#6B7280] leading-relaxed">
            {billingStatus?.message ||
              'Start a 7-day free trial or subscribe monthly (₹99) or annually (₹799) via Razorpay once provider credentials are enabled.'}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={billingBusy || billingStatus?.subscription.plan === 'trial'}
              onClick={handleStartTrial}
              className="rounded-2xl border border-[#E5E7EB] p-3 text-left hover:bg-[#F8F9FA] disabled:opacity-50 transition-colors"
            >
              <p className="text-xs font-bold text-[#0B0B0D]">7-Day Trial</p>
              <p className="font-mono text-sm font-bold text-[#00A86B] mt-0.5">₹0</p>
              <p className="text-[11px] text-[#6B7280]">No card required</p>
            </button>

            <button
              type="button"
              disabled={billingBusy || !billingStatus?.configured}
              onClick={() => handlePaidPlan('monthly')}
              className="rounded-2xl border border-[#E5E7EB] p-3 text-left hover:bg-[#F8F9FA] disabled:opacity-50 transition-colors"
            >
              <p className="text-xs font-bold text-[#0B0B0D]">Monthly Pro</p>
              <p className="font-mono text-sm font-bold text-[#0B0B0D] mt-0.5">₹99 / mo</p>
              <p className="text-[11px] text-[#6B7280]">
                {billingStatus?.configured ? 'Pay via Razorpay' : 'Pending keys'}
              </p>
            </button>

            <button
              type="button"
              disabled={billingBusy || !billingStatus?.configured}
              onClick={() => handlePaidPlan('annual')}
              className="rounded-2xl border border-[#845CF6]/40 bg-[#FAF8FF] p-3 text-left hover:bg-[#F4F1FF] disabled:opacity-50 transition-colors"
            >
              <p className="text-xs font-bold text-[#0B0B0D]">Annual Pro</p>
              <p className="font-mono text-sm font-bold text-[#845CF6] mt-0.5">₹799 / yr</p>
              <p className="text-[11px] text-[#6B7280]">
                {billingStatus?.configured ? 'Save 33%' : 'Pending keys'}
              </p>
            </button>
          </div>

          {billingStatus?.subscription.entitled && (
            <button
              type="button"
              onClick={handleCancelPlan}
              disabled={billingBusy}
              className="text-xs font-medium text-[#DC2626] hover:underline"
            >
              Cancel subscription
            </button>
          )}
        </section>

        {/* Install PWA Row */}
        <section className="bento-card p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[#F4F5F7] flex items-center justify-center text-[#0B0B0D]">
              <Smartphone className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-display text-base font-semibold text-[#0B0B0D]">Install App</h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Add PaisaIQ to your home screen for offline entry &amp; fast launch.
              </p>
            </div>
          </div>
          <PWAInstallButton />
        </section>

        {/* Session & Danger Zone */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bento-card p-5 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0B0B0D]">Session</h3>
              <p className="text-xs text-[#6B7280] mt-0.5">Sign out cleanly.</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B0B0D] bg-[#F4F5F7] rounded-full hover:bg-[#E5E7EB] transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>

          <div className="bento-card p-5 flex items-center justify-between gap-3 border border-[#FECACA]/60">
            <div>
              <h3 className="font-display text-base font-semibold text-[#991B1B]">Delete Account</h3>
              <p className="text-xs text-[#6B7280] mt-0.5">Erase all data permanently.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDeleteConfirmText('');
                setShowDeleteModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] rounded-full hover:bg-[#FEE2E2] transition-colors whitespace-nowrap"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>
        </div>
      </div>

      {/* Delete Account Confirmation Modal */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm permanent account deletion"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="font-display text-lg font-bold text-[#991B1B]">
              Permanently delete your account?
            </h3>
            <p className="text-sm text-[#52525B] leading-relaxed">
              This permanently removes your profile, transactions, budgets, goals, splits, subscriptions, net worth entries, and login account. This action cannot be undone.
            </p>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">
                Type <strong>DELETE</strong> to confirm
              </span>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="paisa-input mt-1 font-mono"
              />
            </label>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="paisa-btn-soft px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] rounded-full hover:bg-[#B91C1C] disabled:opacity-45"
              >
                {deletingAccount ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
