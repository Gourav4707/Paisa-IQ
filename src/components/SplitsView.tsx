import { useMemo, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import type { SplitExpenseRecord, SplitParticipant } from '../types/finance.ts';
import { formatINR } from '../lib/financeMath.ts';
import { authFetch } from '../lib/firebase.ts';

interface SplitsViewProps {
  splits: SplitExpenseRecord[];
  onRefresh: () => Promise<void>;
}

export function SplitsView({ splits, onRefresh }: SplitsViewProps) {
  const [title, setTitle] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [paidBy, setPaidBy] = useState('You');
  const [category, setCategory] = useState('Hostel & Mess');
  const [memberNames, setMemberNames] = useState('You, Rohan, Kabir');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = useMemo(() => {
    let owedToYou = 0;
    let youOwe = 0;
    for (const s of splits) {
      const payerIsYou = s.paidBy.trim().toLowerCase() === 'you';
      for (const p of s.participants) {
        if (p.settled) continue;
        const partIsYou = p.name.trim().toLowerCase() === 'you';
        if (payerIsYou && !partIsYou) owedToYou += p.share;
        if (!payerIsYou && partIsYou) youOwe += p.share;
      }
    }
    return { owedToYou, youOwe, net: owedToYou - youOwe };
  }, [splits]);

  const handleAddSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const total = parseFloat(totalAmount);
    const names = memberNames
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean);
    if (!title.trim() || !Number.isFinite(total) || total <= 0 || names.length === 0) {
      setError('Enter a bill title, valid amount, and at least one participant.');
      return;
    }
    const equalShare = Math.round((total / names.length) * 100) / 100;
    const participants: SplitParticipant[] = names.map((name) => ({
      name,
      share: equalShare,
      settled: name.toLowerCase() === paidBy.trim().toLowerCase(),
    }));

    setSaving(true);
    try {
      const res = await authFetch('/api/splits', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          totalAmount: total,
          paidBy: paidBy.trim(),
          category,
          date: new Date().toISOString().slice(0, 10),
          participants,
        }),
      });
      if (!res.ok) throw new Error('Failed to create split bill.');
      setTitle('');
      setTotalAmount('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save split.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSettled = async (split: SplitExpenseRecord, index: number) => {
    const next = split.participants.map((p, idx) =>
      idx === index ? { ...p, settled: !p.settled } : p,
    );
    try {
      const res = await authFetch(`/api/splits/${split.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ participants: next }),
      });
      if (!res.ok) throw new Error('Failed to update settlement status.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await authFetch(`/api/splits/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch {
      setError('Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Owed to You</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#16A34A] tabular-nums">
            {formatINR(summary.owedToYou)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">You Owe</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#DC2626] tabular-nums">
            {formatINR(summary.youOwe)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Net Roommate Balance</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#064E46] tabular-nums">
            {summary.net >= 0 ? '+' : '−'}
            {formatINR(Math.abs(summary.net))}
          </p>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
          {error}
        </div>
      )}

      <form onSubmit={handleAddSplit} className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#0E221E]">Split a Shared Bill</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-[#4D615C]">Bill Title</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Wi-Fi & Electricity"
              className="mt-1 w-full px-3 py-2 text-sm border border-[#D4DDD9] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#4D615C]">Total Amount (₹)</span>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
              placeholder="1800"
              className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#D4DDD9] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#4D615C]">Paid By</span>
            <input
              type="text"
              required
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
              placeholder="You"
              className="mt-1 w-full px-3 py-2 text-sm border border-[#D4DDD9] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#4D615C]">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#D4DDD9] rounded-lg"
            >
              <option>Hostel &amp; Mess</option>
              <option>Utilities</option>
              <option>Food &amp; Dining</option>
              <option>Groceries</option>
              <option>Travel</option>
            </select>
          </label>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-end gap-4">
          <label className="block flex-1">
            <span className="text-xs font-medium text-[#4D615C]">Participants (comma-separated, equal split)</span>
            <input
              type="text"
              required
              value={memberNames}
              onChange={(e) => setMemberNames(e.target.value)}
              placeholder="You, Rohan, Kabir"
              className="mt-1 w-full px-3 py-2 text-sm border border-[#D4DDD9] rounded-lg"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] disabled:opacity-60 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Saving...' : 'Create split'}
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {splits.map((s) => (
          <div key={s.id} className="bg-white border border-[#E2E8E5] rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-display text-base font-semibold text-[#0E221E]">{s.title}</h4>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Paid by {s.paidBy} · {s.category} · {s.date}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-sm font-semibold text-[#0E221E] tabular-nums">
                  {formatINR(s.totalAmount)}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(s.id)}
                  aria-label={`Delete ${s.title}`}
                  className="p-1 text-[#64748B] hover:text-[#DC2626]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-[#EEF2F0]">
              {s.participants.map((p, idx) => (
                <div key={`${p.name}-${idx}`} className="py-2 flex items-center justify-between gap-2 text-sm">
                  <span className={p.settled ? 'text-[#64748B] line-through' : 'text-[#0E221E]'}>
                    {p.name}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs tabular-nums text-[#4D615C]">{formatINR(p.share)}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleSettled(s, idx)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                        p.settled
                          ? 'text-[#14532D] bg-[#F0FDF4] hover:bg-[#DCFCE7]'
                          : 'text-[#064E46] bg-[#EDF5F3] hover:bg-[#DFECE8]'
                      }`}
                    >
                      {p.settled && <Check className="w-3 h-3" />}
                      {p.settled ? 'Settled' : 'Mark settled'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        {splits.length === 0 && (
          <div className="md:col-span-2 bg-white border border-[#E2E8E5] rounded-xl p-8 text-center text-sm text-[#64748B]">
            No shared roommate bills yet. Add your first hostel, PG, or trip expense above.
          </div>
        )}
      </div>
    </div>
  );
}
