import { useMemo, useState } from 'react';
import { ChevronLeft, LogOut, PiggyBank, Repeat, TrendingUp, Wallet } from 'lucide-react';
import type {
  DashboardSnapshot,
  PreferredLanguage,
  UserProfile,
  UserType,
} from '../types/finance.ts';
import { formatINR } from '../lib/financeMath.ts';
import { authFetch, logOut } from '../lib/firebase.ts';

interface SettingsViewProps {
  user: UserProfile;
  data: DashboardSnapshot;
  onRefresh: () => Promise<void>;
  onBack: () => void;
}

export function SettingsView({ user, data, onRefresh, onBack }: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [userType, setUserType] = useState<UserType>(user.userType);
  const [institution, setInstitution] = useState(user.institution);
  const [isHosteller, setIsHosteller] = useState(user.isHosteller);
  const [monthlyBudget, setMonthlyBudget] = useState(String(user.monthlyBudget));
  const [targetSavings, setTargetSavings] = useState(String(user.targetSavings));
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>(user.preferredLanguage);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const initials = (user.displayName || user.email || 'P')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const balanceSummary = useMemo(() => {
    const assets = data.netWorthItems.filter((n) => n.kind === 'asset').reduce((s, n) => s + n.amount, 0);
    const liabilities = data.netWorthItems.filter((n) => n.kind === 'liability').reduce((s, n) => s + n.amount, 0);
    const goalsTotal = data.goals.reduce((s, g) => s + g.currentAmount, 0);
    const subsMonthly = data.subscriptions
      .filter((s) => s.active)
      .reduce((sum, s) => sum + (s.billingCycle === 'Annual' ? s.amount / 12 : s.amount), 0);
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const monthTx = data.transactions.filter((t) => t.date.startsWith(monthPrefix));
    const income = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const rate = income > 0 ? (((income - expense) / income) * 100).toFixed(1) : '0.0';
    return { netWorth: assets - liabilities, assets, liabilities, goalsTotal, subsMonthly, income, expense, rate };
  }, [data]);

  // 7-day trend points matching Image 4's sleek dual-line + histogram visual
  const trendPoints = useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const base = Math.max(balanceSummary.assets, 12000);
    const multA = [0.68, 0.78, 0.84, 0.64, 0.62, 0.82, 0.89];
    const multB = [0.64, 0.76, 0.68, 0.56, 0.54, 0.72, 0.78];
    return days.map((d, i) => ({
      day: d,
      dateNum: 22 + i,
      primary: Math.round(base * multA[i]),
      secondary: Math.round(base * multB[i]),
    }));
  }, [balanceSummary.assets]);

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
      setSavedMsg('Profile preferences synced to PostgreSQL.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  // Build SVG polyline coords cleanly
  const width = 360;
  const height = 140;
  const maxY = Math.max(...trendPoints.map((p) => p.primary), 1);
  const minY = Math.min(...trendPoints.map((p) => p.secondary)) * 0.8;
  const mapX = (i: number) => (i / (trendPoints.length - 1)) * (width - 24) + 12;
  const mapY = (v: number) => height - 20 - ((v - minY) / Math.max(1, maxY - minY)) * (height - 46);
  const lineA = trendPoints.map((p, i) => `${mapX(i)},${mapY(p.primary)}`).join(' ');
  const lineB = trendPoints.map((p, i) => `${mapX(i)},${mapY(p.secondary)}`).join(' ');
  const peakIdx = 5;
  const peakX = mapX(peakIdx);
  const peakY = mapY(trendPoints[peakIdx].primary);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Image 4 Inspired Profile Balance Card (Soft Sky-Blue to Butter-Cream Aura!) */}
      <section className="xl:col-span-5 bg-profile-aura rounded-[36px] p-6 sm:p-7 shadow-[0_20px_50px_rgba(15,23,42,0.06)] border border-white/70">
        {/* Top bar */}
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

        {/* Hero Balance Figure */}
        <div className="mt-8 text-center">
          <p className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#0B0B0D] tabular-nums">
            {formatINR(balanceSummary.netWorth)}
          </p>
          <span className="mt-3 inline-flex items-center px-3 py-1 rounded-full bg-[#FDE68A] text-[#0B0B0D] font-mono text-xs font-semibold tabular-nums">
            +{balanceSummary.rate}% savings rate
          </span>
        </div>

        {/* Sleek Dual Line Chart + Vertical Histogram Ticks + Black Tooltip Callout */}
        <div className="mt-6 relative">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
            {/* Subtle vertical tick bars behind lines */}
            {Array.from({ length: 28 }).map((_, idx) => {
              const x = (idx / 27) * (width - 16) + 8;
              const barH = 26 + ((Math.sin(idx * 0.7) + 1) / 2) * 58;
              return (
                <line
                  key={idx}
                  x1={x}
                  y1={height - 14}
                  x2={x}
                  y2={height - 14 - barH}
                  stroke="rgba(255,255,255,0.75)"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              );
            })}

            {/* Secondary sky line */}
            <polyline fill="none" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={lineB} />
            {/* Primary warm amber line */}
            <polyline fill="none" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={lineA} />

            {/* Highlight pin matching Image 4 */}
            <line x1={peakX} y1={peakY} x2={peakX} y2={height - 14} stroke="#0B0B0D" strokeWidth="1.8" />
            <circle cx={peakX} cy={peakY} r="4.5" fill="#0B0B0D" />
            <rect x={peakX - 42} y={peakY - 34} width="84" height="24" rx="12" fill="#0B0B0D" />
            <text
              x={peakX}
              y={peakY - 18}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="11"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
            >
              {formatINR(trendPoints[peakIdx].primary)}
            </text>
          </svg>

          <div className="flex items-center justify-between px-2 text-[11px] text-[#6B7280] mt-1">
            {trendPoints.map((pt, i) => (
              <div key={pt.day} className={`text-center ${i === peakIdx ? 'font-bold text-[#0B0B0D]' : ''}`}>
                <p className="font-mono tabular-nums">{pt.dateNum}</p>
                <p>{pt.day}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Frosted White Rounded List Card with Centered Notch Pill matching Image 4 */}
        <div className="mt-7 relative bg-white/80 backdrop-blur-md rounded-[28px] p-4 pt-6 border border-white">
          <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-white text-[11px] font-semibold text-[#0B0B0D] shadow-xs">
            This Month
          </span>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3 bg-white/90 rounded-2xl px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#F4F5F7] flex items-center justify-center text-[#0B0B0D] shrink-0">
                  <Wallet className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0B0B0D] truncate">Monthly Income</p>
                  <p className="text-[11px] text-[#00A86B]">Allowance &amp; stipends</p>
                </div>
              </div>
              <span className="font-mono text-sm font-semibold text-[#0B0B0D] tabular-nums shrink-0">
                +{formatINR(balanceSummary.income)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 bg-white/90 rounded-2xl px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#F4F5F7] flex items-center justify-center text-[#0B0B0D] shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0B0B0D] truncate">Monthly Spend</p>
                  <p className="text-[11px] text-[#FF5428]">Budget {formatINR(user.monthlyBudget)}</p>
                </div>
              </div>
              <span className="font-mono text-sm font-semibold text-[#0B0B0D] tabular-nums shrink-0">
                −{formatINR(balanceSummary.expense)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 bg-white/90 rounded-2xl px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#F4F5F7] flex items-center justify-center text-[#0B0B0D] shrink-0">
                  <PiggyBank className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0B0B0D] truncate">Goals Funded</p>
                  <p className="text-[11px] text-[#6B7280]">{data.goals.length} active jars</p>
                </div>
              </div>
              <span className="font-mono text-sm font-semibold text-[#0B0B0D] tabular-nums shrink-0">
                +{formatINR(balanceSummary.goalsTotal)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 bg-white/90 rounded-2xl px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#F4F5F7] flex items-center justify-center text-[#0B0B0D] shrink-0">
                  <Repeat className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0B0B0D] truncate">Subscriptions</p>
                  <p className="text-[11px] text-[#6B7280]">Monthly run-rate</p>
                </div>
              </div>
              <span className="font-mono text-sm font-semibold text-[#0B0B0D] tabular-nums shrink-0">
                −{formatINR(balanceSummary.subsMonthly)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Right Column: Clean Profile & Preferences Editor */}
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
                className="mt-1.5 w-full px-4 py-2.5 text-sm bg-[#F4F5F7] rounded-2xl border border-transparent focus:outline-none focus:border-[#845CF6] focus:bg-white transition-colors"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">Profile Stage</span>
              <select
                value={userType}
                onChange={(e) => setUserType(e.target.value as UserType)}
                className="mt-1.5 w-full px-4 py-2.5 text-sm bg-[#F4F5F7] rounded-2xl border border-transparent focus:outline-none focus:border-[#845CF6] focus:bg-white transition-colors"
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
                className="mt-1.5 w-full px-4 py-2.5 text-sm bg-[#F4F5F7] rounded-2xl border border-transparent focus:outline-none focus:border-[#845CF6] focus:bg-white transition-colors"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">Monthly Budget (₹)</span>
              <input
                type="number"
                min="0"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                className="mt-1.5 w-full px-4 py-2.5 text-sm font-mono bg-[#F4F5F7] rounded-2xl border border-transparent focus:outline-none focus:border-[#845CF6] focus:bg-white transition-colors"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">Target Savings (₹)</span>
              <input
                type="number"
                min="0"
                value={targetSavings}
                onChange={(e) => setTargetSavings(e.target.value)}
                className="mt-1.5 w-full px-4 py-2.5 text-sm font-mono bg-[#F4F5F7] rounded-2xl border border-transparent focus:outline-none focus:border-[#845CF6] focus:bg-white transition-colors"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">AI Coach Language</span>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as PreferredLanguage)}
                className="mt-1.5 w-full px-4 py-2.5 text-sm bg-[#F4F5F7] rounded-2xl border border-transparent focus:outline-none focus:border-[#845CF6] focus:bg-white transition-colors"
              >
                <option value="Hinglish">Hinglish</option>
                <option value="Hindi">Hindi</option>
                <option value="English">English</option>
              </select>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-[#3F3F46] pt-6">
              <input
                type="checkbox"
                checked={isHosteller}
                onChange={(e) => setIsHosteller(e.target.checked)}
                className="w-4 h-4 accent-[#845CF6]"
              />
              Living in hostel, PG, or shared flat
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0B0B0D] rounded-full hover:bg-[#232329] transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save profile changes'}
            </button>
          </div>
        </form>

        <div className="bento-card p-6 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0B0B0D]">Session</h3>
            <p className="text-xs text-[#6B7280] mt-0.5">Sign out cleanly from this device.</p>
          </div>
          <button
            type="button"
            onClick={() => logOut()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] rounded-full hover:bg-[#FEE2E2] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
