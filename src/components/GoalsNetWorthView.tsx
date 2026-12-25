import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, Trash2 } from 'lucide-react';
import type { NetWorthItemRecord, SavingsGoalRecord } from '../types/finance.ts';
import { formatINR } from '../lib/financeMath.ts';
import { authFetch } from '../lib/firebase.ts';

interface GoalsNetWorthViewProps {
  goals: SavingsGoalRecord[];
  netWorthItems: NetWorthItemRecord[];
  onRefresh: () => Promise<void>;
}

export function GoalsNetWorthView({ goals, netWorthItems, onRefresh }: GoalsNetWorthViewProps) {
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [goalCategory, setGoalCategory] = useState('Emergency');
  const [savingGoal, setSavingGoal] = useState(false);

  const [nwKind, setNwKind] = useState<'asset' | 'liability'>('asset');
  const [nwName, setNwName] = useState('');
  const [nwAmount, setNwAmount] = useState('');
  const [nwCategory, setNwCategory] = useState('Cash & Bank');
  const [savingNw, setSavingNw] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const totals = useMemo(() => {
    const assets = netWorthItems.filter((n) => n.kind === 'asset').reduce((s, n) => s + n.amount, 0);
    const liabilities = netWorthItems.filter((n) => n.kind === 'liability').reduce((s, n) => s + n.amount, 0);
    return { assets, liabilities, netWorth: assets - liabilities };
  }, [netWorthItems]);

  const chartData = useMemo(
    () => [
      { label: 'Assets', value: totals.assets, color: '#00D084' },
      { label: 'Liabilities', value: totals.liabilities, color: '#FF5428' },
      { label: 'Net Worth', value: Math.max(0, totals.netWorth), color: '#845CF6' },
    ],
    [totals],
  );

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const target = parseFloat(targetAmount);
    const current = parseFloat(currentAmount || '0');
    if (!title.trim() || !Number.isFinite(target) || target <= 0) {
      setError('Enter a goal title and positive target amount.');
      return;
    }
    setSavingGoal(true);
    try {
      const res = await authFetch('/api/goals', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          targetAmount: target,
          currentAmount: Math.max(0, current),
          targetDate,
          category: goalCategory,
        }),
      });
      if (!res.ok) throw new Error('Failed to create savings goal.');
      setTitle('');
      setTargetAmount('');
      setCurrentAmount('');
      setTargetDate('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create goal.');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleContribute = async (goal: SavingsGoalRecord, addAmount: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/goals/${goal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ currentAmount: Math.min(goal.targetAmount * 2, goal.currentAmount + addAmount) }),
      });
      if (!res.ok) throw new Error('Could not update goal progress.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDeleteGoal = async (id: number) => {
    try {
      await authFetch(`/api/goals/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch {
      setError('Failed to delete goal.');
    }
  };

  const handleAddNw = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const amt = parseFloat(nwAmount);
    if (!nwName.trim() || !Number.isFinite(amt) || amt < 0) {
      setError('Enter a valid item name and amount.');
      return;
    }
    setSavingNw(true);
    try {
      const res = await authFetch('/api/networth', {
        method: 'POST',
        body: JSON.stringify({
          kind: nwKind,
          name: nwName.trim(),
          amount: amt,
          category: nwCategory,
        }),
      });
      if (!res.ok) throw new Error('Failed to add entry.');
      setNwName('');
      setNwAmount('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save item.');
    } finally {
      setSavingNw(false);
    }
  };

  const handleDeleteNw = async (id: number) => {
    try {
      await authFetch(`/api/networth/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch {
      setError('Failed to delete item.');
    }
  };

  return (
    <div className="space-y-8">
      {error && (
        <div className="px-4 py-3 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-2xl">
          {error}
        </div>
      )}

      {/* Savings Goals */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0B0B0D]">Savings Goals</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Track emergency funds, gadgets, trips, and semester targets with quick top-ups.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {goals.map((g) => {
            const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
            const remaining = Math.max(0, g.targetAmount - g.currentAmount);
            return (
              <div key={g.id} className="bento-card p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold text-[#0B0B0D] truncate">{g.title}</h3>
                      <p className="text-xs text-[#6B7280] mt-0.5">
                        {g.category}{g.targetDate ? ` · Target ${g.targetDate}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteGoal(g.id)}
                      aria-label={`Delete ${g.title}`}
                      className="p-1 text-[#6B7280] hover:text-[#FF5428]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="mt-4 font-mono text-xl font-semibold text-[#0B0B0D] tabular-nums">
                    {formatINR(g.currentAmount)}
                    <span className="text-xs font-normal text-[#6B7280]"> / {formatINR(g.targetAmount)}</span>
                  </p>
                  <div className="mt-2 h-2 w-full bg-[#F1F3F5] rounded-full overflow-hidden">
                    <div className="h-full bg-[#0B0B0D] rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1.5 text-xs text-[#6B7280]">
                    {pct}% complete · {remaining > 0 ? `${formatINR(remaining)} left` : 'Goal reached'}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-[#F1F3F5] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleContribute(g, 500)}
                    className="flex-1 py-1.5 text-xs font-medium text-[#0B0B0D] bg-[#F4F1FF] rounded-md hover:bg-[#E6E0FF]"
                  >
                    +₹500
                  </button>
                  <button
                    type="button"
                    onClick={() => handleContribute(g, 1000)}
                    className="flex-1 py-1.5 text-xs font-medium text-[#0B0B0D] bg-[#F4F1FF] rounded-md hover:bg-[#E6E0FF]"
                  >
                    +₹1,000
                  </button>
                  <button
                    type="button"
                    onClick={() => handleContribute(g, 2500)}
                    className="flex-1 py-1.5 text-xs font-medium text-[#0B0B0D] bg-[#F4F1FF] rounded-md hover:bg-[#E6E0FF]"
                  >
                    +₹2,500
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <form onSubmit={handleAddGoal} className="bento-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <label className="block lg:col-span-2">
            <span className="text-xs font-medium text-[#52525B]">Goal Title</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Emergency Buffer"
              className="mt-1 w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-2xl"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#52525B]">Target (₹)</span>
            <input
              type="number"
              required
              min="1"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              placeholder="15000"
              className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#E5E7EB] rounded-2xl"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#52525B]">Saved Now (₹)</span>
            <input
              type="number"
              min="0"
              value={currentAmount}
              onChange={(e) => setCurrentAmount(e.target.value)}
              placeholder="0"
              className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#E5E7EB] rounded-2xl"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#52525B]">Category</span>
            <select
              value={goalCategory}
              onChange={(e) => setGoalCategory(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-2xl"
            >
              <option>Emergency</option>
              <option>Tech</option>
              <option>Travel</option>
              <option>Education</option>
              <option>Investing</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={savingGoal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0B0B0D] rounded-2xl hover:bg-[#232329] disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            Add goal
          </button>
        </form>
      </section>

      {/* Net Worth */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0B0B0D]">Net Worth Balance Sheet</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Track savings, SIPs, deposits, and student loans in one unified view.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bento-card p-6 space-y-4">
            <div className="grid grid-cols-3 gap-3 text-left">
              <div>
                <p className="text-xs text-[#6B7280]">Assets</p>
                <p className="font-mono text-base font-semibold text-[#00A86B] tabular-nums">{formatINR(totals.assets)}</p>
              </div>
              <div>
                <p className="text-xs text-[#6B7280]">Liabilities</p>
                <p className="font-mono text-base font-semibold text-[#FF5428] tabular-nums">{formatINR(totals.liabilities)}</p>
              </div>
              <div>
                <p className="text-xs text-[#6B7280]">Net Worth</p>
                <p className="font-mono text-base font-semibold text-[#0B0B0D] tabular-nums">{formatINR(totals.netWorth)}</p>
              </div>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 8, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECF0EE" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#4D615C' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip formatter={(v) => formatINR(Number(v))} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]} barSize={44}>
                    {chartData.map((entry) => (
                      <Cell key={entry.label} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-7 bento-card p-6 space-y-4">
            <div className="divide-y divide-[#F1F3F5]">
              {netWorthItems.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0B0B0D] truncate">{item.name}</p>
                    <p className="text-xs text-[#6B7280]">
                      {item.kind === 'asset' ? 'Asset' : 'Liability'} · {item.category}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums ${
                        item.kind === 'asset' ? 'text-[#00A86B]' : 'text-[#FF5428]'
                      }`}
                    >
                      {item.kind === 'liability' ? '−' : ''}
                      {formatINR(item.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteNw(item.id)}
                      aria-label={`Delete ${item.name}`}
                      className="text-[#6B7280] hover:text-[#FF5428]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {netWorthItems.length === 0 && (
                <p className="py-6 text-sm text-[#6B7280] text-center">No assets or liabilities added yet.</p>
              )}
            </div>

            <form onSubmit={handleAddNw} className="pt-4 border-t border-[#F1F3F5] grid grid-cols-1 sm:grid-cols-12 gap-3">
              <select
                value={nwKind}
                onChange={(e) => {
                  const k = e.target.value as 'asset' | 'liability';
                  setNwKind(k);
                  setNwCategory(k === 'asset' ? 'Cash & Bank' : 'Student Loan');
                }}
                className="sm:col-span-3 px-3 py-2 text-xs bg-white border border-[#E5E7EB] rounded-2xl"
              >
                <option value="asset">Asset</option>
                <option value="liability">Liability</option>
              </select>
              <input
                type="text"
                required
                value={nwName}
                onChange={(e) => setNwName(e.target.value)}
                placeholder="Item name"
                className="sm:col-span-4 px-3 py-2 text-sm border border-[#E5E7EB] rounded-2xl"
              />
              <input
                type="number"
                required
                min="0"
                value={nwAmount}
                onChange={(e) => setNwAmount(e.target.value)}
                placeholder="Amount ₹"
                className="sm:col-span-3 px-3 py-2 text-sm font-mono border border-[#E5E7EB] rounded-2xl"
              />
              <button
                type="submit"
                disabled={savingNw}
                className="sm:col-span-2 px-3 py-2 text-xs font-semibold text-white bg-[#0B0B0D] rounded-2xl hover:bg-[#232329] disabled:opacity-60"
              >
                Add
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
