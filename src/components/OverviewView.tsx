import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Landmark,
  Plus,
  Repeat,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AnalyticsResponse, DashboardSnapshot } from '../types/finance.ts';
import { formatINR, formatShortINR, type AnalyticsPeriod } from '../lib/financeMath.ts';
import { authFetch } from '../lib/firebase.ts';

interface OverviewViewProps {
  data: DashboardSnapshot;
  onNavigate: (tab: string) => void;
  onOpenAddTransaction: () => void;
  onSeedSampleData: () => void;
  seeding: boolean;
}

const PALETTE = ['#00D084', '#845CF6', '#FF5428', '#F9C823', '#54B6FF'];

const PERIOD_OPTIONS: { value: AnalyticsPeriod; label: string }[] = [
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: '3m', label: 'Last 3 Months' },
  { value: '6m', label: 'Last 6 Months' },
  { value: 'year', label: 'This Year' },
  { value: 'all', label: 'All Time' },
  { value: 'custom', label: 'Custom Range' },
];

export function OverviewView({
  data,
  onNavigate,
  onOpenAddTransaction,
  onSeedSampleData,
  seeding,
}: OverviewViewProps) {
  const [period, setPeriod] = useState<AnalyticsPeriod>('month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const firstName = useMemo(() => {
    const raw = (data.user.displayName || '').trim();
    return raw ? raw.split(/\s+/)[0] : 'there';
  }, [data.user.displayName]);

  const loadAnalytics = useCallback(async () => {
    if (period === 'custom' && (!customFrom || !customTo)) return;
    setLoadingAnalytics(true);
    try {
      const qs = new URLSearchParams({ period });
      if (period === 'custom') {
        qs.set('from', customFrom);
        qs.set('to', customTo);
      }
      const res = await authFetch(`/api/analytics?${qs.toString()}`);
      if (!res.ok) return;
      const json = (await res.json()) as AnalyticsResponse;
      setAnalytics(json);
    } catch {
      // Keep previous snapshot-derived display gracefully if offline
    } finally {
      setLoadingAnalytics(false);
    }
  }, [period, customFrom, customTo]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, data.transactions.length, data.budgets.length, data.netWorthItems.length, data.accounts.length]);

  const metrics = useMemo(() => {
    if (analytics) {
      return {
        income: analytics.totals.income,
        expense: analytics.totals.expense,
        net: analytics.totals.netSavings,
        netWorth: analytics.netWorth.net,
        savingsRate: analytics.totals.savingsRate,
        budgetLeft: data.user.monthlyBudget - analytics.totals.expense,
        recurringMonthly: analytics.recurring.monthlyEquivalent,
        totalAccountBalance: analytics.totalAccountBalance,
        label: analytics.label,
      };
    }
    const assets = data.netWorthItems.filter((n) => n.kind === 'asset').reduce((s, n) => s + n.amount, 0);
    const liabilities = data.netWorthItems.filter((n) => n.kind === 'liability').reduce((s, n) => s + n.amount, 0);
    const totalAccountBalance = data.accounts.reduce((s, a) => s + a.currentBalance, 0);
    return {
      income: 0,
      expense: 0,
      net: 0,
      netWorth: assets - liabilities,
      savingsRate: 0,
      budgetLeft: data.user.monthlyBudget,
      recurringMonthly: 0,
      totalAccountBalance,
      label: 'This Month',
    };
  }, [analytics, data.netWorthItems, data.user.monthlyBudget, data.accounts]);

  const conversionBars = useMemo(() => {
    const total = Math.max(metrics.income, data.user.monthlyBudget, metrics.expense, 1);
    const saved = Math.max(0, metrics.income - metrics.expense);
    return [
      {
        label: 'Budget',
        pct: Math.max(18, Math.min(92, Math.round((data.user.monthlyBudget / total) * 86) || 18)),
        color: '#00D084',
        hatch: false,
        amount: data.user.monthlyBudget,
      },
      {
        label: 'Income',
        pct: Math.max(18, Math.min(96, Math.round((metrics.income / total) * 94))),
        color: '#845CF6',
        hatch: true,
        amount: metrics.income,
      },
      {
        label: 'Spent',
        pct: Math.max(18, Math.min(90, Math.round((metrics.expense / total) * 88))),
        color: '#FF5428',
        hatch: false,
        amount: metrics.expense,
      },
      {
        label: 'Saved',
        pct: Math.max(18, Math.min(86, Math.round((saved / total) * 92))),
        color: '#F9C823',
        hatch: false,
        amount: saved,
      },
    ];
  }, [metrics, data.user.monthlyBudget]);

  const performanceRows = useMemo(() => {
    const list = analytics?.categorySpending.slice(0, 5) ?? [];
    const maxVal = list[0]?.amount || 1;
    const colors = [
      { bar: 'bg-[#F9C823]', text: 'text-[#0B0B0D]' },
      { bar: 'bg-[#FF5428]', text: 'text-white' },
      { bar: 'bg-[#00D084]', text: 'text-[#0B0B0D]' },
      { bar: 'bg-hatch-violet', text: 'text-white' },
      { bar: 'bg-[#54B6FF]', text: 'text-[#0B0B0D]' },
    ];
    return list.map((item, i) => {
      const budget = data.budgets.find((b) => b.category === item.category)?.monthlyLimit;
      const pctOfMax = Math.max(28, Math.round((item.amount / maxVal) * 98));
      return {
        name: item.category,
        val: item.amount,
        pctOfMax,
        label: budget ? `${formatShortINR(item.amount)} / ${formatShortINR(budget)}` : formatINR(item.amount),
        style: colors[i % colors.length],
      };
    });
  }, [analytics, data.budgets]);

  const bubbles = useMemo(() => {
    const sorted = analytics?.categorySpending.slice(0, 5) ?? [];
    const presets = [
      { x: 112, y: 120, r: 60, fill: '#F9C823', text: '#0B0B0D' },
      { x: 198, y: 88, r: 45, fill: '#00D084', text: '#0B0B0D' },
      { x: 96, y: 202, r: 42, fill: '#FF5428', text: '#FFFFFF' },
      { x: 198, y: 170, r: 30, fill: '#54B6FF', text: '#0B0B0D' },
      { x: 158, y: 222, r: 24, fill: '#845CF6', text: '#FFFFFF' },
    ];
    return sorted.map((item, i) => ({
      cat: item.category,
      shortCat: item.category.split(' ')[0],
      amount: item.amount,
      share: item.pct.toFixed(1),
      ...presets[i],
    }));
  }, [analytics]);

  const activityBars = useMemo(() => {
    const months = (analytics?.monthlySeries ?? []).slice(-5);
    const maxVal = Math.max(...months.map((m) => Math.max(m.expense, m.income)), 1);
    return months.map((m, i) => ({
      key: m.month,
      label: m.label,
      income: m.income,
      expense: m.expense,
      color: PALETTE[i % PALETTE.length],
      hatch: i === Math.floor(months.length / 2),
      topPct: m.income > 0 ? Math.max(20, Math.round((m.income / maxVal) * 90)) : 12,
      botPct: m.expense > 0 ? Math.max(20, Math.round((m.expense / maxVal) * 90)) : 12,
    }));
  }, [analytics]);

  const activeMonthDetail = activityBars.find((m) => m.key === hoveredMonth);

  if (
    data.transactions.length === 0 &&
    data.goals.length === 0 &&
    data.netWorthItems.length === 0 &&
    data.accounts.length === 0
  ) {
    return (
      <div className="bento-card p-8 sm:p-12 text-center max-w-2xl mx-auto mt-8">
        <span className="inline-flex w-12 h-12 rounded-2xl bg-[#845CF6]/15 text-[#845CF6] items-center justify-center font-display font-bold text-xl">
          P
        </span>
        <h2 className="mt-4 font-display text-2xl sm:text-3xl font-bold text-[#0B0B0D]">
          Welcome to PaisaIQ, {firstName}
        </h2>
        <p className="mt-2.5 text-sm text-[#52525B] leading-relaxed max-w-md mx-auto">
          Your workspace is ready. Add your first real transaction, import a bank statement CSV, or optionally load a sample starter dataset to explore the dashboard.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenAddTransaction}
            className="paisa-btn-primary px-6 py-2.5 text-sm"
          >
            Log first transaction
          </button>
          <button
            type="button"
            onClick={onSeedSampleData}
            disabled={seeding}
            className="paisa-btn-soft px-6 py-2.5 text-sm"
          >
            {seeding ? 'Loading sample data…' : 'Try sample student data'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Greeting & Period Selector */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 px-1 pt-1">
        <div>
          <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#0B0B0D]">
            Good day, {firstName}
          </h1>
          <p className="text-xs sm:text-sm text-[#52525B] mt-0.5 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              Net worth <strong className="font-mono text-[#0B0B0D]">{formatINR(metrics.netWorth)}</strong>
            </span>
            <span className="text-[#9CA3AF]" aria-hidden="true">·</span>
            {metrics.budgetLeft >= 0 ? (
              <span>
                <strong className="font-mono text-[#00A86B]">{formatINR(metrics.budgetLeft)}</strong> left in budget
              </span>
            ) : (
              <span>
                <strong className="font-mono text-[#FF5428]">{formatINR(Math.abs(metrics.budgetLeft))}</strong> over budget
              </span>
            )}
            {metrics.recurringMonthly > 0 && (
              <>
                <span className="text-[#9CA3AF]" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Repeat className="w-3 h-3 text-[#845CF6]" />
                  {formatINR(metrics.recurringMonthly)}/mo recurring
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-black/[0.05] rounded-full shadow-[0_2px_8px_rgba(15,23,42,0.03)]">
            <Calendar className="w-3.5 h-3.5 text-[#52525B] shrink-0" />
            <select
              aria-label="Analytics time period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as AnalyticsPeriod)}
              className="bg-transparent text-xs font-medium text-[#0B0B0D] focus:outline-none pr-1"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {period === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                aria-label="Start date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="paisa-input min-h-[34px] py-1 px-2.5 text-xs w-auto rounded-full"
              />
              <span className="text-xs text-[#6B7280]">to</span>
              <input
                type="date"
                aria-label="End date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="paisa-input min-h-[34px] py-1 px-2.5 text-xs w-auto rounded-full"
              />
            </div>
          )}
        </div>
      </div>

      {/* Unusual spend alert banner (only shown when real SQL stats flag an outlier) */}
      {analytics && analytics.unusualSpends.length > 0 && (
        <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] px-4 py-3 flex items-start gap-2.5 text-xs text-[#92400E]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
          <div>
            <strong>Unusual spend noticed:</strong> {analytics.unusualSpends[0].merchant} (
            {formatINR(analytics.unusualSpends[0].amount)} on {analytics.unusualSpends[0].date}) —{' '}
            {analytics.unusualSpends[0].reason}.
          </div>
        </div>
      )}

      {/* Accounts Strip (when accounts are added) */}
      {data.accounts.length > 0 && (
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {data.accounts.slice(0, 4).map((acc) => (
            <div key={acc.id} className="bento-card px-4 py-3.5">
              <div className="flex items-center justify-between gap-2 text-xs text-[#6B7280]">
                <span className="truncate font-medium">{acc.name}</span>
                <Landmark className="w-3.5 h-3.5 shrink-0 text-[#845CF6]" />
              </div>
              <p className="mt-1.5 font-mono text-lg font-bold text-[#0B0B0D] tabular-nums">
                {formatINR(acc.currentBalance)}
              </p>
              <p className="text-[11px] uppercase tracking-wider text-[#9CA3AF] mt-0.5">{acc.type}</p>
            </div>
          ))}
        </section>
      )}

      {/* Main 2×2 Bento Grid */}
      <div className={`grid grid-cols-1 xl:grid-cols-12 gap-5 transition-opacity ${loadingAnalytics ? 'opacity-75' : 'opacity-100'}`}>
        {/* Top-Left Card: Financial Conversion Vertical Bars */}
        <section className="xl:col-span-6 bento-card p-6 sm:p-7 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-[#0B0B0D]">Cashflow Conversion</h2>
            <span className="text-xs text-[#6B7280] whitespace-nowrap">{metrics.label}</span>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-12 gap-6 items-end">
            <div className="sm:col-span-8 flex items-end justify-between gap-3 h-[216px] pt-6">
              {conversionBars.map((bar) => (
                <div
                  key={bar.label}
                  className="group flex-1 flex flex-col items-center justify-end h-full"
                >
                  <span className="font-mono text-[11px] font-semibold text-[#0B0B0D] mb-2 tabular-nums">
                    {formatShortINR(bar.amount)}
                  </span>
                  <div
                    className={`relative w-full max-w-[68px] rounded-[18px] transition-all duration-300 group-hover:-translate-y-0.5 ${
                      bar.hatch ? 'bg-hatch-violet' : ''
                    }`}
                    style={{
                      height: `${bar.pct}%`,
                      backgroundColor: bar.hatch ? undefined : bar.color,
                    }}
                    title={`${bar.label}: ${formatINR(bar.amount)}`}
                  >
                    <span className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 w-6 h-1 rounded-full bg-white/45" />
                  </div>
                  <span className="mt-2.5 text-[11px] font-medium text-[#52525B]">{bar.label}</span>
                </div>
              ))}
            </div>

            <div className="sm:col-span-4 grid grid-cols-3 sm:grid-cols-1 gap-3 sm:gap-5 text-left sm:text-right pb-2 sm:pb-4 border-t sm:border-t-0 border-[#F1F3F5] pt-4 sm:pt-0">
              <div>
                <p className="font-display text-2xl sm:text-3xl font-bold text-[#0B0B0D] tabular-nums leading-none">
                  {formatShortINR(metrics.income)}
                  <TrendingUp className="hidden sm:inline w-4 h-4 text-[#00D084] ml-1 -mt-2" />
                </p>
                <p className="text-[11px] text-[#6B7280] mt-1">Total income</p>
              </div>
              <div>
                <p className="font-display text-2xl sm:text-3xl font-bold text-[#0B0B0D] tabular-nums leading-none">
                  {formatShortINR(metrics.expense)}
                  <TrendingDown className="hidden sm:inline w-4 h-4 text-[#FF5428] ml-1 -mt-2" />
                </p>
                <p className="text-[11px] text-[#6B7280] mt-1">Total spent</p>
              </div>
              <div>
                <p className="font-display text-2xl sm:text-3xl font-bold text-[#0B0B0D] tabular-nums leading-none">
                  {metrics.savingsRate.toFixed(1)}%
                  <TrendingUp className="hidden sm:inline w-4 h-4 text-[#845CF6] ml-1 -mt-2" />
                </p>
                <p className="text-[11px] text-[#6B7280] mt-1">Savings rate</p>
              </div>
            </div>
          </div>
        </section>

        {/* Top-Right Card: Category Performance Horizontal Segmented Bars */}
        <section className="xl:col-span-6 bento-card p-6 sm:p-7 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-[#0B0B0D]">Category Performance</h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="paisa-btn-soft min-h-[34px] px-3.5 py-1.5 text-xs"
            >
              Edit budgets
            </button>
          </div>

          <div className="mt-6 space-y-4">
            {performanceRows.length === 0 ? (
              <p className="py-14 text-center text-sm text-[#6B7280]">
                No expenses recorded for {metrics.label.toLowerCase()}.
              </p>
            ) : (
              performanceRows.map((row) => (
                <div
                  key={row.name}
                  className="grid grid-cols-12 items-center gap-3 group"
                  onMouseEnter={() => setHoveredCat(row.name)}
                  onMouseLeave={() => setHoveredCat(null)}
                >
                  <span className="col-span-3 text-xs font-medium text-[#52525B] group-hover:text-[#0B0B0D] truncate transition-colors">
                    {row.name.split(' ')[0]}
                  </span>
                  <div className="col-span-9 h-8 bg-[#F4F5F7] rounded-[11px] p-0.5 flex items-center overflow-hidden">
                    <div
                      className="h-full flex items-center gap-0.5 transition-all duration-300"
                      style={{ width: `${row.pctOfMax}%` }}
                    >
                      <span className={`w-2 h-full rounded-[6px] shrink-0 ${row.style.bar}`} />
                      <span className={`w-4 h-full rounded-[6px] shrink-0 ${row.style.bar}`} />
                      <span
                        className={`flex-1 h-full rounded-[8px] flex items-center justify-end px-2.5 text-[11px] font-mono font-semibold whitespace-nowrap overflow-hidden tabular-nums ${row.style.bar} ${row.style.text}`}
                      >
                        {row.label}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Bottom-Left Card: Interactive Overlapping Bubble Breakdown */}
        <section className="xl:col-span-6 bento-card p-6 sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-[#0B0B0D]">Spending Breakdown</h2>
            <button
              type="button"
              onClick={onOpenAddTransaction}
              className="paisa-btn-soft min-h-[34px] px-3.5 py-1.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Add spend
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-7 flex items-center justify-center">
              {bubbles.length === 0 ? (
                <p className="py-16 text-sm text-[#6B7280]">No expenses recorded yet.</p>
              ) : (
                <svg viewBox="0 0 280 272" className="w-full max-w-[290px] h-auto">
                  {bubbles.map((b) => {
                    const isActive = hoveredCat === b.cat;
                    const isDimmed = hoveredCat !== null && !isActive;
                    return (
                      <g
                        key={b.cat}
                        onMouseEnter={() => setHoveredCat(b.cat)}
                        onMouseLeave={() => setHoveredCat(null)}
                        className="cursor-pointer transition-opacity duration-200"
                        style={{ opacity: isDimmed ? 0.35 : 1 }}
                      >
                        <circle
                          cx={b.x}
                          cy={b.y}
                          r={b.r}
                          fill={b.fill}
                          stroke="#FFFFFF"
                          strokeWidth={isActive ? '4.5' : '3'}
                        />
                        <text
                          x={b.x}
                          y={b.r > 40 ? b.y - 2 : b.y + 4}
                          textAnchor="middle"
                          fill={b.text}
                          fontSize={b.r > 40 ? '14' : '10.5'}
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {formatShortINR(b.amount)}
                        </text>
                        {b.r > 40 && (
                          <text
                            x={b.x}
                            y={b.y + 14}
                            textAnchor="middle"
                            fill={b.text}
                            fillOpacity="0.82"
                            fontSize="9.5"
                            fontWeight="600"
                            fontFamily="Manrope, sans-serif"
                          >
                            {b.shortCat}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>

            <div className="sm:col-span-5 grid grid-cols-1 gap-2">
              {bubbles.map((b) => {
                const active = hoveredCat === b.cat;
                return (
                  <div
                    key={b.cat}
                    onMouseEnter={() => setHoveredCat(b.cat)}
                    onMouseLeave={() => setHoveredCat(null)}
                    className={`rounded-2xl px-3.5 py-2.5 transition-colors cursor-default ${
                      active ? 'bg-[#F4F1FF]' : 'bg-[#F8F9FA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#52525B] truncate">{b.shortCat}</span>
                      <span className="font-mono font-semibold text-[#0B0B0D] tabular-nums">
                        {b.share}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-[#E5E7EB] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Number(b.share) * 1.4)}%`,
                          backgroundColor: b.fill,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom-Right Card: Mirrored Capsule Monthly Activity Bars (Real SQL Series) */}
        <section className="xl:col-span-6 bento-card p-6 sm:p-7 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-[#0B0B0D]">Monthly Activity</h2>
            <span className="text-xs font-mono text-[#52525B] tabular-nums">
              {activeMonthDetail
                ? `${activeMonthDetail.label}: +${formatShortINR(activeMonthDetail.income)} / −${formatShortINR(activeMonthDetail.expense)}`
                : activityBars.length > 0
                  ? `Last ${activityBars.length} active months`
                  : 'No history yet'}
            </span>
          </div>

          {activityBars.length === 0 ? (
            <p className="py-16 text-center text-sm text-[#6B7280]">
              Log income or expenses across months to compare monthly trends.
            </p>
          ) : (
            <div className="mt-6">
              <div className="relative flex items-center justify-around gap-3 h-[212px]">
                <div className="absolute left-0 right-0 top-1/2 border-t-2 border-dashed border-[#D1D5DB] pointer-events-none" />

                {activityBars.map((m) => {
                  const isHovered = hoveredMonth === m.key;
                  return (
                    <div
                      key={m.key}
                      onMouseEnter={() => setHoveredMonth(m.key)}
                      onMouseLeave={() => setHoveredMonth(null)}
                      className="flex-1 flex flex-col items-center h-full justify-center z-10 cursor-pointer"
                    >
                      <div className="w-full flex-1 flex items-end justify-center pb-1.5">
                        <div
                          className={`relative w-full max-w-[54px] rounded-[16px] transition-all duration-200 ${
                            m.hatch ? 'bg-hatch-violet' : ''
                          } ${isHovered ? 'scale-[1.04]' : ''}`}
                          style={{
                            height: `${m.topPct}%`,
                            backgroundColor: m.hatch ? undefined : m.color,
                          }}
                          title={`${m.label} income: ${formatINR(m.income)}`}
                        >
                          <span className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 w-5 h-1 rounded-full bg-white/45" />
                        </div>
                      </div>
                      <div className="w-full flex-1 flex items-start justify-center pt-1.5">
                        <div
                          className={`w-full max-w-[54px] rounded-[16px] border transition-colors ${
                            m.hatch ? 'bg-hatch-soft' : 'bg-[#F3F4F6]'
                          } ${isHovered ? 'border-[#845CF6]/50' : 'border-[#E5E7EB]'}`}
                          style={{ height: `${m.botPct}%` }}
                          title={`${m.label} spend: ${formatINR(m.expense)}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center justify-around text-xs font-medium text-[#52525B]">
                {activityBars.map((m) => (
                  <span
                    key={m.key}
                    className={hoveredMonth === m.key ? 'text-[#0B0B0D] font-semibold' : ''}
                  >
                    {m.label}
                  </span>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-5 text-[11px] text-[#6B7280]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2 rounded-xs bg-gradient-to-r from-[#00D084] via-[#845CF6] to-[#54B6FF]" />
                  Income (top bars)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2 rounded-xs bg-[#F3F4F6] border border-[#D1D5DB]" />
                  Spend (lower bars)
                </span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Compact Recent Transactions + Savings Goals Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bento-card p-6">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h3 className="font-display text-lg font-semibold text-[#0B0B0D]">Recent Transactions</h3>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-[#52525B] hover:text-[#0B0B0D] transition-colors whitespace-nowrap"
            >
              View ledger →
            </button>
          </div>
          <div className="divide-y divide-[#F1F3F5]">
            {data.transactions.slice(0, 5).map((tx) => (
              <div
                key={tx.id}
                className="py-3 px-2 -mx-2 rounded-xl hover:bg-[#F8F9FA] transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0B0B0D] truncate">{tx.merchant}</p>
                  <p className="text-xs text-[#6B7280] mt-0.5 truncate">
                    {tx.category} · {tx.paymentMethod} · {tx.date}
                  </p>
                </div>
                <span
                  className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                    tx.type === 'income'
                      ? 'text-[#00A86B]'
                      : tx.type === 'transfer'
                        ? 'text-[#52525B]'
                        : 'text-[#0B0B0D]'
                  }`}
                >
                  {tx.type === 'income' ? '+' : tx.type === 'transfer' ? '⇄ ' : '−'}
                  {formatINR(tx.amount)}
                </span>
              </div>
            ))}
            {data.transactions.length === 0 && (
              <p className="py-6 text-sm text-[#6B7280]">No transactions logged yet.</p>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 bento-card p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h3 className="font-display text-lg font-semibold text-[#0B0B0D]">Active Goals</h3>
            <button
              type="button"
              onClick={() => onNavigate('goals')}
              className="text-xs font-medium text-[#52525B] hover:text-[#0B0B0D] transition-colors whitespace-nowrap"
            >
              Manage →
            </button>
          </div>
          <div className="space-y-4">
            {data.goals.slice(0, 3).map((g, i) => {
              const pct =
                g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
              return (
                <div key={g.id}>
                  <div className="flex items-center justify-between text-sm gap-2">
                    <span className="font-medium text-[#0B0B0D] truncate">{g.title}</span>
                    <span className="font-mono text-xs text-[#52525B] tabular-nums shrink-0">
                      {formatShortINR(g.currentAmount)} / {formatShortINR(g.targetAmount)}
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 rounded-full bg-[#F1F3F5] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: PALETTE[i % PALETTE.length] }}
                    />
                  </div>
                </div>
              );
            })}
            {data.goals.length === 0 && (
              <p className="py-6 text-sm text-[#6B7280]">No active savings goals yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
