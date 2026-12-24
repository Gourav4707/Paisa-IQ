import { useMemo, useRef, useState } from 'react';
import { Camera, Download, FileSpreadsheet, Plus, Search, Trash2, Upload } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type BudgetLimitRecord,
  type PaymentMethod,
  type TransactionRecord,
  type TransactionType,
} from '../types/finance.ts';
import { formatINR, parseBankStatementCsv, type ParsedCsvRow } from '../lib/financeMath.ts';
import { authFetch } from '../lib/firebase.ts';

interface TransactionsViewProps {
  transactions: TransactionRecord[];
  budgets: BudgetLimitRecord[];
  onRefresh: () => Promise<void>;
  openAddTrigger: number;
}

export function TransactionsView({
  transactions,
  budgets,
  onRefresh,
  openAddTrigger,
}: TransactionsViewProps) {
  const [subTab, setSubTab] = useState<'ledger' | 'budgets' | 'import'>('ledger');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Add transaction form state
  const [showAdd, setShowAdd] = useState(openAddTrigger > 0);
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [category, setCategory] = useState<string>('Food & Dining');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // CSV Import state
  const [csvPreview, setCsvPreview] = useState<ParsedCsvRow[]>([]);
  const [importingCsv, setImportingCsv] = useState(false);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // AI Receipt Scanner state
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  // Budget edit state
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, string>>({});
  const [savingBudgetCat, setSavingBudgetCat] = useState<string | null>(null);

  const monthPrefix = useMemo(() => new Date().toISOString().slice(0, 7), []);

  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of transactions) {
      if (t.type === 'expense' && t.date.startsWith(monthPrefix)) {
        map.set(t.category, (map.get(t.category) || 0) + t.amount);
      }
    }
    return map;
  }, [transactions, monthPrefix]);

  const budgetMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of budgets) map.set(b.category, b.monthlyLimit);
    return map;
  }, [budgets]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (q && !`${t.merchant} ${t.category} ${t.note} ${t.paymentMethod}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [transactions, search, typeFilter, categoryFilter]);

  const allCategories = useMemo(() => {
    const set = new Set<string>([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]);
    transactions.forEach((t) => set.add(t.category));
    return Array.from(set).sort();
  }, [transactions]);

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const parsedAmt = parseFloat(amount);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setError('Enter a valid positive amount.');
      return;
    }
    if (!merchant.trim()) {
      setError('Enter a merchant or description.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          type: txType,
          amount: parsedAmt,
          category,
          merchant: merchant.trim(),
          note: note.trim(),
          paymentMethod,
          date,
          source: 'manual',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save transaction.');
      setAmount('');
      setMerchant('');
      setNote('');
      setShowAdd(false);
      setSuccess('Transaction saved to PostgreSQL.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add transaction.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/transactions/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'Failed to delete transaction.');
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleExportCsv = () => {
    const header = ['Date', 'Type', 'Merchant', 'Category', 'Payment Method', 'Amount', 'Note'].join(',');
    const lines = filteredTransactions.map((t) =>
      [
        t.date,
        t.type,
        `"${t.merchant.replace(/"/g, '""')}"`,
        `"${t.category.replace(/"/g, '""')}"`,
        t.paymentMethod,
        t.amount,
        `"${(t.note || '').replace(/"/g, '""')}"`,
      ].join(','),
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `paisaiq-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFile = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setSuccess(null);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = parseBankStatementCsv(text);
      if (parsed.length === 0) {
        setError('No readable transactions found. Ensure headers include Date, Description/Merchant, and Amount or Debit/Credit.');
        return;
      }
      setCsvPreview(parsed.slice(0, 100));
    };
    reader.readAsText(file);
  };

  const handleCommitCsv = async () => {
    if (csvPreview.length === 0) return;
    setImportingCsv(true);
    setError(null);
    try {
      const res = await authFetch('/api/transactions/bulk', {
        method: 'POST',
        body: JSON.stringify({ rows: csvPreview }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Import failed.');
      setCsvPreview([]);
      setSuccess(`Imported ${json.count} transactions with automatic categorization.`);
      setSubTab('ledger');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleReceiptScan = (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please select a PNG, JPG, or WebP receipt image.');
      return;
    }
    setScanningReceipt(true);
    setError(null);
    setSuccess(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = String(reader.result || '');
        const base64 = result.split(',')[1] || '';
        const res = await authFetch('/api/ai/scan-receipt', {
          method: 'POST',
          body: JSON.stringify({ imageBase64: base64, mimeType: file.type }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Could not scan receipt.');
        const ext = json.extracted || {};
        setTxType('expense');
        setMerchant(String(ext.merchant || 'Receipt Purchase'));
        setAmount(ext.amount ? String(ext.amount) : '');
        setCategory(String(ext.category || 'Miscellaneous'));
        setDate(/^\d{4}-\d{2}-\d{2}$/.test(ext.date) ? ext.date : new Date().toISOString().slice(0, 10));
        setNote(String(ext.note || 'Scanned via AI Receipt Reader'));
        setSubTab('ledger');
        setShowAdd(true);
        setSuccess('Receipt extracted! Review the fields below and click Save.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Receipt scanning failed.');
      } finally {
        setScanningReceipt(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBudget = async (cat: string) => {
    const raw = budgetDrafts[cat] ?? String(budgetMap.get(cat) ?? 0);
    const val = parseFloat(raw);
    if (!Number.isFinite(val) || val < 0) {
      setError('Enter a valid budget limit.');
      return;
    }
    setSavingBudgetCat(cat);
    setError(null);
    try {
      const res = await authFetch('/api/budgets', {
        method: 'PUT',
        body: JSON.stringify({ category: cat, monthlyLimit: val }),
      });
      if (!res.ok) throw new Error('Failed to save budget limit.');
      setSuccess(`Updated monthly limit for ${cat}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update budget.');
    } finally {
      setSavingBudgetCat(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation segmented tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#E9EFEC] rounded-lg w-fit">
          {[
            { id: 'ledger', label: 'Transactions' },
            { id: 'budgets', label: 'Monthly Budgets' },
            { id: 'import', label: 'CSV & Receipt AI' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as 'ledger' | 'budgets' | 'import')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                subTab === tab.id ? 'bg-white text-[#0E221E] shadow-xs' : 'text-[#4D615C] hover:text-[#0E221E]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredTransactions.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#112420] bg-white border border-[#D4DDD9] rounded-lg hover:bg-[#F6F8F7] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('ledger');
              setShowAdd((s) => !s);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add transaction
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
          {error}
        </div>
      )}
      {success && (
        <div className="px-4 py-3 text-sm text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg">
          {success}
        </div>
      )}

      {/* Add Form */}
      {showAdd && subTab === 'ledger' && (
        <form onSubmit={handleAddTransaction} className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0E221E]">Log Transaction</h3>
            <div className="inline-flex p-0.5 bg-[#EDF2EF] rounded-md">
              {(['expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTxType(t);
                    setCategory(t === 'income' ? 'Pocket Money' : 'Food & Dining');
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                    txType === t ? 'bg-white text-[#0E221E] shadow-xs' : 'text-[#4D615C]'
                  }`}
                >
                  {t === 'expense' ? 'Expense' : 'Income'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-[#4D615C]">Merchant / Title</span>
              <input
                type="text"
                required
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder={txType === 'expense' ? 'e.g., Swiggy, Metro Pass' : 'e.g., Stipend, Allowance'}
                className="mt-1 w-full px-3 py-2 text-sm border border-[#D4DDD9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E46]/25 focus:border-[#064E46]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#4D615C]">Amount (₹)</span>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="450"
                className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#D4DDD9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E46]/25 focus:border-[#064E46]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#4D615C]">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#D4DDD9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E46]/25 focus:border-[#064E46]"
              >
                {(txType === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#4D615C]">Date</span>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-[#D4DDD9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E46]/25 focus:border-[#064E46]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-[#4D615C]">Payment Method</span>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#D4DDD9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E46]/25 focus:border-[#064E46]"
              >
                {(['UPI', 'Card', 'Cash', 'Bank'] as const).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-[#4D615C]">Note (optional)</span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Context for your AI coach"
                className="mt-1 w-full px-3 py-2 text-sm border border-[#D4DDD9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E46]/25 focus:border-[#064E46]"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 text-xs font-medium text-[#4D615C] hover:text-[#0E221E]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save transaction'}
            </button>
          </div>
        </form>
      )}

      {/* Ledger Table */}
      {subTab === 'ledger' && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#EEF2F0] flex flex-col md:flex-row gap-3 md:items-center justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search merchant, category, note..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#D4DDD9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E46]/20 focus:border-[#064E46]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-0.5 bg-[#EDF2EF] rounded-md">
                {(['all', 'expense', 'income'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTypeFilter(f)}
                    className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                      typeFilter === f ? 'bg-white text-[#0E221E] shadow-xs' : 'text-[#4D615C]'
                    }`}
                  >
                    {f === 'all' ? 'All' : f === 'expense' ? 'Expenses' : 'Income'}
                  </button>
                ))}
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-[#D4DDD9] rounded-lg"
              >
                <option value="all">All categories</option>
                {allCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EEF2F0] text-left text-xs font-medium text-[#64748B] bg-[#FAFBFB]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Merchant</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#FAFBFB] transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-[#64748B] whitespace-nowrap">{tx.date}</td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0E221E]">{tx.merchant}</p>
                      {tx.note && <p className="text-xs text-[#64748B] truncate max-w-xs">{tx.note}</p>}
                    </td>
                    <td className="py-3 px-4 text-[#4D615C] whitespace-nowrap">{tx.category}</td>
                    <td className="py-3 px-4 text-xs text-[#64748B] whitespace-nowrap">{tx.paymentMethod}</td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                        tx.type === 'income' ? 'text-[#16A34A]' : 'text-[#0E221E]'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '−'}
                      {formatINR(tx.amount)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(tx.id)}
                        aria-label={`Delete ${tx.merchant}`}
                        className="p-1.5 text-[#64748B] hover:text-[#DC2626] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredTransactions.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#64748B]">
                      No transactions match your current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Budgets Tab */}
      {subTab === 'budgets' && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-6">
          <div className="mb-5">
            <h3 className="font-display text-lg font-semibold text-[#0E221E]">Monthly Category Budgets</h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Set spending ceilings per category. Alerts trigger automatically at 80% and 100%.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {EXPENSE_CATEGORIES.map((cat) => {
              const limit = budgetMap.get(cat) ?? 0;
              const spent = spentByCategory.get(cat) ?? 0;
              const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
              const barColor =
                pct >= 100 ? 'bg-[#DC2626]' : pct >= 80 ? 'bg-[#D97706]' : 'bg-[#16A34A]';
              return (
                <div key={cat} className="border border-[#E2E8E5] rounded-lg p-4 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0E221E]">{cat}</span>
                    <span className="font-mono text-xs text-[#64748B] tabular-nums">
                      Spent {formatINR(spent)}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#EDF2EF] rounded-full overflow-hidden">
                    <div
                      className={`h-full ${barColor} rounded-full`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={budgetDrafts[cat] ?? String(limit)}
                      onChange={(e) => setBudgetDrafts((prev) => ({ ...prev, [cat]: e.target.value }))}
                      className="w-full px-3 py-1.5 text-sm font-mono border border-[#D4DDD9] rounded-lg focus:outline-none focus:border-[#064E46]"
                      placeholder="Monthly limit ₹"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveBudget(cat)}
                      disabled={savingBudgetCat === cat}
                      className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] disabled:opacity-60 whitespace-nowrap"
                    >
                      {savingBudgetCat === cat ? 'Saving' : 'Save'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CSV & Receipt AI Import Tab */}
      {subTab === 'import' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
            <FileSpreadsheet className="w-6 h-6 text-[#064E46]" />
            <div>
              <h3 className="font-display text-lg font-semibold text-[#0E221E]">CSV Bank Statement Import</h3>
              <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                Upload a CSV statement exported from your Indian bank (supports Date, Description/Narration, Debit/Credit, or Amount columns). Rows are auto-categorized locally before saving.
              </p>
            </div>
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => handleCsvFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#064E46] bg-[#EDF5F3] rounded-lg hover:bg-[#DFECE8] transition-colors"
            >
              <Upload className="w-4 h-4" />
              Choose CSV file
            </button>

            {csvPreview.length > 0 && (
              <div className="pt-4 border-t border-[#EEF2F0] space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#0E221E]">
                    Preview ({csvPreview.length} rows ready)
                  </p>
                  <button
                    type="button"
                    onClick={handleCommitCsv}
                    disabled={importingCsv}
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] disabled:opacity-60"
                  >
                    {importingCsv ? 'Importing...' : `Import ${csvPreview.length} rows`}
                  </button>
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-[#EEF2F0] border border-[#E2E8E5] rounded-lg">
                  {csvPreview.slice(0, 15).map((r, i) => (
                    <div key={i} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-[#0E221E] truncate">{r.merchant}</p>
                        <p className="text-[#64748B]">{r.date} · {r.category}</p>
                      </div>
                      <span className={`font-mono shrink-0 ${r.type === 'income' ? 'text-[#16A34A]' : 'text-[#0E221E]'}`}>
                        {r.type === 'income' ? '+' : '−'}{formatINR(r.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
            <Camera className="w-6 h-6 text-[#064E46]" />
            <div>
              <h3 className="font-display text-lg font-semibold text-[#0E221E]">AI Receipt Scanner</h3>
              <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                Upload a photo of any canteen slip, grocery receipt, or printed bill (PNG, JPG, or WebP). Gemini extracts merchant, total amount, date, and category automatically for your review.
              </p>
            </div>
            <input
              ref={receiptInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleReceiptScan(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => receiptInputRef.current?.click()}
              disabled={scanningReceipt}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] disabled:opacity-60 transition-colors"
            >
              <Camera className="w-4 h-4" />
              {scanningReceipt ? 'Analyzing receipt...' : 'Upload receipt image'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
