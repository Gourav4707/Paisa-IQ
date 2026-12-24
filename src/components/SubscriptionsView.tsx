import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { SubscriptionRecord } from '../types/finance.ts';
import { formatINR } from '../lib/financeMath.ts';
import { authFetch } from '../lib/firebase.ts';

interface SubscriptionsViewProps {
  subscriptions: SubscriptionRecord[];
  onRefresh: () => Promise<void>;
}

export function SubscriptionsView({ subscriptions, onRefresh }: SubscriptionsViewProps) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [billingCycle, setBillingCycle] = useState<'Monthly' | 'Annual'>('Monthly');
  const [nextBillingDate, setNextBillingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState('Entertainment');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totals = useMemo(() => {
    const active = subscriptions.filter((s) => s.active);
    const monthly = active.reduce(
      (sum, s) => sum + (s.billingCycle === 'Annual' ? s.amount / 12 : s.amount),
      0,
    );
    return { activeCount: active.length, monthly, annual: monthly * 12 };
  }, [subscriptions]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const amt = parseFloat(amount);
    if (!name.trim() || !Number.isFinite(amt) || amt <= 0) {
      setError('Enter a valid service name and amount.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/subscriptions', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          amount: amt,
          billingCycle,
          nextBillingDate,
          category,
        }),
      });
      if (!res.ok) throw new Error('Failed to add subscription.');
      setName('');
      setAmount('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (sub: SubscriptionRecord) => {
    try {
      const res = await authFetch(`/api/subscriptions/${sub.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !sub.active }),
      });
      if (!res.ok) throw new Error('Failed to update status.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await authFetch(`/api/subscriptions/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch {
      setError('Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Active Subscriptions</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0E221E] tabular-nums">
            {totals.activeCount}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Effective Monthly Burn</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#064E46] tabular-nums">
            {formatINR(totals.monthly)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Projected Annual Cost</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0E221E] tabular-nums">
            {formatINR(totals.annual)}
          </p>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
          {error}
        </div>
      )}

      <form onSubmit={handleAdd} className="bg-white border border-[#E2E8E5] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <label className="block lg:col-span-2">
          <span className="text-xs font-medium text-[#4D615C]">Service Name</span>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Spotify Student"
            className="mt-1 w-full px-3 py-2 text-sm border border-[#D4DDD9] rounded-lg"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-[#4D615C]">Amount (₹)</span>
          <input
            type="number"
            required
            min="1"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="59"
            className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#D4DDD9] rounded-lg"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-[#4D615C]">Cycle</span>
          <select
            value={billingCycle}
            onChange={(e) => setBillingCycle(e.target.value as 'Monthly' | 'Annual')}
            className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#D4DDD9] rounded-lg"
          >
            <option value="Monthly">Monthly</option>
            <option value="Annual">Annual</option>
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-medium text-[#4D615C]">Next Renewal</span>
          <input
            type="date"
            required
            value={nextBillingDate}
            onChange={(e) => setNextBillingDate(e.target.value)}
            className="mt-1 w-full px-3 py-2 text-sm border border-[#D4DDD9] rounded-lg"
          />
        </label>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] disabled:opacity-60"
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      </form>

      <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#EEF2F0] text-left text-xs font-medium text-[#64748B] bg-[#FAFBFB]">
                <th className="py-3 px-4">Service</th>
                <th className="py-3 px-4">Cycle</th>
                <th className="py-3 px-4">Next Billing</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Status &amp; Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F0]">
              {subscriptions.map((sub) => (
                <tr key={sub.id} className="hover:bg-[#FAFBFB]">
                  <td className="py-3 px-4">
                    <p className="font-medium text-[#0E221E]">{sub.name}</p>
                    <p className="text-xs text-[#64748B]">{sub.category}</p>
                  </td>
                  <td className="py-3 px-4 text-[#4D615C]">{sub.billingCycle}</td>
                  <td className="py-3 px-4 font-mono text-xs text-[#64748B]">{sub.nextBillingDate}</td>
                  <td className="py-3 px-4 text-right font-mono font-medium tabular-nums text-[#0E221E]">
                    {formatINR(sub.amount)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggle(sub)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                          sub.active
                            ? 'text-[#14532D] bg-[#F0FDF4] hover:bg-[#DCFCE7]'
                            : 'text-[#64748B] bg-[#F1F5F3] hover:bg-[#E2E8E5]'
                        }`}
                      >
                        {sub.active ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(sub.id)}
                        aria-label={`Delete ${sub.name}`}
                        className="p-1 text-[#64748B] hover:text-[#DC2626]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {subscriptions.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-[#64748B]">
                    No recurring subscriptions tracked yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
