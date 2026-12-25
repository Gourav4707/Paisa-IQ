import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  Landmark,
  Pencil,
  Plus,
  Repeat,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TRANSFER_CATEGORIES,
  type AccountRecord,
  type AccountType,
  type BudgetLimitRecord,
  type PaginatedTransactionsResponse,
  type PaymentMethod,
  type RecurrenceRule,
  type TransactionRecord,
  type TransactionType,
} from '../types/finance.ts';
import {
  buildClientDuplicateKey,
  formatINR,
  parseBankStatementCsv,
  type ParsedCsvRow,
} from '../lib/financeMath.ts';
import { authFetch } from '../lib/firebase.ts';
import {
  enqueueOfflineTransaction,
  generateClientRequestId,
  removeOfflineTransaction,
  type PendingOfflineTransaction,
} from '../lib/offlineQueue.ts';

interface TransactionsViewProps {
  uid: string;
  accounts: AccountRecord[];
  transactions: TransactionRecord[];
  budgets: BudgetLimitRecord[];
  pendingOffline: PendingOfflineTransaction[];
  onPendingChange: (items: PendingOfflineTransaction[]) => void;
  onSyncOffline: () => Promise<void>;
  online: boolean;
  onRefresh: () => Promise<void>;
  openAddTrigger: number;
}

const PAGE_SIZE = 25;

export function TransactionsView({
  uid,
  accounts,
  transactions,
  budgets,
  pendingOffline,
  onPendingChange,
  onSyncOffline,
  online,
  onRefresh,
  openAddTrigger,
}: TransactionsViewProps) {
  const [subTab, setSubTab] = useState<'ledger' | 'budgets' | 'accounts' | 'import'>('ledger');

  // Server-side filters & pagination
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [methodFilter, setMethodFilter] = useState<string>('All');
  const [accountFilter, setAccountFilter] = useState<string>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [offset, setOffset] = useState(0);
  const [pageData, setPageData] = useState<PaginatedTransactionsResponse | null>(null);
  const [loadingPage, setLoadingPage] = useState(false);

  // Add/Edit transaction state
  const [showForm, setShowForm] = useState(openAddTrigger > 0);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [category, setCategory] = useState<string>('Food & Dining');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [accountId, setAccountId] = useState<string>('');
  const [toAccountId, setToAccountId] = useState<string>('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule>('monthly');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Delete confirmation modal state (replaces window.confirm)
  const [deleteTarget, setDeleteTarget] = useState<TransactionRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Accounts management state
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accOpening, setAccOpening] = useState('0');
  const [savingAccount, setSavingAccount] = useState(false);
  const [deleteAccTarget, setDeleteAccTarget] = useState<AccountRecord | null>(null);

  // CSV Import & export state
  const [csvPreview, setCsvPreview] = useState<ParsedCsvRow[]>([]);
  const [importingCsv, setImportingCsv] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // AI Receipt Scanner state
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const [receiptReviewNotice, setReceiptReviewNotice] = useState(false);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  // Budget edit state
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, string>>({});
  const [savingBudgetCat, setSavingBudgetCat] = useState<string | null>(null);

  const monthPrefix = useMemo(() => new Date().toISOString().slice(0, 7), []);

  const buildFilterParams = useCallback(
    (includePaging = true) => {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (typeFilter !== 'all') qs.set('type', typeFilter);
      if (categoryFilter !== 'All') qs.set('category', categoryFilter);
      if (methodFilter !== 'All') qs.set('paymentMethod', methodFilter);
      if (accountFilter) qs.set('accountId', accountFilter);
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      if (includePaging) {
        qs.set('limit', String(PAGE_SIZE));
        qs.set('offset', String(offset));
      }
      return qs;
    },
    [search, typeFilter, categoryFilter, methodFilter, accountFilter, fromDate, toDate, offset],
  );

  const loadServerPage = useCallback(async () => {
    if (!online) return;
    setLoadingPage(true);
    try {
      const res = await authFetch(`/api/transactions?${buildFilterParams(true).toString()}`);
      if (!res.ok) return;
      const json = (await res.json()) as PaginatedTransactionsResponse;
      setPageData(json);
    } catch {
      // Fallback to snapshot rows when unreachable
    } finally {
      setLoadingPage(false);
    }
  }, [online, buildFilterParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadServerPage();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadServerPage, transactions.length]);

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

  const existingDuplicateKeys = useMemo(() => {
    const set = new Set<string>();
    for (const t of transactions) {
      set.add(
        buildClientDuplicateKey({
          date: t.date,
          type: t.type,
          amount: t.amount,
          merchant: t.merchant,
        }),
      );
    }
    return set;
  }, [transactions]);

  const accountMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const a of accounts) map.set(a.id, a.name);
    return map;
  }, [accounts]);

  const displayedRows = useMemo(() => {
    if (online && pageData) return pageData.items;
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (methodFilter !== 'All' && t.paymentMethod !== methodFilter) return false;
      if (fromDate && t.date < fromDate) return false;
      if (toDate && t.date > toDate) return false;
      if (q && !`${t.merchant} ${t.category} ${t.note} ${t.paymentMethod}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [online, pageData, transactions, search, typeFilter, categoryFilter, methodFilter, fromDate, toDate]);

  const allCategories = useMemo(() => {
    const set = new Set<string>([
      ...EXPENSE_CATEGORIES,
      ...INCOME_CATEGORIES,
      ...TRANSFER_CATEGORIES,
    ]);
    transactions.forEach((t) => set.add(t.category));
    return Array.from(set).sort();
  }, [transactions]);

  const resetForm = () => {
    setEditingId(null);
    setTxType('expense');
    setAmount('');
    setMerchant('');
    setCategory('Food & Dining');
    setPaymentMethod('UPI');
    setAccountId(accounts[0] ? String(accounts[0].id) : '');
    setToAccountId(accounts[1] ? String(accounts[1].id) : '');
    setDate(new Date().toISOString().slice(0, 10));
    setNote('');
    setIsRecurring(false);
    setRecurrenceRule('monthly');
    setReceiptReviewNotice(false);
  };

  const openEdit = (tx: TransactionRecord) => {
    setEditingId(tx.id);
    setTxType(tx.type);
    setAmount(String(tx.amount));
    setMerchant(tx.merchant);
    setCategory(tx.category);
    setPaymentMethod(tx.paymentMethod);
    setAccountId(tx.accountId ? String(tx.accountId) : '');
    setToAccountId(tx.toAccountId ? String(tx.toAccountId) : '');
    setDate(tx.date);
    setNote(tx.note || '');
    setIsRecurring(Boolean(tx.isRecurring));
    setRecurrenceRule(tx.recurrenceRule || 'monthly');
    setReceiptReviewNotice(false);
    setSubTab('ledger');
    setShowForm(true);
    setError(null);
    setSuccess(null);
  };

  const handleSubmitTransaction = async (e: React.FormEvent) => {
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
    if (txType === 'transfer' && accountId && toAccountId && accountId === toAccountId) {
      setError('Choose two different accounts for a transfer.');
      return;
    }

    const payload = {
      type: txType,
      amount: Math.round((parsedAmt + Number.EPSILON) * 100) / 100,
      category,
      merchant: merchant.trim(),
      note: note.trim(),
      paymentMethod,
      accountId: accountId ? Number(accountId) : null,
      toAccountId: txType === 'transfer' && toAccountId ? Number(toAccountId) : null,
      date,
      source: receiptReviewNotice ? 'receipt' : 'manual',
      isRecurring,
      recurrenceRule: isRecurring ? recurrenceRule : '',
    };

    // Offline queuing for new transactions
    if (!online && editingId === null) {
      const next = enqueueOfflineTransaction(uid, {
        ...payload,
        paymentMethod,
        isRecurring,
        recurrenceRule: isRecurring ? recurrenceRule : '',
      });
      onPendingChange(next);
      resetForm();
      setShowForm(false);
      setSuccess('Saved offline on this device. Will sync automatically when reconnected.');
      return;
    }

    setSaving(true);
    try {
      const url = editingId ? `/api/transactions/${editingId}` : '/api/transactions';
      const method = editingId ? 'PATCH' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify(
          editingId ? payload : { ...payload, clientRequestId: generateClientRequestId() },
        ),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save transaction.');
      resetForm();
      setShowForm(false);
      setSuccess(
        editingId
          ? 'Transaction updated.'
          : json.duplicate
            ? 'Duplicate detected — kept existing record.'
            : 'Transaction saved.',
      );
      await onRefresh();
      await loadServerPage();
    } catch (err) {
      // Queue offline if network unexpectedly dropped on a new entry
      if (!editingId && err instanceof TypeError) {
        const next = enqueueOfflineTransaction(uid, {
          ...payload,
          paymentMethod,
          isRecurring,
          recurrenceRule: isRecurring ? recurrenceRule : '',
        });
        onPendingChange(next);
        resetForm();
        setShowForm(false);
        setSuccess('Connection lost — transaction queued safely offline for sync.');
      } else {
        setError(err instanceof Error ? err.message : 'Failed to save transaction.');
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/transactions/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'Failed to delete transaction.');
      }
      setDeleteTarget(null);
      setSuccess('Transaction deleted.');
      await onRefresh();
      await loadServerPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setError(null);
    try {
      const res = await authFetch(`/api/transactions/export?${buildFilterParams(false).toString()}`);
      if (!res.ok) throw new Error('Could not export transactions.');
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `paisaiq-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setSuccess('Exported full filtered dataset to CSV.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExportingCsv(false);
    }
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
        setError(
          'No readable transactions found. Ensure headers include Date, Description/Merchant, and Amount or Debit/Credit.',
        );
        return;
      }
      setCsvPreview(parsed.slice(0, 200));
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
      const dupMsg = json.duplicates > 0 ? ` (${json.duplicates} duplicate${json.duplicates === 1 ? '' : 's'} skipped)` : '';
      setSuccess(`Imported ${json.count} new transactions${dupMsg}.`);
      setSubTab('ledger');
      await onRefresh();
      await loadServerPage();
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
        setEditingId(null);
        setTxType('expense');
        setMerchant(String(ext.merchant || 'Receipt Purchase'));
        setAmount(ext.amount ? String(ext.amount) : '');
        setCategory(String(ext.category || 'Miscellaneous'));
        setDate(
          /^\d{4}-\d{2}-\d{2}$/.test(ext.date) ? ext.date : new Date().toISOString().slice(0, 10),
        );
        setNote(String(ext.note || 'Scanned via AI Receipt Reader'));
        setReceiptReviewNotice(true);
        setSubTab('ledger');
        setShowForm(true);
        setSuccess('Receipt extracted! Please verify every field below before saving.');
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

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    setSavingAccount(true);
    setError(null);
    try {
      const res = await authFetch('/api/accounts', {
        method: 'POST',
        body: JSON.stringify({
          name: accName.trim(),
          type: accType,
          openingBalance: parseFloat(accOpening) || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create account.');
      setAccName('');
      setAccOpening('0');
      setSuccess('Account created.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account creation failed.');
    } finally {
      setSavingAccount(false);
    }
  };

  const confirmDeleteAccount = async () => {
    if (!deleteAccTarget) return;
    setError(null);
    try {
      const res = await authFetch(`/api/accounts/${deleteAccTarget.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete account.');
      setDeleteAccTarget(null);
      setSuccess('Account removed (linked transactions were kept safely).');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const totalFiltered = pageData?.total ?? displayedRows.length;
  const categoriesForType =
    txType === 'income'
      ? INCOME_CATEGORIES
      : txType === 'transfer'
        ? TRANSFER_CATEGORIES
        : EXPENSE_CATEGORIES;

  const csvDupCount = csvPreview.filter((r) => existingDuplicateKeys.has(r.duplicateKey)).length;

  return (
    <div className="space-y-6">
      {/* Sub-navigation segmented tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1.5 bg-white border border-black/[0.045] rounded-full shadow-[0_2px_10px_rgba(15,23,42,0.03)] w-fit overflow-x-auto max-w-full">
          {[
            { id: 'ledger', label: 'Transactions' },
            { id: 'accounts', label: `Accounts (${accounts.length})` },
            { id: 'budgets', label: 'Monthly Budgets' },
            { id: 'import', label: 'CSV & Receipt AI' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as 'ledger' | 'accounts' | 'budgets' | 'import')}
              className={`px-4 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                subTab === tab.id
                  ? 'bg-[#0B0B0D] text-white shadow-xs'
                  : 'text-[#52525B] hover:text-[#0B0B0D] hover:bg-[#F4F5F7]'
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
            disabled={exportingCsv || !online}
            className="paisa-btn-soft bg-white border border-black/[0.05] shadow-[0_2px_8px_rgba(15,23,42,0.03)] disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {exportingCsv ? 'Exporting…' : 'Export CSV'}
          </button>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setSubTab('ledger');
              setShowForm((s) => (editingId ? true : !s));
            }}
            className="paisa-btn-primary"
          >
            <Plus className="w-3.5 h-3.5" />
            Add transaction
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-2xl">
          {error}
        </div>
      )}
      {success && (
        <div className="px-4 py-3 text-sm text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl">
          {success}
        </div>
      )}

      {/* Pending Offline Sync Queue */}
      {pendingOffline.length > 0 && subTab === 'ledger' && (
        <div className="bento-card p-4 border border-[#8C52FF]/25 bg-[#F7F4FF] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#4B21B5] inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {pendingOffline.length} pending offline transaction{pendingOffline.length === 1 ? '' : 's'}
            </p>
            {online && (
              <button
                type="button"
                onClick={onSyncOffline}
                className="px-3 py-1 rounded-full bg-[#0B0B0D] text-white text-xs font-semibold"
              >
                Sync now
              </button>
            )}
          </div>
          <div className="divide-y divide-[#E6E0FF]">
            {pendingOffline.map((item) => (
              <div key={item.clientRequestId} className="py-2 flex items-center justify-between text-xs gap-2">
                <div className="min-w-0">
                  <span className="font-medium text-[#0B0B0D]">{item.merchant}</span>
                  <span className="text-[#6B7280] ml-2">
                    {item.date} · {item.category}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-semibold">{formatINR(item.amount)}</span>
                  <button
                    type="button"
                    onClick={() => onPendingChange(removeOfflineTransaction(uid, item.clientRequestId))}
                    aria-label="Discard queued transaction"
                    className="text-[#6B7280] hover:text-[#DC2626]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add / Edit Form */}
      {showForm && subTab === 'ledger' && (
        <form onSubmit={handleSubmitTransaction} className="bento-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0B0B0D]">
                {editingId ? 'Edit Transaction' : 'Log Transaction'}
              </h3>
              {receiptReviewNotice && (
                <p className="text-[11px] font-medium text-[#B45309] mt-0.5">
                  AI-extracted receipt — verify merchant, amount, date, and category before saving.
                </p>
              )}
            </div>
            <div className="inline-flex p-1 bg-[#F1F3F5] rounded-full">
              {(['expense', 'income', 'transfer'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTxType(t);
                    setCategory(
                      t === 'income'
                        ? 'Pocket Money'
                        : t === 'transfer'
                          ? 'Self Transfer'
                          : 'Food & Dining',
                    );
                  }}
                  className={`px-3.5 py-1 text-xs font-medium rounded-full transition-colors capitalize ${
                    txType === t ? 'bg-white text-[#0B0B0D] shadow-xs' : 'text-[#52525B]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">Merchant / Title</span>
              <input
                type="text"
                required
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder={
                  txType === 'expense'
                    ? 'e.g., Swiggy, Metro Pass'
                    : txType === 'transfer'
                      ? 'e.g., Savings to UPI Wallet'
                      : 'e.g., Stipend, Allowance'
                }
                className="paisa-input mt-1"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">Amount (₹)</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="450"
                className="paisa-input mt-1 font-mono"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="paisa-input mt-1"
              >
                {categoriesForType.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">Date</span>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="paisa-input mt-1"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-[#52525B]">Payment Method</span>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="paisa-input mt-1"
              >
                {(['UPI', 'Card', 'Cash', 'Bank'] as const).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>

            {accounts.length > 0 && (
              <label className="block">
                <span className="text-xs font-medium text-[#52525B]">
                  {txType === 'transfer' ? 'From Account' : 'Account'}
                </span>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="paisa-input mt-1"
                >
                  <option value="">Unassigned</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatINR(a.currentBalance)})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {txType === 'transfer' && accounts.length > 0 && (
              <label className="block">
                <span className="text-xs font-medium text-[#52525B]">To Account</span>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className="paisa-input mt-1"
                >
                  <option value="">Select destination</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className={`block ${txType === 'transfer' && accounts.length > 0 ? '' : 'sm:col-span-2'}`}>
              <span className="text-xs font-medium text-[#52525B]">Note (optional)</span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Context for your records"
                className="paisa-input mt-1"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#52525B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="w-4 h-4 accent-[#845CF6] rounded"
                />
                <Repeat className="w-3.5 h-3.5" />
                Recurring
              </label>
              {isRecurring && (
                <select
                  value={recurrenceRule}
                  onChange={(e) => setRecurrenceRule(e.target.value as RecurrenceRule)}
                  className="paisa-input min-h-[32px] py-1 px-2.5 text-xs w-auto rounded-full"
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
                className="px-4 py-2 text-xs font-medium text-[#52525B] hover:text-[#0B0B0D]"
              >
                Cancel
              </button>
              <button type="submit" disabled={saving} className="paisa-btn-primary px-5 py-2 text-xs">
                {saving ? 'Saving…' : editingId ? 'Update transaction' : 'Save transaction'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Ledger Table */}
      {subTab === 'ledger' && (
        <div className="bento-card overflow-hidden">
          <div className="p-4 border-b border-[#F1F3F5] space-y-3">
            <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setOffset(0);
                  }}
                  placeholder="Search merchant, category, note…"
                  className="paisa-input pl-10"
                />
              </div>
              <div className="inline-flex p-1 bg-[#F1F3F5] rounded-full w-fit">
                {(['all', 'expense', 'income', 'transfer'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setTypeFilter(f);
                      setOffset(0);
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded-full transition-colors capitalize whitespace-nowrap ${
                      typeFilter === f ? 'bg-white text-[#0B0B0D] shadow-xs' : 'text-[#52525B]'
                    }`}
                  >
                    {f === 'all' ? 'All' : f}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setOffset(0);
                }}
                className="paisa-input w-auto min-h-[34px] py-1 text-xs rounded-full"
              >
                <option value="All">All categories</option>
                {allCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={methodFilter}
                onChange={(e) => {
                  setMethodFilter(e.target.value);
                  setOffset(0);
                }}
                className="paisa-input w-auto min-h-[34px] py-1 text-xs rounded-full"
              >
                <option value="All">All methods</option>
                {(['UPI', 'Card', 'Cash', 'Bank'] as const).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              {accounts.length > 0 && (
                <select
                  value={accountFilter}
                  onChange={(e) => {
                    setAccountFilter(e.target.value);
                    setOffset(0);
                  }}
                  className="paisa-input w-auto min-h-[34px] py-1 text-xs rounded-full"
                >
                  <option value="">All accounts</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="date"
                aria-label="From date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setOffset(0);
                }}
                className="paisa-input w-auto min-h-[34px] py-1 px-3 text-xs rounded-full"
              />
              <span className="text-xs text-[#6B7280]">–</span>
              <input
                type="date"
                aria-label="To date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setOffset(0);
                }}
                className="paisa-input w-auto min-h-[34px] py-1 px-3 text-xs rounded-full"
              />

              {(search || typeFilter !== 'all' || categoryFilter !== 'All' || methodFilter !== 'All' || accountFilter || fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setTypeFilter('all');
                    setCategoryFilter('All');
                    setMethodFilter('All');
                    setAccountFilter('');
                    setFromDate('');
                    setToDate('');
                    setOffset(0);
                  }}
                  className="text-xs font-medium text-[#845CF6] hover:underline px-2"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className={`w-full text-sm transition-opacity ${loadingPage ? 'opacity-65' : 'opacity-100'}`}>
              <thead>
                <tr className="border-b border-[#F1F3F5] text-left text-xs font-medium text-[#6B7280] bg-[#F8F9FA]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Merchant</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F5]">
                {displayedRows.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F8F9FA] transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-[#6B7280] whitespace-nowrap">
                      {tx.date}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0B0B0D] flex items-center gap-1.5">
                        {tx.merchant}
                        {tx.isRecurring && (
                          <Repeat className="w-3 h-3 text-[#845CF6]" aria-label="Recurring" />
                        )}
                      </p>
                      <p className="text-xs text-[#6B7280] truncate max-w-xs">
                        {tx.type === 'transfer' && tx.accountId && tx.toAccountId
                          ? `${accountMap.get(tx.accountId) || 'Account'} → ${accountMap.get(tx.toAccountId) || 'Account'}`
                          : tx.note || (tx.accountId ? accountMap.get(tx.accountId) : '')}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-[#52525B] whitespace-nowrap">{tx.category}</td>
                    <td className="py-3 px-4 text-xs text-[#6B7280] whitespace-nowrap">
                      {tx.paymentMethod}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                        tx.type === 'income'
                          ? 'text-[#00A86B]'
                          : tx.type === 'transfer'
                            ? 'text-[#52525B]'
                            : 'text-[#0B0B0D]'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : tx.type === 'transfer' ? '⇄ ' : '−'}
                      {formatINR(tx.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(tx)}
                        aria-label={`Edit ${tx.merchant}`}
                        className="p-1.5 text-[#6B7280] hover:text-[#0B0B0D] transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(tx)}
                        aria-label={`Delete ${tx.merchant}`}
                        className="p-1.5 text-[#6B7280] hover:text-[#FF5428] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {displayedRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#6B7280]">
                      No transactions match your current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Server-side Pagination Bar */}
          <div className="px-4 py-3 border-t border-[#F1F3F5] flex items-center justify-between text-xs text-[#6B7280]">
            <span className="tabular-nums">
              {totalFiltered === 0
                ? '0 transactions'
                : `Showing ${offset + 1}–${Math.min(offset + displayedRows.length, totalFiltered)} of ${totalFiltered}`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offset === 0 || !online}
                onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F4F5F7] hover:bg-[#E5E7EB] disabled:opacity-40 text-[#0B0B0D] font-medium"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!pageData?.hasMore || !online}
                onClick={() => setOffset((o) => o + PAGE_SIZE)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F4F5F7] hover:bg-[#E5E7EB] disabled:opacity-40 text-[#0B0B0D] font-medium"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Accounts Tab */}
      {subTab === 'accounts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bento-card p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-[#845CF6]" />
              <h3 className="font-display text-lg font-semibold text-[#0B0B0D]">Add Account</h3>
            </div>
            <form onSubmit={handleCreateAccount} className="space-y-3">
              <label className="block">
                <span className="text-xs font-medium text-[#52525B]">Account Name</span>
                <input
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="e.g., SBI Savings, Paytm UPI, Cash"
                  className="paisa-input mt-1"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-[#52525B]">Account Type</span>
                <select
                  value={accType}
                  onChange={(e) => setAccType(e.target.value as AccountType)}
                  className="paisa-input mt-1"
                >
                  <option value="bank">Bank Account</option>
                  <option value="upi">UPI Wallet</option>
                  <option value="cash">Cash</option>
                  <option value="card">Credit Card</option>
                  <option value="investment">Investment</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-[#52525B]">Opening Balance (₹)</span>
                <input
                  type="number"
                  step="0.01"
                  value={accOpening}
                  onChange={(e) => setAccOpening(e.target.value)}
                  className="paisa-input mt-1 font-mono"
                />
              </label>
              <button type="submit" disabled={savingAccount} className="paisa-btn-primary w-full justify-center">
                {savingAccount ? 'Adding…' : 'Add account'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bento-card p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#0B0B0D]">Your Financial Accounts</h3>
            {accounts.length === 0 ? (
              <p className="py-10 text-sm text-[#6B7280] text-center">
                Create bank, UPI, cash, or card accounts to track exact balances and self-transfers.
              </p>
            ) : (
              <div className="divide-y divide-[#F1F3F5]">
                {accounts.map((acc) => (
                  <div key={acc.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#0B0B0D]">{acc.name}</p>
                      <p className="text-xs text-[#6B7280] capitalize">
                        {acc.type} · Opening {formatINR(acc.openingBalance)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-bold text-[#0B0B0D] tabular-nums">
                        {formatINR(acc.currentBalance)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeleteAccTarget(acc)}
                        aria-label={`Delete ${acc.name}`}
                        className="p-1.5 text-[#6B7280] hover:text-[#FF5428]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Budgets Tab */}
      {subTab === 'budgets' && (
        <div className="bento-card p-6">
          <div className="mb-5">
            <h3 className="font-display text-lg font-semibold text-[#0B0B0D]">Monthly Category Budgets</h3>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Set spending ceilings per category. Bars turn amber at 80% and coral at 100%.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {EXPENSE_CATEGORIES.map((cat) => {
              const limit = budgetMap.get(cat) ?? 0;
              const spent = spentByCategory.get(cat) ?? 0;
              const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
              const barColor =
                pct >= 100 ? 'bg-[#FF5428]' : pct >= 80 ? 'bg-[#F9C823]' : 'bg-[#00D084]';
              return (
                <div key={cat} className="border border-[#ECEEF0] rounded-2xl p-4 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0B0B0D]">{cat}</span>
                    <span className="font-mono text-xs text-[#6B7280] tabular-nums">
                      Spent {formatINR(spent)} {limit > 0 ? `(${pct}%)` : ''}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#F1F3F5] rounded-full overflow-hidden">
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
                      className="paisa-input min-h-[38px] py-1.5 font-mono"
                      placeholder="Monthly limit ₹"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveBudget(cat)}
                      disabled={savingBudgetCat === cat}
                      className="paisa-btn-primary min-h-[38px] px-4 text-xs"
                    >
                      {savingBudgetCat === cat ? 'Saving…' : 'Save'}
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
          <div className="bento-card p-6 space-y-4">
            <FileSpreadsheet className="w-6 h-6 text-[#0B0B0D]" />
            <div>
              <h3 className="font-display text-lg font-semibold text-[#0B0B0D]">CSV Bank Statement Import</h3>
              <p className="text-xs text-[#6B7280] mt-1 leading-relaxed">
                Upload a CSV statement from your Indian bank (supports DD/MM/YYYY, YYYY-MM-DD, Debit/Credit, or Amount columns). Duplicate rows are automatically detected and skipped on import.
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
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0B0B0D] bg-[#F4F1FF] rounded-2xl hover:bg-[#E6E0FF] transition-colors"
            >
              <Upload className="w-4 h-4" />
              Choose CSV file
            </button>

            {csvPreview.length > 0 && (
              <div className="pt-4 border-t border-[#F1F3F5] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#0B0B0D]">
                      Preview ({csvPreview.length} rows parsed)
                    </p>
                    {csvDupCount > 0 && (
                      <p className="text-[11px] text-[#B45309]">
                        {csvDupCount} likely duplicate{csvDupCount === 1 ? '' : 's'} will be skipped safely.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleCommitCsv}
                    disabled={importingCsv}
                    className="paisa-btn-primary px-4 py-1.5 text-xs"
                  >
                    {importingCsv ? 'Importing…' : `Import ${csvPreview.length - csvDupCount} new`}
                  </button>
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-[#F1F3F5] border border-[#ECEEF0] rounded-2xl">
                  {csvPreview.slice(0, 20).map((r, i) => {
                    const isDup = existingDuplicateKeys.has(r.duplicateKey);
                    return (
                      <div
                        key={i}
                        className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                          isDup ? 'bg-[#FFFBEB] opacity-75' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#0B0B0D] truncate">
                            {r.merchant} {isDup ? '(duplicate)' : ''}
                          </p>
                          <p className="text-[#6B7280]">
                            {r.date} · {r.category}
                          </p>
                        </div>
                        <span
                          className={`font-mono shrink-0 ${
                            r.type === 'income' ? 'text-[#00A86B]' : 'text-[#0B0B0D]'
                          }`}
                        >
                          {r.type === 'income' ? '+' : '−'}
                          {formatINR(r.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="bento-card p-6 space-y-4">
            <Camera className="w-6 h-6 text-[#0B0B0D]" />
            <div>
              <h3 className="font-display text-lg font-semibold text-[#0B0B0D]">AI Receipt Scanner</h3>
              <p className="text-xs text-[#6B7280] mt-1 leading-relaxed">
                Upload a photo of a canteen slip, grocery receipt, or printed bill (PNG, JPG, or WebP). Extracted values are always validated and shown in the form for your review before saving.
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
              disabled={scanningReceipt || !online}
              className="paisa-btn-primary px-5 py-2.5 text-sm disabled:opacity-50"
            >
              <Camera className="w-4 h-4" />
              {scanningReceipt ? 'Analyzing receipt…' : 'Upload receipt image'}
            </button>
          </div>
        </div>
      )}

      {/* In-app Delete Transaction Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm transaction deletion"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0B0B0D]">Delete transaction?</h3>
            <p className="text-sm text-[#52525B]">
              Remove <strong>{deleteTarget.merchant}</strong> ({formatINR(deleteTarget.amount)} on{' '}
              {deleteTarget.date}) permanently from your ledger?
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="paisa-btn-soft px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] rounded-full hover:bg-[#B91C1C] disabled:opacity-60"
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-app Delete Account Confirmation Modal */}
      {deleteAccTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm account deletion"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0B0B0D]">Remove account?</h3>
            <p className="text-sm text-[#52525B]">
              Remove <strong>{deleteAccTarget.name}</strong>? Existing transactions linked to it will be kept safely without an account tag.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteAccTarget(null)}
                className="paisa-btn-soft px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteAccount}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] rounded-full hover:bg-[#B91C1C]"
              >
                Remove account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
