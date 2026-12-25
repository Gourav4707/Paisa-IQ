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
        <div className="bento-card p-5">
          <p className="text-xs text-[#6B7280]">Owed to You</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#00A86B] tabular-nums">
            {formatINR(summary.owedToYou)}
          </p>
        </div>
        <div className="bento-card p-5">
          <p className="text-xs text-[#6B7280]">You Owe</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#FF5428] tabular-nums">
            {formatINR(summary.youOwe)}
          </p>
        </div>
        <div className="bento-card p-5">
          <p className="text-xs text-[#6B7280]">Net Roommate Balance</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0B0B0D] tabular-nums">
            {summary.net >= 0 ? '+' : '−'}
            {formatINR(Math.abs(summary.net))}
          </p>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-2xl">
          {error}
        </div>
      )}

      <form onSubmit={handleAddSplit} className="bento-card p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#0B0B0D]">Split a Shared Bill</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-[#52525B]">Bill Title</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Wi-Fi & Electricity"
              className="mt-1 w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-2xl"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#52525B]">Total Amount (₹)</span>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
              placeholder="1800"
              className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#E5E7EB] rounded-2xl"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#52525B]">Paid By</span>
            <input
              type="text"
              required
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
              placeholder="You"
              className="mt-1 w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-2xl"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#52525B]">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-2xl"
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
            <span className="text-xs font-medium text-[#52525B]">Participants (comma-separated, equal split)</span>
            <input
              type="text"
              required
              value={memberNames}
              onChange={(e) => setMemberNames(e.target.value)}
              placeholder="You, Rohan, Kabir"
              className="mt-1 w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-2xl"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B0B0D] rounded-2xl hover:bg-[#232329] disabled:opacity-60 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Saving...' : 'Create split'}
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {splits.map((s) => (
          <div key={s.id} className="bento-card p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-display text-base font-semibold text-[#0B0B0D]">{s.title}</h4>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Paid by {s.paidBy} · {s.category} · {s.date}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-sm font-semibold text-[#0B0B0D] tabular-nums">
                  {formatINR(s.totalAmount)}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(s.id)}
                  aria-label={`Delete ${s.title}`}
                  className="p-1 text-[#6B7280] hover:text-[#FF5428]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-[#F1F3F5]">
              {s.participants.map((p, idx) => (
                <div key={`${p.name}-${idx}`} className="py-2 flex items-center justify-between gap-2 text-sm">
                  <span className={p.settled ? 'text-[#6B7280] line-through' : 'text-[#0B0B0D]'}>
                    {p.name}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs tabular-nums text-[#52525B]">{formatINR(p.share)}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleSettled(s, idx)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                        p.settled
                          ? 'text-[#14532D] bg-[#F0FDF4] hover:bg-[#DCFCE7]'
                          : 'text-[#0B0B0D] bg-[#F4F1FF] hover:bg-[#E6E0FF]'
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
          <div className="md:col-span-2 bento-card p-8 text-center text-sm text-[#6B7280]">
            No shared roommate bills yet. Add your first hostel, PG, or trip expense above.
          </div>
        )}
      </div>
    </div>
  );
}
