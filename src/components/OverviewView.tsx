import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowUpRight, Plus, TrendingDown, TrendingUp } from 'lucide-react';
import type { DashboardSnapshot } from '../types/finance.ts';
import { formatINR, formatShortINR } from '../lib/financeMath.ts';

interface OverviewViewProps {
  data: DashboardSnapshot;
  onNavigate: (tab: string) => void;
  onOpenAddTransaction: () => void;
  onSeedSampleData: () => void;
  seeding: boolean;
}

export function OverviewView({
  data,
  onNavigate,
  onOpenAddTransaction,
  onSeedSampleData,
  seeding,
}: OverviewViewProps) {
  const monthPrefix = useMemo(() => new Date().toISOString().slice(0, 7), []);
  const currentMonthTx = useMemo(
    () => data.transactions.filter((t) => t.date.startsWith(monthPrefix)),
    [data.transactions, monthPrefix],
  );

  const metrics = useMemo(() => {
    const income = currentMonthTx
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);
    const expense = currentMonthTx
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);
    const netCashflow = income - expense;
    const assets = data.netWorthItems
      .filter((n) => n.kind === 'asset')
      .reduce((s, n) => s + n.amount, 0);
    const liabilities = data.netWorthItems
      .filter((n) => n.kind === 'liability')
      .reduce((s, n) => s + n.amount, 0);
    const netWorth = assets - liabilities;
    const savingsRate = income > 0 ? Math.max(0, Math.round(((income - expense) / income) * 100)) : 0;

    // Velocity forecast
    const now = new Date();
    const dayOfMonth = Math.max(1, now.getDate());
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const projectedExpense = Math.round((expense / dayOfMonth) * daysInMonth);

    return { income, expense, netCashflow, netWorth, assets, liabilities, savingsRate, projectedExpense, daysInMonth, dayOfMonth };
  }, [currentMonthTx, data.netWorthItems]);

  const dailySeries = useMemo(() => {
    const map = new Map<string, { date: string; label: string; expense: number; income: number }>();
    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      map.set(iso, { date: iso, label, expense: 0, income: 0 });
    }
    for (const t of data.transactions) {
      const slot = map.get(t.date);
      if (slot) {
        if (t.type === 'expense') slot.expense += t.amount;
        else slot.income += t.amount;
      }
    }
    return Array.from(map.values());
  }, [data.transactions]);

  const categorySpend = useMemo(() => {
    const totals = new Map<string, number>();
    for (const t of currentMonthTx) {
      if (t.type === 'expense') {
        totals.set(t.category, (totals.get(t.category) || 0) + t.amount);
      }
    }
    return Array.from(totals.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
  }, [currentMonthTx]);

  const budgetAlerts = useMemo(() => {
    const totals = new Map<string, number>();
    for (const t of currentMonthTx) {
      if (t.type === 'expense') {
        totals.set(t.category, (totals.get(t.category) || 0) + t.amount);
      }
    }
    return data.budgets
      .map((b) => {
        const spent = totals.get(b.category) || 0;
        const pct = b.monthlyLimit > 0 ? Math.round((spent / b.monthlyLimit) * 100) : 0;
        return { ...b, spent, pct };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [currentMonthTx, data.budgets]);

  const overOrNearBudgets = budgetAlerts.filter((b) => b.pct >= 80);

  if (data.transactions.length === 0 && data.goals.length === 0 && data.netWorthItems.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-10 text-center max-w-2xl mx-auto mt-6">
        <h2 className="font-display text-2xl font-bold text-[#0E221E]">
          Welcome to PaisaIQ, {data.user.displayName.split(' ')[0] || 'there'}
        </h2>
        <p className="mt-3 text-sm text-[#4D615C] leading-relaxed">
          Your PostgreSQL workspace is ready. Log your first income or expense, or load a starter student dataset with sample transactions, budgets, hostel splits, goals, and subscriptions to explore right away.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onSeedSampleData}
            disabled={seeding}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {seeding ? 'Loading sample data...' : 'Load sample student data'}
          </button>
          <button
            type="button"
            onClick={onOpenAddTransaction}
            className="px-5 py-2.5 text-sm font-medium text-[#112420] bg-white border border-[#CFD8D4] rounded-lg hover:bg-[#F6F8F7] transition-colors whitespace-nowrap"
          >
            Log first transaction
          </button>
        </div>
      </div>
    );
  }

  const budgetUsagePct =
    data.user.monthlyBudget > 0 ? Math.round((metrics.expense / data.user.monthlyBudget) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Monthly Net Cashflow</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#0E221E] tabular-nums">
            {formatINR(metrics.netCashflow)}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B] flex items-center gap-1.5">
            {metrics.netCashflow >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5 text-[#16A34A]" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-[#DC2626]" />
            )}
            <span>{metrics.savingsRate}% savings rate this month</span>
          </p>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Monthly Income</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#16A34A] tabular-nums">
            {formatINR(metrics.income)}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B]">
            Target savings: {formatINR(data.user.targetSavings)}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Monthly Spend</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#0E221E] tabular-nums">
            {formatINR(metrics.expense)}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B]">
            {budgetUsagePct}% of {formatINR(data.user.monthlyBudget)} budget
          </p>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Net Worth</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#064E46] tabular-nums">
            {formatINR(metrics.netWorth)}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B]">
            {formatShortINR(metrics.assets)} assets · {formatShortINR(metrics.liabilities)} debt
          </p>
        </div>
      </section>

      {/* Spend velocity / alert strip */}
      {(overOrNearBudgets.length > 0 || metrics.projectedExpense > data.user.monthlyBudget) && (
        <section className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#78350F]">
                Budget watch · Projected month-end spend {formatINR(metrics.projectedExpense)}
              </p>
              <p className="text-xs text-[#92400E] mt-0.5">
                {overOrNearBudgets.length > 0
                  ? `${overOrNearBudgets.map((b) => `${b.category} (${b.pct}%)`).join(', ')} nearing or exceeding monthly limits.`
                  : `At day ${metrics.dayOfMonth} of ${metrics.daysInMonth}, your current pace exceeds your ${formatINR(data.user.monthlyBudget)} limit.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className="text-xs font-semibold text-[#78350F] hover:text-[#451A03] underline whitespace-nowrap shrink-0"
          >
            Adjust budgets
          </button>
        </section>
      )}

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E2E8E5] rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0E221E]">14-Day Cashflow</h2>
              <p className="text-xs text-[#64748B] mt-0.5">Daily spending vs. income recorded</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#4D615C]">
              <span>Income</span>
              <span className="text-[#064E46] font-medium">Expense</span>
            </div>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#064E46" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#064E46" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#16A34A" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECF0EE" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => (v >= 1000 ? `₹${(v / 1000).toFixed(0)}k` : `₹${v}`)}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => formatINR(Number(value))}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#E2E8E5',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area type="monotone" dataKey="income" name="Income" stroke="#16A34A" strokeWidth={2} fill="url(#incomeFill)" />
                <Area type="monotone" dataKey="expense" name="Expense" stroke="#064E46" strokeWidth={2} fill="url(#expenseFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E2E8E5] rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0E221E]">Top Categories</h2>
              <p className="text-xs text-[#64748B] mt-0.5">This month’s largest expense buckets</p>
            </div>
          </div>
          {categorySpend.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-sm text-[#64748B]">
              No expenses recorded this month yet.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categorySpend} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECF0EE" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => formatShortINR(Number(v))}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={96}
                    tick={{ fontSize: 11, fill: '#334642' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => formatINR(Number(value))}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#E2E8E5',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="amount" name="Spent" fill="#064E46" radius={[0, 6, 6, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Recent Transactions + Goals & Budgets */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E2E8E5] rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="font-display text-lg font-semibold text-[#0E221E]">Recent Transactions</h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onOpenAddTransaction}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#064E46] hover:underline whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#0E221E] whitespace-nowrap"
              >
                View all
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#EEF2F0]">
            {data.transactions.slice(0, 7).map((tx) => (
              <div key={tx.id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0E221E] truncate">{tx.merchant}</p>
                  <p className="text-xs text-[#64748B] mt-0.5 truncate">
                    {tx.category} · {tx.paymentMethod} · {tx.date}
                  </p>
                </div>
                <p
                  className={`font-mono text-sm font-medium tabular-nums shrink-0 ${
                    tx.type === 'income' ? 'text-[#16A34A]' : 'text-[#0E221E]'
                  }`}
                >
                  {tx.type === 'income' ? '+' : '−'}
                  {formatINR(tx.amount)}
                </p>
              </div>
            ))}
            {data.transactions.length === 0 && (
              <p className="py-8 text-sm text-[#64748B] text-center">No transactions yet.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="font-display text-lg font-semibold text-[#0E221E]">Savings Goals</h2>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="text-xs font-medium text-[#64748B] hover:text-[#0E221E] whitespace-nowrap"
              >
                Manage
              </button>
            </div>
            <div className="space-y-4">
              {data.goals.slice(0, 3).map((g) => {
                const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
                return (
                  <div key={g.id}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-[#0E221E] truncate">{g.title}</span>
                      <span className="font-mono text-xs text-[#4D615C] tabular-nums shrink-0">
                        {formatShortINR(g.currentAmount)} / {formatShortINR(g.targetAmount)}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full bg-[#EDF2EF] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#064E46] rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-[#64748B]">{pct}% funded · {g.category}</p>
                  </div>
                );
              })}
              {data.goals.length === 0 && (
                <p className="text-sm text-[#64748B] py-4">Add your first savings goal to track progress.</p>
              )}
            </div>
          </div>

          <div className="bg-white border border-[#E2E8E5] rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="font-display text-lg font-semibold text-[#0E221E]">Budget Health</h2>
              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="text-xs font-medium text-[#64748B] hover:text-[#0E221E] whitespace-nowrap"
              >
                Edit limits
              </button>
            </div>
            <div className="space-y-3.5">
              {budgetAlerts.slice(0, 4).map((b) => {
                const barColor =
                  b.pct >= 100 ? 'bg-[#DC2626]' : b.pct >= 80 ? 'bg-[#D97706]' : 'bg-[#16A34A]';
                const statusLabel = b.pct >= 100 ? 'Exceeded' : b.pct >= 80 ? 'Near limit' : 'On track';
                return (
                  <div key={b.id}>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium text-[#0E221E]">{b.category}</span>
                      <span className="font-mono text-[#4D615C] tabular-nums">
                        {formatINR(b.spent)} / {formatINR(b.monthlyLimit)} · {statusLabel}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full bg-[#EDF2EF] rounded-full overflow-hidden">
                      <div
                        className={`h-full ${barColor} rounded-full`}
                        style={{ width: `${Math.min(100, b.pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              {budgetAlerts.length === 0 && (
                <p className="text-sm text-[#64748B] py-2">No category budgets configured yet.</p>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
