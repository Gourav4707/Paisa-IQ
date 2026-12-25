import { useMemo, useState } from 'react';
import { Calendar, ChevronDown, Plus, TrendingDown, TrendingUp } from 'lucide-react';
import type { DashboardSnapshot } from '../types/finance.ts';
import { formatINR, formatShortINR } from '../lib/financeMath.ts';

interface OverviewViewProps {
  data: DashboardSnapshot;
  onNavigate: (tab: string) => void;
  onOpenAddTransaction: () => void;
  onSeedSampleData: () => void;
  seeding: boolean;
}

const PALETTE = ['#00D084', '#845CF6', '#FF5428', '#F9C823', '#54B6FF'];

export function OverviewView({
  data,
  onNavigate,
  onOpenAddTransaction,
  onSeedSampleData,
  seeding,
}: OverviewViewProps) {
  const [timeframe, setTimeframe] = useState<'month' | 'all'>('month');
  const monthPrefix = useMemo(() => new Date().toISOString().slice(0, 7), []);

  const activeTx = useMemo(() => {
    if (timeframe === 'all') return data.transactions;
    return data.transactions.filter((t) => t.date.startsWith(monthPrefix));
  }, [data.transactions, monthPrefix, timeframe]);

  const metrics = useMemo(() => {
    const income = activeTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = activeTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const net = income - expense;
    const assets = data.netWorthItems.filter((n) => n.kind === 'asset').reduce((s, n) => s + n.amount, 0);
    const liabilities = data.netWorthItems.filter((n) => n.kind === 'liability').reduce((s, n) => s + n.amount, 0);
    const netWorth = assets - liabilities;
    const savingsRate = income > 0 ? Math.max(0, Math.round(((income - expense) / income) * 100)) : 0;
    const budgetPct = data.user.monthlyBudget > 0 ? Math.min(100, Math.round((expense / data.user.monthlyBudget) * 100)) : 0;
    return { income, expense, net, netWorth, savingsRate, budgetPct };
  }, [activeTx, data.netWorthItems, data.user.monthlyBudget]);

  // Top-left EONIX-style 4 vertical pillar bars: Budget Conversion Funnel
  const conversionBars = useMemo(() => {
    const total = Math.max(metrics.income, data.user.monthlyBudget, 1);
    const saved = Math.max(0, metrics.income - metrics.expense);
    const goalsTotal = data.goals.reduce((s, g) => s + g.currentAmount, 0);
    const raw = [
      { label: 'Budget', pct: Math.min(95, Math.round((data.user.monthlyBudget / total) * 70) || 28), color: '#00D084', hatch: false, amount: data.user.monthlyBudget },
      { label: 'Income', pct: 86, color: '#845CF6', hatch: true, amount: metrics.income },
      { label: 'Spent', pct: Math.max(24, Math.min(82, Math.round((metrics.expense / total) * 90))), color: '#FF5428', hatch: false, amount: metrics.expense },
      { label: 'Saved', pct: Math.max(28, Math.min(76, Math.round((saved / total) * 95))), color: '#F9C823', hatch: false, amount: saved + (goalsTotal > 0 ? 0 : 0) },
    ];
    return raw;
  }, [metrics, data.user.monthlyBudget, data.goals]);

  // Top-right EONIX-style horizontal segmented performance bars
  const performanceRows = useMemo(() => {
    const catTotals = new Map<string, number>();
    for (const t of activeTx) {
      if (t.type === 'expense') {
        catTotals.set(t.category, (catTotals.get(t.category) || 0) + t.amount);
      }
    }
    const sorted = Array.from(catTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const maxVal = sorted[0]?.[1] || 1;
    const colors = [
      { bar: 'bg-[#F9C823]', text: 'text-[#0B0B0D]' },
      { bar: 'bg-[#FF5428]', text: 'text-white' },
      { bar: 'bg-[#00D084]', text: 'text-[#0B0B0D]' },
      { bar: 'bg-hatch-violet', text: 'text-white' },
      { bar: 'bg-[#54B6FF]', text: 'text-[#0B0B0D]' },
    ];
    return sorted.map(([name, val], i) => {
      const budget = data.budgets.find((b) => b.category === name)?.monthlyLimit;
      const pctOfMax = Math.max(28, Math.round((val / maxVal) * 96));
      return {
        name,
        val,
        pctOfMax,
        label: budget ? `${formatShortINR(val)} / ${formatShortINR(budget)}` : formatINR(val),
        style: colors[i % colors.length],
      };
    });
  }, [activeTx, data.budgets]);

  // Bottom-left EONIX-style overlapping bubble chart (spending categories)
  const bubbles = useMemo(() => {
    const catTotals = new Map<string, number>();
    for (const t of activeTx) {
      if (t.type === 'expense') {
        catTotals.set(t.category, (catTotals.get(t.category) || 0) + t.amount);
      }
    }
    const sorted = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1]);
    const grandTotal = sorted.reduce((s, [, v]) => s + v, 0) || 1;
    const presets = [
      { x: 112, y: 120, r: 58, fill: '#F9C823', text: '#0B0B0D', lx: 56, ly: 52 },
      { x: 196, y: 90, r: 44, fill: '#00D084', text: '#0B0B0D', lx: 214, ly: 32 },
      { x: 96, y: 198, r: 42, fill: '#FF5428', text: '#FFFFFF', lx: 18, ly: 170 },
      { x: 198, y: 170, r: 28, fill: '#54B6FF', text: '#0B0B0D', lx: 222, ly: 204 },
      { x: 158, y: 218, r: 24, fill: '#845CF6', text: '#FFFFFF', lx: 162, ly: 248 },
    ];
    return sorted.slice(0, 5).map(([cat, amount], i) => {
      const p = presets[i];
      return {
        cat,
        shortCat: cat.split(' ')[0],
        amount,
        share: ((amount / grandTotal) * 100).toFixed(1),
        ...p,
      };
    });
  }, [activeTx]);

  // Bottom-right EONIX-style mirrored capsule activity bars (5 recent months)
  const activityBars = useMemo(() => {
    const now = new Date();
    const months: { key: string; label: string; expense: number; income: number; color: string; hatch: boolean }[] = [];
    for (let i = 4; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = d.toISOString().slice(0, 7);
      const label = d.toLocaleDateString('en-IN', { month: 'short' });
      const txInMonth = data.transactions.filter((t) => t.date.startsWith(key));
      const expense = txInMonth.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
      const income = txInMonth.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
      months.push({
        key,
        label,
        expense,
        income,
        color: PALETTE[(4 - i) % PALETTE.length],
        hatch: i === 2,
      });
    }
    const maxVal = Math.max(...months.map((m) => Math.max(m.expense, m.income)), 1);
    return months.map((m) => ({
      ...m,
      topPct: m.income > 0 ? Math.max(24, Math.round((m.income / maxVal) * 90)) : 20,
      botPct: m.expense > 0 ? Math.max(24, Math.round((m.expense / maxVal) * 90)) : 22,
    }));
  }, [data.transactions]);

  if (data.transactions.length === 0 && data.goals.length === 0 && data.netWorthItems.length === 0) {
    return (
      <div className="bento-card p-10 text-center max-w-2xl mx-auto mt-8">
        <span className="inline-flex w-12 h-12 rounded-2xl bg-[#845CF6]/15 text-[#845CF6] items-center justify-center font-display font-bold text-xl">
          P
        </span>
        <h2 className="mt-4 font-display text-2xl font-bold text-[#0B0B0D]">
          Welcome to PaisaIQ, {data.user.displayName.split(' ')[0] || 'there'}
        </h2>
        <p className="mt-2.5 text-sm text-[#6B7280] leading-relaxed">
          Your PostgreSQL workspace is ready. Load a realistic Indian student starter dataset or record your first transaction to illuminate your dashboard bento charts.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onSeedSampleData}
            disabled={seeding}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0B0B0D] rounded-full hover:bg-[#232329] transition-colors disabled:opacity-60"
          >
            {seeding ? 'Loading sample data...' : 'Load sample student data'}
          </button>
          <button
            type="button"
            onClick={onOpenAddTransaction}
            className="px-6 py-2.5 text-sm font-medium text-[#0B0B0D] bg-[#F3F4F6] rounded-full hover:bg-[#E5E7EB] transition-colors"
          >
            Log first transaction
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Main 2×2 EONIX-style Bento Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Top-Left Card: Financial Conversion Vertical Bars */}
        <section className="xl:col-span-6 bento-card p-6 sm:p-7 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-[#0B0B0D]">Cashflow Conversion</h2>
            <button
              type="button"
              onClick={() => setTimeframe((t) => (t === 'month' ? 'all' : 'month'))}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#0B0B0D] bg-[#F4F5F7] rounded-full hover:bg-[#E5E7EB] transition-colors whitespace-nowrap"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{timeframe === 'month' ? 'This Month' : 'All Time'}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#6B7280]" />
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-12 gap-6 items-end">
            {/* 4 Colored Pillar Bars */}
            <div className="sm:col-span-8 flex items-end justify-between gap-3 h-[210px] pt-6">
              {conversionBars.map((bar) => (
                <div key={bar.label} className="flex-1 flex flex-col items-center justify-end h-full">
                  <span className="font-mono text-xs font-semibold text-[#0B0B0D] mb-2 tabular-nums">
                    {bar.pct}%
                  </span>
                  <div
                    className={`w-full max-w-[68px] rounded-[18px] transition-all duration-300 ${
                      bar.hatch ? 'bg-hatch-violet' : ''
                    }`}
                    style={{
                      height: `${bar.pct}%`,
                      backgroundColor: bar.hatch ? undefined : bar.color,
                    }}
                    title={`${bar.label}: ${formatINR(bar.amount)}`}
                  />
                  <span className="mt-2 text-[11px] font-medium text-[#6B7280]">{bar.label}</span>
                </div>
              ))}
            </div>

            {/* Right-aligned bold stacked numeric figures matching Image 2 */}
            <div className="sm:col-span-4 space-y-5 text-left sm:text-right pb-4">
              <div>
                <p className="font-display text-3xl font-bold text-[#0B0B0D] tabular-nums leading-none">
                  {formatShortINR(metrics.income)}
                  <TrendingUp className="inline w-4 h-4 text-[#00D084] ml-1 -mt-2" />
                </p>
                <p className="text-[11px] text-[#6B7280] mt-1">Total income</p>
              </div>
              <div>
                <p className="font-display text-3xl font-bold text-[#0B0B0D] tabular-nums leading-none">
                  {formatShortINR(metrics.expense)}
                  <TrendingDown className="inline w-4 h-4 text-[#FF5428] ml-1 -mt-2" />
                </p>
                <p className="text-[11px] text-[#6B7280] mt-1">Total spent</p>
              </div>
              <div>
                <p className="font-display text-3xl font-bold text-[#0B0B0D] tabular-nums leading-none">
                  {metrics.savingsRate}%
                  <TrendingUp className="inline w-4 h-4 text-[#845CF6] ml-1 -mt-2" />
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
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#0B0B0D] bg-[#F4F5F7] rounded-full hover:bg-[#E5E7EB] transition-colors whitespace-nowrap"
            >
              Edit budgets
            </button>
          </div>

          <div className="mt-6 space-y-4">
            {performanceRows.length === 0 ? (
              <p className="py-14 text-center text-sm text-[#6B7280]">
                Log an expense to populate your segmented category bars.
              </p>
            ) : (
              performanceRows.map((row) => (
                <div key={row.name} className="grid grid-cols-12 items-center gap-3">
                  <span className="col-span-3 text-xs font-medium text-[#6B7280] truncate">
                    {row.name.split(' ')[0]}
                  </span>
                  <div className="col-span-9 h-8 bg-[#F4F5F7] rounded-[10px] p-0.5 flex items-center overflow-hidden">
                    <div
                      className="h-full flex items-center gap-0.5"
                      style={{ width: `${row.pctOfMax}%` }}
                    >
                      <span className={`w-2 h-full rounded-[6px] shrink-0 ${row.style.bar}`} />
                      <span className={`w-4 h-full rounded-[6px] shrink-0 ${row.style.bar}`} />
                      <span
                        className={`flex-1 h-full rounded-[8px] flex items-center justify-end px-2.5 text-[11px] font-mono font-semibold whitespace-nowrap overflow-hidden ${row.style.bar} ${row.style.text}`}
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

        {/* Bottom-Left Card: Overlapping Bubble Breakdown (matching Support Tickets in Image 2) */}
        <section className="xl:col-span-6 bento-card p-6 sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-[#0B0B0D]">Spending Breakdown</h2>
            <button
              type="button"
              onClick={onOpenAddTransaction}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium text-[#0B0B0D] bg-[#F4F5F7] rounded-full hover:bg-[#E5E7EB] transition-colors whitespace-nowrap"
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
                <svg viewBox="0 0 280 270" className="w-full max-w-[290px] h-auto">
                  {bubbles.map((b) => (
                    <g key={b.cat}>
                      <circle cx={b.x} cy={b.y} r={b.r} fill={b.fill} stroke="#FFFFFF" strokeWidth="3" />
                      <text
                        x={b.x}
                        y={b.y + 4}
                        textAnchor="middle"
                        fill={b.text}
                        fontSize={b.r > 40 ? '14' : '11'}
                        fontWeight="700"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {formatShortINR(b.amount)}
                      </text>
                    </g>
                  ))}
                </svg>
              )}
            </div>

            <div className="sm:col-span-5 grid grid-cols-1 gap-2.5">
              {bubbles.map((b) => (
                <div key={b.cat} className="rounded-2xl bg-[#F8F9FA] px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#52525B] truncate">{b.shortCat}</span>
                    <span className="font-mono font-semibold text-[#0B0B0D] tabular-nums">
                      {b.share}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-[#E5E7EB] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, Number(b.share) * 1.4)}%`, backgroundColor: b.fill }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom-Right Card: Mirrored Capsule Monthly Activity Bars (matching User Activity in Image 2) */}
        <section className="xl:col-span-6 bento-card p-6 sm:p-7 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-[#0B0B0D]">Monthly Activity</h2>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#52525B] bg-[#F4F5F7] rounded-full">
              Last 5 months
            </span>
          </div>

          <div className="mt-6">
            <div className="relative flex items-center justify-around gap-3 h-[210px]">
              {/* Center dashed horizon divider */}
              <div className="absolute left-0 right-0 top-1/2 border-t-2 border-dashed border-[#D1D5DB] pointer-events-none" />

              {activityBars.map((m) => (
                <div key={m.key} className="flex-1 flex flex-col items-center h-full justify-center z-10">
                  {/* Top half: Income */}
                  <div className="w-full flex-1 flex items-end justify-center pb-1.5">
                    <div
                      className={`w-full max-w-[54px] rounded-[16px] transition-all ${m.hatch ? 'bg-hatch-violet' : ''}`}
                      style={{
                        height: `${m.topPct}%`,
                        backgroundColor: m.hatch ? undefined : m.color,
                      }}
                      title={`${m.label} income: ${formatINR(m.income)}`}
                    />
                  </div>
                  {/* Bottom half: Expense socket */}
                  <div className="w-full flex-1 flex items-start justify-center pt-1.5">
                    <div
                      className={`w-full max-w-[54px] rounded-[16px] border border-[#E5E7EB] ${m.hatch ? 'bg-hatch-soft' : 'bg-[#F3F4F6]'}`}
                      style={{ height: `${m.botPct}%` }}
                      title={`${m.label} spend: ${formatINR(m.expense)}`}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-around text-xs font-medium text-[#6B7280]">
              {activityBars.map((m) => (
                <span key={m.key}>{m.label}</span>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-[11px] text-[#6B7280]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#845CF6]" /> Income (top bars)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#E5E7EB]" /> Spend (lower bars)
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Compact Recent Transactions + Savings Goals Strip below the 2x2 Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bento-card p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h3 className="font-display text-lg font-semibold text-[#0B0B0D]">Recent Transactions</h3>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-[#52525B] hover:text-[#0B0B0D]"
            >
              View ledger →
            </button>
          </div>
          <div className="divide-y divide-[#F1F3F5]">
            {data.transactions.slice(0, 5).map((tx) => (
              <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0B0B0D] truncate">{tx.merchant}</p>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    {tx.category} · {tx.paymentMethod} · {tx.date}
                  </p>
                </div>
                <span
                  className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                    tx.type === 'income' ? 'text-[#00A86B]' : 'text-[#0B0B0D]'
                  }`}
                >
                  {tx.type === 'income' ? '+' : '−'}
                  {formatINR(tx.amount)}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 bento-card p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h3 className="font-display text-lg font-semibold text-[#0B0B0D]">Active Goals</h3>
            <button
              type="button"
              onClick={() => onNavigate('goals')}
              className="text-xs font-medium text-[#52525B] hover:text-[#0B0B0D]"
            >
              Manage →
            </button>
          </div>
          <div className="space-y-4">
            {data.goals.slice(0, 3).map((g, i) => {
              const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
              return (
                <div key={g.id}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-[#0B0B0D] truncate">{g.title}</span>
                    <span className="font-mono text-xs text-[#52525B] tabular-nums">
                      {formatShortINR(g.currentAmount)} / {formatShortINR(g.targetAmount)}
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 rounded-full bg-[#F1F3F5] overflow-hidden">
                    <div
                      className="h-full rounded-full"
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
