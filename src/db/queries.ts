import { and, asc, desc, eq, gte, ilike, lte, or, sql, type SQL } from 'drizzle-orm';
import { db } from './index.ts';
import {
  academyProgress,
  accounts,
  bankConnections,
  bankSyncLogs,
  budgetLimits,
  netWorthItems,
  paperPositions,
  paperTrades,
  paymentOrders,
  savingsGoals,
  splitExpenses,
  subscriptions,
  transactions,
  users,
  userSubscriptions,
  webhookEvents,
} from './schema.ts';
import { ASSET_MAP } from '../data/paperMarket.ts';
import { fromDbNumeric, fromPaise, percentOf, roundMoney, toDbNumeric, toPaise } from '../lib/money.ts';
import { computePeriodBounds, type AnalyticsPeriod } from '../lib/financeMath.ts';
import { computeTransactionDedupHash } from '../lib/security.ts';
import type {
  AccountRecord,
  AccountType,
  AnalyticsResponse,
  PaymentMethod,
  RecurrenceRule,
  TransactionRecord,
  TransactionSource,
  TransactionType,
} from '../types/finance.ts';

function wrapDbError(label: string, error: unknown): never {
  console.error(`Database error (${label}):`, error);
  throw new Error('Unable to complete database request. Please try again.', { cause: error });
}

function mapUser(row: typeof users.$inferSelect) {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
    userType: row.userType as 'Student' | 'Professional',
    institution: row.institution,
    isHosteller: row.isHosteller,
    monthlyBudget: fromDbNumeric(row.monthlyBudget),
    targetSavings: fromDbNumeric(row.targetSavings),
    preferredLanguage: row.preferredLanguage as 'Hinglish' | 'Hindi' | 'English',
    virtualCash: fromDbNumeric(row.virtualCash),
    onboarded: row.onboarded,
  };
}

function mapTransaction(t: typeof transactions.$inferSelect): TransactionRecord {
  return {
    id: t.id,
    type: t.type as TransactionType,
    amount: fromDbNumeric(t.amount),
    category: t.category,
    merchant: t.merchant,
    note: t.note,
    paymentMethod: t.paymentMethod as PaymentMethod,
    accountId: t.accountId ?? null,
    toAccountId: t.toAccountId ?? null,
    date: t.date,
    source: t.source as TransactionSource,
    isRecurring: t.isRecurring,
    recurrenceRule: (t.recurrenceRule || '') as RecurrenceRule,
    clientRequestId: t.clientRequestId ?? null,
    createdAt: t.createdAt.toISOString(),
  };
}

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  avatarUrl?: string;
}) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (existing.length > 0) {
      return existing[0];
    }
    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        displayName: params.displayName || params.email.split('@')[0] || 'PaisaIQ User',
        avatarUrl: params.avatarUrl || '',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: params.email, updatedAt: new Date() },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

export async function deleteUserAccount(userId: number): Promise<boolean> {
  try {
    const deleted = await db.delete(users).where(eq(users.id, userId)).returning({ id: users.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteUserAccount', error);
  }
}

// ---------- Accounts ----------

export async function listAccountsWithBalances(userId: number): Promise<AccountRecord[]> {
  try {
    const [accRows, inRows, outRows, txInRows, txOutRows] = await Promise.all([
      db.select().from(accounts).where(eq(accounts.userId, userId)).orderBy(asc(accounts.id)),
      db
        .select({
          accountId: transactions.accountId,
          total: sql<string>`COALESCE(SUM(${transactions.amount}), 0)`,
        })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), eq(transactions.type, 'income')))
        .groupBy(transactions.accountId),
      db
        .select({
          accountId: transactions.accountId,
          total: sql<string>`COALESCE(SUM(${transactions.amount}), 0)`,
        })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), eq(transactions.type, 'expense')))
        .groupBy(transactions.accountId),
      db
        .select({
          accountId: transactions.toAccountId,
          total: sql<string>`COALESCE(SUM(${transactions.amount}), 0)`,
        })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), eq(transactions.type, 'transfer')))
        .groupBy(transactions.toAccountId),
      db
        .select({
          accountId: transactions.accountId,
          total: sql<string>`COALESCE(SUM(${transactions.amount}), 0)`,
        })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), eq(transactions.type, 'transfer')))
        .groupBy(transactions.accountId),
    ]);

    const deltaPaise = new Map<number, number>();
    const bump = (accId: number | null, delta: number) => {
      if (!accId) return;
      deltaPaise.set(accId, (deltaPaise.get(accId) ?? 0) + delta);
    };

    for (const r of inRows) bump(r.accountId, toPaise(r.total));
    for (const r of outRows) bump(r.accountId, -toPaise(r.total));
    for (const r of txInRows) bump(r.accountId, toPaise(r.total));
    for (const r of txOutRows) bump(r.accountId, -toPaise(r.total));

    return accRows.map((a) => {
      const opening = fromDbNumeric(a.openingBalance);
      const current = fromPaise(toPaise(opening) + (deltaPaise.get(a.id) ?? 0));
      return {
        id: a.id,
        name: a.name,
        type: a.type as AccountType,
        openingBalance: opening,
        currentBalance: current,
        currency: a.currency,
        isDefault: a.isDefault,
      };
    });
  } catch (error) {
    wrapDbError('listAccountsWithBalances', error);
  }
}

export async function createAccount(
  userId: number,
  input: {
    name: string;
    type: AccountType;
    openingBalance: number;
    isDefault?: boolean;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      if (input.isDefault) {
        await tx.update(accounts).set({ isDefault: false }).where(eq(accounts.userId, userId));
      }
      const [row] = await tx
        .insert(accounts)
        .values({
          userId,
          name: input.name,
          type: input.type,
          openingBalance: toDbNumeric(input.openingBalance),
          currency: 'INR',
          isDefault: Boolean(input.isDefault),
        })
        .returning();
      return {
        id: row.id,
        name: row.name,
        type: row.type as AccountType,
        openingBalance: fromDbNumeric(row.openingBalance),
        currentBalance: fromDbNumeric(row.openingBalance),
        currency: row.currency,
        isDefault: row.isDefault,
      };
    });
  } catch (error) {
    wrapDbError('createAccount', error);
  }
}

export async function updateAccount(
  userId: number,
  id: number,
  input: Partial<{ name: string; type: AccountType; openingBalance: number; isDefault: boolean }>,
) {
  try {
    return await db.transaction(async (tx) => {
      if (input.isDefault) {
        await tx.update(accounts).set({ isDefault: false }).where(eq(accounts.userId, userId));
      }
      const patch: Partial<typeof accounts.$inferInsert> = { updatedAt: new Date() };
      if (input.name !== undefined) patch.name = input.name;
      if (input.type !== undefined) patch.type = input.type;
      if (input.openingBalance !== undefined) patch.openingBalance = toDbNumeric(input.openingBalance);
      if (input.isDefault !== undefined) patch.isDefault = input.isDefault;

      const [row] = await tx
        .update(accounts)
        .set(patch)
        .where(and(eq(accounts.id, id), eq(accounts.userId, userId)))
        .returning();
      return row ?? null;
    });
  } catch (error) {
    wrapDbError('updateAccount', error);
  }
}

export async function deleteAccount(userId: number, id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(accounts)
      .where(and(eq(accounts.id, id), eq(accounts.userId, userId)))
      .returning({ id: accounts.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteAccount', error);
  }
}

async function verifyUserOwnsAccount(userId: number, accountId?: number | null): Promise<number | null> {
  if (!accountId) return null;
  const rows = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)))
    .limit(1);
  if (rows.length === 0) {
    throw new Error('ACCOUNT_NOT_FOUND');
  }
  return rows[0].id;
}

// ---------- Dashboard Snapshot ----------

export async function getDashboardSnapshot(userRow: typeof users.$inferSelect) {
  try {
    const uid = userRow.id;
    const [
      accountList,
      txRows,
      budgetRows,
      goalRows,
      splitRows,
      subRows,
      nwRows,
      acRows,
      posRows,
      tradeRows,
    ] = await Promise.all([
      listAccountsWithBalances(uid),
      db
        .select()
        .from(transactions)
        .where(eq(transactions.userId, uid))
        .orderBy(desc(transactions.date), desc(transactions.id))
        .limit(500),
      db.select().from(budgetLimits).where(eq(budgetLimits.userId, uid)),
      db.select().from(savingsGoals).where(eq(savingsGoals.userId, uid)).orderBy(desc(savingsGoals.id)),
      db.select().from(splitExpenses).where(eq(splitExpenses.userId, uid)).orderBy(desc(splitExpenses.date)),
      db.select().from(subscriptions).where(eq(subscriptions.userId, uid)).orderBy(subscriptions.nextBillingDate),
      db.select().from(netWorthItems).where(eq(netWorthItems.userId, uid)).orderBy(desc(netWorthItems.amount)),
      db.select().from(academyProgress).where(eq(academyProgress.userId, uid)),
      db.select().from(paperPositions).where(eq(paperPositions.userId, uid)),
      db
        .select()
        .from(paperTrades)
        .where(eq(paperTrades.userId, uid))
        .orderBy(desc(paperTrades.tradedAt))
        .limit(40),
    ]);

    return {
      user: mapUser(userRow),
      accounts: accountList,
      transactions: txRows.map(mapTransaction),
      budgets: budgetRows.map((b) => ({
        id: b.id,
        category: b.category,
        monthlyLimit: fromDbNumeric(b.monthlyLimit),
      })),
      goals: goalRows.map((g) => ({
        id: g.id,
        title: g.title,
        targetAmount: fromDbNumeric(g.targetAmount),
        currentAmount: fromDbNumeric(g.currentAmount),
        targetDate: g.targetDate,
        category: g.category,
      })),
      splits: splitRows.map((s) => {
        let participants: { name: string; share: number; settled: boolean }[] = [];
        try {
          participants = JSON.parse(s.participantsJson);
        } catch {
          participants = [];
        }
        return {
          id: s.id,
          title: s.title,
          totalAmount: fromDbNumeric(s.totalAmount),
          paidBy: s.paidBy,
          category: s.category,
          date: s.date,
          participants,
        };
      }),
      subscriptions: subRows.map((s) => ({
        id: s.id,
        name: s.name,
        amount: fromDbNumeric(s.amount),
        billingCycle: s.billingCycle as 'Monthly' | 'Annual',
        nextBillingDate: s.nextBillingDate,
        category: s.category,
        active: s.active,
      })),
      netWorthItems: nwRows.map((n) => ({
        id: n.id,
        kind: n.kind as 'asset' | 'liability',
        name: n.name,
        amount: fromDbNumeric(n.amount),
        category: n.category,
      })),
      academyProgress: acRows.map((a) => ({
        id: a.id,
        lessonId: a.lessonId,
        completed: a.completed,
        quizScore: a.quizScore,
      })),
      paperPositions: posRows.map((p) => ({
        id: p.id,
        symbol: p.symbol,
        quantity: p.quantity,
        avgPrice: fromDbNumeric(p.avgPrice),
      })),
      paperTrades: tradeRows.map((t) => ({
        id: t.id,
        symbol: t.symbol,
        side: t.side as 'BUY' | 'SELL',
        quantity: t.quantity,
        price: fromDbNumeric(t.price),
        total: fromDbNumeric(t.total),
        tradedAt: t.tradedAt.toISOString(),
      })),
    };
  } catch (error) {
    wrapDbError('getDashboardSnapshot', error);
  }
}

export async function updateUserProfile(
  userId: number,
  data: Partial<{
    displayName: string;
    userType: string;
    institution: string;
    isHosteller: boolean;
    monthlyBudget: number;
    targetSavings: number;
    preferredLanguage: string;
    onboarded: boolean;
  }>,
) {
  try {
    const patch: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (data.displayName !== undefined) patch.displayName = data.displayName;
    if (data.userType !== undefined) patch.userType = data.userType;
    if (data.institution !== undefined) patch.institution = data.institution;
    if (data.isHosteller !== undefined) patch.isHosteller = data.isHosteller;
    if (data.monthlyBudget !== undefined) patch.monthlyBudget = toDbNumeric(data.monthlyBudget);
    if (data.targetSavings !== undefined) patch.targetSavings = toDbNumeric(data.targetSavings);
    if (data.preferredLanguage !== undefined) patch.preferredLanguage = data.preferredLanguage;
    if (data.onboarded !== undefined) patch.onboarded = data.onboarded;

    const [updated] = await db.update(users).set(patch).where(eq(users.id, userId)).returning();
    return updated ? mapUser(updated) : null;
  } catch (error) {
    wrapDbError('updateUserProfile', error);
  }
}

// ---------- Transactions CRUD, Search, Pagination & Export ----------

export interface TransactionFilters {
  search?: string;
  type?: 'all' | TransactionType;
  category?: string;
  paymentMethod?: string;
  accountId?: number;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

function buildTransactionWhere(userId: number, filters: TransactionFilters): SQL[] {
  const conditions: SQL[] = [eq(transactions.userId, userId)];

  if (filters.type && filters.type !== 'all') {
    conditions.push(eq(transactions.type, filters.type));
  }
  if (filters.category && filters.category !== 'All') {
    conditions.push(eq(transactions.category, filters.category));
  }
  if (filters.paymentMethod && filters.paymentMethod !== 'All') {
    conditions.push(eq(transactions.paymentMethod, filters.paymentMethod));
  }
  if (filters.accountId && filters.accountId > 0) {
    const accMatch = or(
      eq(transactions.accountId, filters.accountId),
      eq(transactions.toAccountId, filters.accountId),
    );
    if (accMatch) conditions.push(accMatch);
  }
  if (filters.from && /^\d{4}-\d{2}-\d{2}$/.test(filters.from)) {
    conditions.push(gte(transactions.date, filters.from));
  }
  if (filters.to && /^\d{4}-\d{2}-\d{2}$/.test(filters.to)) {
    conditions.push(lte(transactions.date, filters.to));
  }
  if (filters.search && filters.search.trim()) {
    const pattern = `%${filters.search.trim().slice(0, 80)}%`;
    const searchClause = or(
      ilike(transactions.merchant, pattern),
      ilike(transactions.category, pattern),
      ilike(transactions.note, pattern),
    );
    if (searchClause) conditions.push(searchClause);
  }

  return conditions;
}

export async function listTransactions(userId: number, filters: TransactionFilters) {
  try {
    const limit = Math.min(200, Math.max(1, filters.limit ?? 50));
    const offset = Math.max(0, filters.offset ?? 0);
    const whereClause = and(...buildTransactionWhere(userId, filters));

    const [rows, countRows] = await Promise.all([
      db
        .select()
        .from(transactions)
        .where(whereClause)
        .orderBy(desc(transactions.date), desc(transactions.id))
        .limit(limit)
        .offset(offset),
      db
        .select({ total: sql<number>`COUNT(*)::int` })
        .from(transactions)
        .where(whereClause),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    return {
      items: rows.map(mapTransaction),
      total,
      limit,
      offset,
      hasMore: offset + rows.length < total,
    };
  } catch (error) {
    wrapDbError('listTransactions', error);
  }
}

export async function exportTransactionsForCsv(userId: number, filters: TransactionFilters) {
  try {
    const whereClause = and(...buildTransactionWhere(userId, filters));
    const rows = await db
      .select()
      .from(transactions)
      .where(whereClause)
      .orderBy(desc(transactions.date), desc(transactions.id))
      .limit(10000);
    return rows.map(mapTransaction);
  } catch (error) {
    wrapDbError('exportTransactionsForCsv', error);
  }
}

export async function createTransaction(
  userId: number,
  input: {
    type: TransactionType;
    amount: number;
    category: string;
    merchant: string;
    note?: string;
    paymentMethod: string;
    accountId?: number | null;
    toAccountId?: number | null;
    date: string;
    source?: string;
    clientRequestId?: string | null;
    isRecurring?: boolean;
    recurrenceRule?: string;
    allowDuplicate?: boolean;
  },
): Promise<{ transaction: TransactionRecord; duplicate: boolean }> {
  try {
    const accountId = await verifyUserOwnsAccount(userId, input.accountId);
    const toAccountId =
      input.type === 'transfer' ? await verifyUserOwnsAccount(userId, input.toAccountId) : null;

    if (input.clientRequestId) {
      const existingByReq = await db
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            eq(transactions.clientRequestId, input.clientRequestId),
          ),
        )
        .limit(1);
      if (existingByReq.length > 0) {
        return { transaction: mapTransaction(existingByReq[0]), duplicate: true };
      }
    }

    const dedupHash = input.allowDuplicate
      ? null
      : computeTransactionDedupHash({
          date: input.date,
          type: input.type,
          amountPaise: toPaise(input.amount),
          merchant: input.merchant,
          accountId,
        });

    const inserted = await db
      .insert(transactions)
      .values({
        userId,
        type: input.type,
        amount: toDbNumeric(input.amount),
        category: input.category,
        merchant: input.merchant,
        note: input.note || '',
        paymentMethod: input.paymentMethod,
        accountId,
        toAccountId,
        date: input.date,
        source: input.source || 'manual',
        dedupHash,
        clientRequestId: input.clientRequestId || null,
        isRecurring: Boolean(input.isRecurring),
        recurrenceRule: input.isRecurring ? input.recurrenceRule || 'monthly' : '',
      })
      .onConflictDoNothing()
      .returning();

    if (inserted.length > 0) {
      return { transaction: mapTransaction(inserted[0]), duplicate: false };
    }

    // Conflict hit (either clientRequestId or dedupHash)
    if (dedupHash) {
      const existing = await db
        .select()
        .from(transactions)
        .where(and(eq(transactions.userId, userId), eq(transactions.dedupHash, dedupHash)))
        .limit(1);
      if (existing.length > 0) {
        return { transaction: mapTransaction(existing[0]), duplicate: true };
      }
    }
    throw new Error('DUPLICATE_TRANSACTION');
  } catch (error) {
    if (error instanceof Error && (error.message === 'ACCOUNT_NOT_FOUND' || error.message === 'DUPLICATE_TRANSACTION')) {
      throw error;
    }
    wrapDbError('createTransaction', error);
  }
}

export async function updateTransaction(
  userId: number,
  id: number,
  input: Partial<{
    type: TransactionType;
    amount: number;
    category: string;
    merchant: string;
    note: string;
    paymentMethod: string;
    accountId: number | null;
    toAccountId: number | null;
    date: string;
    isRecurring: boolean;
    recurrenceRule: string;
  }>,
): Promise<TransactionRecord | null> {
  try {
    const existingRows = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
      .limit(1);
    if (existingRows.length === 0) return null;
    const current = existingRows[0];

    const nextType = input.type ?? (current.type as TransactionType);
    const accountId =
      input.accountId !== undefined
        ? await verifyUserOwnsAccount(userId, input.accountId)
        : current.accountId;
    const toAccountId =
      nextType === 'transfer'
        ? input.toAccountId !== undefined
          ? await verifyUserOwnsAccount(userId, input.toAccountId)
          : current.toAccountId
        : null;

    const patch: Partial<typeof transactions.$inferInsert> = {
      updatedAt: new Date(),
      type: nextType,
      accountId,
      toAccountId,
    };
    if (input.amount !== undefined) patch.amount = toDbNumeric(input.amount);
    if (input.category !== undefined) patch.category = input.category;
    if (input.merchant !== undefined) patch.merchant = input.merchant;
    if (input.note !== undefined) patch.note = input.note;
    if (input.paymentMethod !== undefined) patch.paymentMethod = input.paymentMethod;
    if (input.date !== undefined) patch.date = input.date;
    if (input.isRecurring !== undefined) {
      patch.isRecurring = input.isRecurring;
      patch.recurrenceRule = input.isRecurring ? input.recurrenceRule || current.recurrenceRule || 'monthly' : '';
    } else if (input.recurrenceRule !== undefined) {
      patch.recurrenceRule = input.recurrenceRule;
    }

    // Recompute dedup hash safely when core identity fields change (nullable if conflict)
    const nextDate = input.date ?? current.date;
    const nextAmountPaise =
      input.amount !== undefined ? toPaise(input.amount) : toPaise(current.amount);
    const nextMerchant = input.merchant ?? current.merchant;
    patch.dedupHash = computeTransactionDedupHash({
      date: nextDate,
      type: nextType,
      amountPaise: nextAmountPaise,
      merchant: nextMerchant,
      accountId,
    });

    const [updated] = await db
      .update(transactions)
      .set(patch)
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
      .returning();

    return updated ? mapTransaction(updated) : null;
  } catch (error) {
    if (error instanceof Error && error.message === 'ACCOUNT_NOT_FOUND') {
      throw error;
    }
    const pgCode = (error as { code?: string; cause?: { code?: string } })?.code ||
      (error as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      throw new Error('DUPLICATE_TRANSACTION');
    }
    wrapDbError('updateTransaction', error);
  }
}

export async function bulkCreateTransactions(
  userId: number,
  rows: {
    type: TransactionType;
    amount: number;
    category: string;
    merchant: string;
    note: string;
    paymentMethod: string;
    accountId?: number | null;
    date: string;
    source: string;
  }[],
): Promise<{ inserted: TransactionRecord[]; duplicates: number }> {
  try {
    if (rows.length === 0) return { inserted: [], duplicates: 0 };

    // Deduplicate within the submitted batch itself
    const seen = new Set<string>();
    const prepared: (typeof transactions.$inferInsert)[] = [];
    let batchDupes = 0;

    for (const r of rows) {
      const hash = computeTransactionDedupHash({
        date: r.date,
        type: r.type,
        amountPaise: toPaise(r.amount),
        merchant: r.merchant,
        accountId: r.accountId ?? null,
      });
      if (seen.has(hash)) {
        batchDupes++;
        continue;
      }
      seen.add(hash);
      prepared.push({
        userId,
        type: r.type,
        amount: toDbNumeric(r.amount),
        category: r.category,
        merchant: r.merchant,
        note: r.note,
        paymentMethod: r.paymentMethod,
        accountId: r.accountId ?? null,
        date: r.date,
        source: r.source,
        dedupHash: hash,
      });
    }

    if (prepared.length === 0) {
      return { inserted: [], duplicates: batchDupes };
    }

    const inserted = await db
      .insert(transactions)
      .values(prepared)
      .onConflictDoNothing()
      .returning();

    const dbDupes = prepared.length - inserted.length;
    return {
      inserted: inserted.map(mapTransaction),
      duplicates: batchDupes + dbDupes,
    };
  } catch (error) {
    wrapDbError('bulkCreateTransactions', error);
  }
}

export async function deleteTransaction(userId: number, id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(transactions)
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
      .returning({ id: transactions.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteTransaction', error);
  }
}

// ---------- Server-Side SQL Analytics ----------

export async function getAnalytics(
  userId: number,
  period: AnalyticsPeriod = 'month',
  customFrom?: string,
  customTo?: string,
): Promise<AnalyticsResponse> {
  try {
    const bounds = computePeriodBounds(period, customFrom, customTo);
    const periodConditions: SQL[] = [eq(transactions.userId, userId)];
    if (bounds.from) periodConditions.push(gte(transactions.date, bounds.from));
    if (bounds.to) periodConditions.push(lte(transactions.date, bounds.to));
    const periodWhere = and(...periodConditions);

    const monthStart = computePeriodBounds('month').from!;
    const monthEnd = computePeriodBounds('month').to!;

    const [
      totalsRows,
      catRows,
      monthlyRows,
      dailyRows,
      budgetRows,
      monthCatRows,
      subRows,
      recurringCountRows,
      accountList,
      nwRows,
      recentExpenseRows,
    ] = await Promise.all([
      db
        .select({
          income: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'income' THEN ${transactions.amount} ELSE 0 END), 0)`,
          expense: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'expense' THEN ${transactions.amount} ELSE 0 END), 0)`,
          transferVolume: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'transfer' THEN ${transactions.amount} ELSE 0 END), 0)`,
          txCount: sql<number>`COUNT(*)::int`,
        })
        .from(transactions)
        .where(periodWhere),
      db
        .select({
          category: transactions.category,
          amount: sql<string>`COALESCE(SUM(${transactions.amount}), 0)`,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(transactions)
        .where(and(periodWhere, eq(transactions.type, 'expense')))
        .groupBy(transactions.category)
        .orderBy(sql`SUM(${transactions.amount}) DESC`),
      db
        .select({
          month: sql<string>`SUBSTRING(${transactions.date}, 1, 7)`,
          income: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'income' THEN ${transactions.amount} ELSE 0 END), 0)`,
          expense: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'expense' THEN ${transactions.amount} ELSE 0 END), 0)`,
        })
        .from(transactions)
        .where(eq(transactions.userId, userId))
        .groupBy(sql`SUBSTRING(${transactions.date}, 1, 7)`)
        .orderBy(sql`SUBSTRING(${transactions.date}, 1, 7) DESC`)
        .limit(12),
      db
        .select({
          date: transactions.date,
          income: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'income' THEN ${transactions.amount} ELSE 0 END), 0)`,
          expense: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.type} = 'expense' THEN ${transactions.amount} ELSE 0 END), 0)`,
        })
        .from(transactions)
        .where(periodWhere)
        .groupBy(transactions.date)
        .orderBy(asc(transactions.date)),
      db.select().from(budgetLimits).where(eq(budgetLimits.userId, userId)),
      db
        .select({
          category: transactions.category,
          spent: sql<string>`COALESCE(SUM(${transactions.amount}), 0)`,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            eq(transactions.type, 'expense'),
            gte(transactions.date, monthStart),
            lte(transactions.date, monthEnd),
          ),
        )
        .groupBy(transactions.category),
      db
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), eq(subscriptions.active, true))),
      db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), eq(transactions.isRecurring, true))),
      listAccountsWithBalances(userId),
      db.select().from(netWorthItems).where(eq(netWorthItems.userId, userId)),
      db
        .select()
        .from(transactions)
        .where(and(periodWhere, eq(transactions.type, 'expense')))
        .orderBy(desc(transactions.amount))
        .limit(60),
    ]);

    const income = fromDbNumeric(totalsRows[0]?.income);
    const expense = fromDbNumeric(totalsRows[0]?.expense);
    const transferVolume = fromDbNumeric(totalsRows[0]?.transferVolume);
    const transactionCount = Number(totalsRows[0]?.txCount ?? 0);
    const netSavings = fromPaise(toPaise(income) - toPaise(expense));
    const savingsRate = income > 0 ? percentOf(netSavings, income) : 0;

    const categorySpending = catRows.map((r) => {
      const amount = fromDbNumeric(r.amount);
      return {
        category: r.category,
        amount,
        count: Number(r.count),
        pct: percentOf(amount, expense),
      };
    });

    const monthlySeries = monthlyRows
      .slice()
      .reverse()
      .map((r) => {
        const inc = fromDbNumeric(r.income);
        const exp = fromDbNumeric(r.expense);
        const [y, m] = r.month.split('-').map(Number);
        const label =
          y && m
            ? new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'short', year: '2-digit' })
            : r.month;
        return { month: r.month, label, income: inc, expense: exp, net: fromPaise(toPaise(inc) - toPaise(exp)) };
      });

    // Build daily series with cumulative net cashflow
    let runningPaise = 0;
    const dailySeries = dailyRows.map((r) => {
      const inc = fromDbNumeric(r.income);
      const exp = fromDbNumeric(r.expense);
      const netPaise = toPaise(inc) - toPaise(exp);
      runningPaise += netPaise;
      const dt = new Date(`${r.date}T00:00:00`);
      const label = Number.isNaN(dt.getTime())
        ? r.date
        : dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      return {
        date: r.date,
        label,
        income: inc,
        expense: exp,
        net: fromPaise(netPaise),
        cumulativeNet: fromPaise(runningPaise),
      };
    });

    const spentByMonthCat = new Map<string, number>();
    for (const r of monthCatRows) {
      spentByMonthCat.set(r.category, fromDbNumeric(r.spent));
    }
    const budgetUtilization = budgetRows.map((b) => {
      const limit = fromDbNumeric(b.monthlyLimit);
      const spent = spentByMonthCat.get(b.category) ?? 0;
      return {
        category: b.category,
        limit,
        spent,
        remaining: fromPaise(toPaise(limit) - toPaise(spent)),
        pct: limit > 0 ? percentOf(spent, limit) : 0,
      };
    });

    let subMonthlyPaise = 0;
    for (const s of subRows) {
      const amtPaise = toPaise(fromDbNumeric(s.amount));
      subMonthlyPaise += s.billingCycle === 'Annual' ? Math.round(amtPaise / 12) : amtPaise;
    }

    let assetsPaise = 0;
    let liabilitiesPaise = 0;
    for (const n of nwRows) {
      const p = toPaise(fromDbNumeric(n.amount));
      if (n.kind === 'asset') assetsPaise += p;
      else liabilitiesPaise += p;
    }

    const totalAccountBalancePaise = accountList.reduce(
      (sum, a) => sum + toPaise(a.currentBalance),
      0,
    );

    // Simple statistical unusual spend detection (tx > 2.5x category average when category has >= 3 tx)
    const catStats = new Map<string, { sum: number; count: number }>();
    for (const c of catRows) {
      catStats.set(c.category, { sum: fromDbNumeric(c.amount), count: Number(c.count) });
    }
    const unusualSpends: AnalyticsResponse['unusualSpends'] = [];
    for (const tx of recentExpenseRows) {
      const amt = fromDbNumeric(tx.amount);
      const stat = catStats.get(tx.category);
      if (stat && stat.count >= 3) {
        const avg = stat.sum / stat.count;
        if (avg > 0 && amt > avg * 2.5 && amt >= 500) {
          unusualSpends.push({
            id: tx.id,
            merchant: tx.merchant,
            category: tx.category,
            amount: amt,
            date: tx.date,
            reason: `${(amt / avg).toFixed(1)}× higher than your ${tx.category} average`,
          });
        }
      }
      if (unusualSpends.length >= 5) break;
    }

    return {
      period,
      label: bounds.label,
      from: bounds.from,
      to: bounds.to,
      totals: {
        income,
        expense,
        netSavings,
        savingsRate,
        transferVolume,
        transactionCount,
      },
      categorySpending,
      monthlySeries,
      dailySeries,
      budgetUtilization,
      recurring: {
        monthlyEquivalent: fromPaise(subMonthlyPaise),
        activeSubscriptions: subRows.length,
        recurringTransactions: Number(recurringCountRows[0]?.count ?? 0),
      },
      accounts: accountList,
      totalAccountBalance: fromPaise(totalAccountBalancePaise),
      netWorth: {
        assets: fromPaise(assetsPaise),
        liabilities: fromPaise(liabilitiesPaise),
        net: fromPaise(assetsPaise - liabilitiesPaise),
      },
      unusualSpends,
    };
  } catch (error) {
    wrapDbError('getAnalytics', error);
  }
}

// ---------- Budgets, Goals, Splits, Subscriptions, Net Worth ----------

export async function upsertBudget(userId: number, category: string, monthlyLimit: number) {
  try {
    const [row] = await db
      .insert(budgetLimits)
      .values({ userId, category, monthlyLimit: toDbNumeric(monthlyLimit) })
      .onConflictDoUpdate({
        target: [budgetLimits.userId, budgetLimits.category],
        set: { monthlyLimit: toDbNumeric(monthlyLimit), updatedAt: new Date() },
      })
      .returning();
    return {
      id: row.id,
      category: row.category,
      monthlyLimit: fromDbNumeric(row.monthlyLimit),
    };
  } catch (error) {
    wrapDbError('upsertBudget', error);
  }
}

export async function createGoal(
  userId: number,
  input: {
    title: string;
    targetAmount: number;
    currentAmount?: number;
    targetDate?: string;
    category: string;
  },
) {
  try {
    const [row] = await db
      .insert(savingsGoals)
      .values({
        userId,
        title: input.title,
        targetAmount: toDbNumeric(input.targetAmount),
        currentAmount: toDbNumeric(input.currentAmount || 0),
        targetDate: input.targetDate || '',
        category: input.category,
      })
      .returning();
    return {
      id: row.id,
      title: row.title,
      targetAmount: fromDbNumeric(row.targetAmount),
      currentAmount: fromDbNumeric(row.currentAmount),
      targetDate: row.targetDate,
      category: row.category,
    };
  } catch (error) {
    wrapDbError('createGoal', error);
  }
}

export async function updateGoal(
  userId: number,
  id: number,
  input: Partial<{ title: string; targetAmount: number; currentAmount: number; targetDate: string }>,
) {
  try {
    const patch: Partial<typeof savingsGoals.$inferInsert> = {};
    if (input.title !== undefined) patch.title = input.title;
    if (input.targetAmount !== undefined) patch.targetAmount = toDbNumeric(input.targetAmount);
    if (input.currentAmount !== undefined) patch.currentAmount = toDbNumeric(input.currentAmount);
    if (input.targetDate !== undefined) patch.targetDate = input.targetDate;

    const [row] = await db
      .update(savingsGoals)
      .set(patch)
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
      .returning();
    return row
      ? {
          id: row.id,
          title: row.title,
          targetAmount: fromDbNumeric(row.targetAmount),
          currentAmount: fromDbNumeric(row.currentAmount),
          targetDate: row.targetDate,
          category: row.category,
        }
      : null;
  } catch (error) {
    wrapDbError('updateGoal', error);
  }
}

export async function deleteGoal(userId: number, id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(savingsGoals)
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
      .returning({ id: savingsGoals.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteGoal', error);
  }
}

export async function createSplit(
  userId: number,
  input: {
    title: string;
    totalAmount: number;
    paidBy: string;
    category: string;
    date: string;
    participants: { name: string; share: number; settled: boolean }[];
  },
) {
  try {
    const [row] = await db
      .insert(splitExpenses)
      .values({
        userId,
        title: input.title,
        totalAmount: toDbNumeric(input.totalAmount),
        paidBy: input.paidBy,
        category: input.category,
        date: input.date,
        participantsJson: JSON.stringify(
          input.participants.map((p) => ({ ...p, share: roundMoney(p.share) })),
        ),
      })
      .returning();
    return {
      id: row.id,
      title: row.title,
      totalAmount: fromDbNumeric(row.totalAmount),
      paidBy: row.paidBy,
      category: row.category,
      date: row.date,
      participants: input.participants,
    };
  } catch (error) {
    wrapDbError('createSplit', error);
  }
}

export async function updateSplitParticipants(
  userId: number,
  id: number,
  participants: { name: string; share: number; settled: boolean }[],
) {
  try {
    const [row] = await db
      .update(splitExpenses)
      .set({
        participantsJson: JSON.stringify(
          participants.map((p) => ({ ...p, share: roundMoney(p.share) })),
        ),
      })
      .where(and(eq(splitExpenses.id, id), eq(splitExpenses.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('updateSplitParticipants', error);
  }
}

export async function deleteSplit(userId: number, id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(splitExpenses)
      .where(and(eq(splitExpenses.id, id), eq(splitExpenses.userId, userId)))
      .returning({ id: splitExpenses.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteSplit', error);
  }
}

export async function createSubscription(
  userId: number,
  input: {
    name: string;
    amount: number;
    billingCycle: 'Monthly' | 'Annual';
    nextBillingDate: string;
    category: string;
  },
) {
  try {
    const [row] = await db
      .insert(subscriptions)
      .values({
        userId,
        name: input.name,
        amount: toDbNumeric(input.amount),
        billingCycle: input.billingCycle,
        nextBillingDate: input.nextBillingDate,
        category: input.category,
        active: true,
      })
      .returning();
    return {
      id: row.id,
      name: row.name,
      amount: fromDbNumeric(row.amount),
      billingCycle: row.billingCycle as 'Monthly' | 'Annual',
      nextBillingDate: row.nextBillingDate,
      category: row.category,
      active: row.active,
    };
  } catch (error) {
    wrapDbError('createSubscription', error);
  }
}

export async function toggleSubscription(userId: number, id: number, active: boolean) {
  try {
    const [row] = await db
      .update(subscriptions)
      .set({ active })
      .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('toggleSubscription', error);
  }
}

export async function deleteSubscription(userId: number, id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(subscriptions)
      .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)))
      .returning({ id: subscriptions.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteSubscription', error);
  }
}

export async function createNetWorthItem(
  userId: number,
  input: { kind: 'asset' | 'liability'; name: string; amount: number; category: string },
) {
  try {
    const [row] = await db
      .insert(netWorthItems)
      .values({
        userId,
        kind: input.kind,
        name: input.name,
        amount: toDbNumeric(input.amount),
        category: input.category,
      })
      .returning();
    return {
      id: row.id,
      kind: row.kind as 'asset' | 'liability',
      name: row.name,
      amount: fromDbNumeric(row.amount),
      category: row.category,
    };
  } catch (error) {
    wrapDbError('createNetWorthItem', error);
  }
}

export async function deleteNetWorthItem(userId: number, id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(netWorthItems)
      .where(and(eq(netWorthItems.id, id), eq(netWorthItems.userId, userId)))
      .returning({ id: netWorthItems.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteNetWorthItem', error);
  }
}

export async function completeAcademyLesson(userId: number, lessonId: string, quizScore: number) {
  try {
    const [row] = await db
      .insert(academyProgress)
      .values({ userId, lessonId, completed: true, quizScore })
      .onConflictDoUpdate({
        target: [academyProgress.userId, academyProgress.lessonId],
        set: { completed: true, quizScore, completedAt: new Date() },
      })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('completeAcademyLesson', error);
  }
}

// ---------- Paper Trading (Atomic Balance Guard) ----------

export async function executePaperOrder(
  userId: number,
  input: { symbol: string; side: 'BUY' | 'SELL'; quantity: number },
) {
  const asset = ASSET_MAP.get(input.symbol);
  if (!asset) {
    throw new Error('Unknown ticker symbol.');
  }
  const qty = Math.floor(input.quantity);
  if (qty <= 0) {
    throw new Error('Quantity must be at least 1.');
  }

  try {
    return await db.transaction(async (tx) => {
      const totalPaise = toPaise(asset.price) * qty;
      const total = fromPaise(totalPaise);
      const totalStr = toDbNumeric(total);

      const existingRows = await tx
        .select()
        .from(paperPositions)
        .where(and(eq(paperPositions.userId, userId), eq(paperPositions.symbol, input.symbol)))
        .limit(1);
      const existing = existingRows[0];

      if (input.side === 'BUY') {
        const debited = await tx
          .update(users)
          .set({
            virtualCash: sql`${users.virtualCash} - ${totalStr}::numeric`,
            updatedAt: new Date(),
          })
          .where(and(eq(users.id, userId), sql`${users.virtualCash} >= ${totalStr}::numeric`))
          .returning({ id: users.id });

        if (debited.length === 0) {
          throw new Error('Insufficient virtual cash balance for this order.');
        }

        if (existing) {
          const newQty = existing.quantity + qty;
          const prevCostPaise = toPaise(fromDbNumeric(existing.avgPrice)) * existing.quantity;
          const newAvg = fromPaise(Math.round((prevCostPaise + totalPaise) / newQty));
          await tx
            .update(paperPositions)
            .set({ quantity: newQty, avgPrice: toDbNumeric(newAvg), updatedAt: new Date() })
            .where(eq(paperPositions.id, existing.id));
        } else {
          await tx.insert(paperPositions).values({
            userId,
            symbol: input.symbol,
            quantity: qty,
            avgPrice: toDbNumeric(asset.price),
          });
        }
      } else {
        if (!existing || existing.quantity < qty) {
          throw new Error(`Not enough ${input.symbol} shares to sell.`);
        }

        await tx
          .update(users)
          .set({
            virtualCash: sql`${users.virtualCash} + ${totalStr}::numeric`,
            updatedAt: new Date(),
          })
          .where(eq(users.id, userId));

        const remaining = existing.quantity - qty;
        if (remaining === 0) {
          await tx.delete(paperPositions).where(eq(paperPositions.id, existing.id));
        } else {
          await tx
            .update(paperPositions)
            .set({ quantity: remaining, updatedAt: new Date() })
            .where(eq(paperPositions.id, existing.id));
        }
      }

      const [trade] = await tx
        .insert(paperTrades)
        .values({
          userId,
          symbol: input.symbol,
          side: input.side,
          quantity: qty,
          price: toDbNumeric(asset.price),
          total: totalStr,
        })
        .returning();

      return {
        id: trade.id,
        symbol: trade.symbol,
        side: trade.side as 'BUY' | 'SELL',
        quantity: trade.quantity,
        price: fromDbNumeric(trade.price),
        total: fromDbNumeric(trade.total),
        tradedAt: trade.tradedAt.toISOString(),
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Insufficient') ||
        error.message.includes('Not enough') ||
        error.message.includes('Unknown'))
    ) {
      throw error;
    }
    wrapDbError('executePaperOrder', error);
  }
}

export async function resetPaperPortfolio(userId: number) {
  try {
    await db.transaction(async (tx) => {
      await tx.delete(paperPositions).where(eq(paperPositions.userId, userId));
      await tx.delete(paperTrades).where(eq(paperTrades.userId, userId));
      await tx.update(users).set({ virtualCash: '100000.00', updatedAt: new Date() }).where(eq(users.id, userId));
    });
  } catch (error) {
    wrapDbError('resetPaperPortfolio', error);
  }
}

// ---------- Bank Connections & Sync Logs ----------

export async function listBankConnections(userId: number) {
  try {
    const [conns, logs] = await Promise.all([
      db
        .select({
          id: bankConnections.id,
          provider: bankConnections.provider,
          institutionName: bankConnections.institutionName,
          status: bankConnections.status,
          lastSyncedAt: bankConnections.lastSyncedAt,
          consentExpiresAt: bankConnections.consentExpiresAt,
          lastError: bankConnections.lastError,
        })
        .from(bankConnections)
        .where(eq(bankConnections.userId, userId))
        .orderBy(desc(bankConnections.createdAt)),
      db
        .select({
          id: bankSyncLogs.id,
          status: bankSyncLogs.status,
          importedCount: bankSyncLogs.importedCount,
          duplicateCount: bankSyncLogs.duplicateCount,
          errorMessage: bankSyncLogs.errorMessage,
          startedAt: bankSyncLogs.startedAt,
        })
        .from(bankSyncLogs)
        .where(eq(bankSyncLogs.userId, userId))
        .orderBy(desc(bankSyncLogs.startedAt))
        .limit(10),
    ]);

    return {
      connections: conns.map((c) => ({
        ...c,
        lastSyncedAt: c.lastSyncedAt ? c.lastSyncedAt.toISOString() : null,
        consentExpiresAt: c.consentExpiresAt ? c.consentExpiresAt.toISOString() : null,
      })),
      recentLogs: logs.map((l) => ({
        ...l,
        startedAt: l.startedAt.toISOString(),
      })),
    };
  } catch (error) {
    wrapDbError('listBankConnections', error);
  }
}

export async function getBankConnectionById(userId: number, id: number) {
  try {
    const rows = await db
      .select()
      .from(bankConnections)
      .where(and(eq(bankConnections.id, id), eq(bankConnections.userId, userId)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('getBankConnectionById', error);
  }
}

export async function updateBankConnectionStatus(
  userId: number,
  id: number,
  status: string,
  extra?: Partial<{ lastError: string | null; encryptedToken: string | null }>,
) {
  try {
    const [row] = await db
      .update(bankConnections)
      .set({ status, ...extra, updatedAt: new Date() })
      .where(and(eq(bankConnections.id, id), eq(bankConnections.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('updateBankConnectionStatus', error);
  }
}

// ---------- Subscriptions & Razorpay Billing ----------

export async function getUserSubscription(userId: number) {
  try {
    const rows = await db
      .select()
      .from(userSubscriptions)
      .where(eq(userSubscriptions.userId, userId))
      .limit(1);
    const sub = rows[0];
    const now = new Date();
    if (!sub) {
      return {
        plan: 'free' as const,
        status: 'inactive' as const,
        trialEndsAt: null,
        currentPeriodEnd: null,
        cancelledAt: null,
        entitled: false,
      };
    }

    const trialActive =
      sub.status === 'trialing' && sub.trialEndsAt !== null && sub.trialEndsAt.getTime() > now.getTime();
    const paidActive =
      sub.status === 'active' &&
      sub.currentPeriodEnd !== null &&
      sub.currentPeriodEnd.getTime() > now.getTime();

    return {
      plan: sub.plan as 'free' | 'trial' | 'monthly' | 'annual',
      status: sub.status as 'inactive' | 'trialing' | 'active' | 'past_due' | 'cancelled' | 'expired',
      trialEndsAt: sub.trialEndsAt ? sub.trialEndsAt.toISOString() : null,
      currentPeriodEnd: sub.currentPeriodEnd ? sub.currentPeriodEnd.toISOString() : null,
      cancelledAt: sub.cancelledAt ? sub.cancelledAt.toISOString() : null,
      entitled: trialActive || paidActive,
    };
  } catch (error) {
    wrapDbError('getUserSubscription', error);
  }
}

export async function startFreeTrial(userId: number) {
  try {
    const existing = await db
      .select()
      .from(userSubscriptions)
      .where(eq(userSubscriptions.userId, userId))
      .limit(1);
    if (existing.length > 0 && existing[0].trialStartsAt) {
      throw new Error('TRIAL_ALREADY_USED');
    }

    const now = new Date();
    const trialEnds = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    await db
      .insert(userSubscriptions)
      .values({
        userId,
        plan: 'trial',
        status: 'trialing',
        trialStartsAt: now,
        trialEndsAt: trialEnds,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: userSubscriptions.userId,
        set: {
          plan: 'trial',
          status: 'trialing',
          trialStartsAt: now,
          trialEndsAt: trialEnds,
          cancelledAt: null,
          updatedAt: now,
        },
      });
    return getUserSubscription(userId);
  } catch (error) {
    if (error instanceof Error && error.message === 'TRIAL_ALREADY_USED') throw error;
    wrapDbError('startFreeTrial', error);
  }
}

export async function createPaymentOrderRecord(params: {
  userId: number;
  plan: 'monthly' | 'annual';
  amountPaise: number;
  razorpayOrderId: string;
}) {
  try {
    const [row] = await db
      .insert(paymentOrders)
      .values({
        userId: params.userId,
        plan: params.plan,
        amountPaise: params.amountPaise,
        currency: 'INR',
        razorpayOrderId: params.razorpayOrderId,
        status: 'created',
      })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('createPaymentOrderRecord', error);
  }
}

export async function markPaymentOrderPaidAndActivate(params: {
  userId: number;
  razorpayOrderId: string;
  razorpayPaymentId: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const orderRows = await tx
        .select()
        .from(paymentOrders)
        .where(
          and(
            eq(paymentOrders.razorpayOrderId, params.razorpayOrderId),
            eq(paymentOrders.userId, params.userId),
          ),
        )
        .limit(1);
      if (orderRows.length === 0) {
        throw new Error('ORDER_NOT_FOUND');
      }
      const order = orderRows[0];
      if (order.status === 'paid') {
        return { alreadyProcessed: true, plan: order.plan };
      }

      const now = new Date();
      const days = order.plan === 'annual' ? 365 : 30;
      const periodEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

      await tx
        .update(paymentOrders)
        .set({ status: 'paid', razorpayPaymentId: params.razorpayPaymentId, paidAt: now })
        .where(eq(paymentOrders.id, order.id));

      await tx
        .insert(userSubscriptions)
        .values({
          userId: params.userId,
          plan: order.plan,
          status: 'active',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          razorpayOrderId: params.razorpayOrderId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: userSubscriptions.userId,
          set: {
            plan: order.plan,
            status: 'active',
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
            razorpayOrderId: params.razorpayOrderId,
            cancelledAt: null,
            updatedAt: now,
          },
        });

      return { alreadyProcessed: false, plan: order.plan };
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'ORDER_NOT_FOUND') throw error;
    wrapDbError('markPaymentOrderPaidAndActivate', error);
  }
}

export async function recordWebhookEventOnce(provider: string, eventId: string, eventType: string) {
  try {
    const inserted = await db
      .insert(webhookEvents)
      .values({ provider, eventId, eventType })
      .onConflictDoNothing()
      .returning({ id: webhookEvents.id });
    return inserted.length > 0;
  } catch (error) {
    wrapDbError('recordWebhookEventOnce', error);
  }
}

export async function findPaymentOrderByRazorpayId(razorpayOrderId: string) {
  try {
    const rows = await db
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.razorpayOrderId, razorpayOrderId))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('findPaymentOrderByRazorpayId', error);
  }
}

export async function cancelUserSubscription(userId: number) {
  try {
    const [row] = await db
      .update(userSubscriptions)
      .set({ status: 'cancelled', cancelledAt: new Date(), updatedAt: new Date() })
      .where(eq(userSubscriptions.userId, userId))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('cancelUserSubscription', error);
  }
}

// Explicit sample data loader — only triggered by user action, never automatically.
export async function seedStarterWorkspace(userId: number) {
  try {
    const existing = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(eq(transactions.userId, userId))
      .limit(1);
    if (existing.length > 0) {
      return { seeded: false };
    }

    const now = new Date();
    const fmt = (daysAgo: number) => {
      const d = new Date(now);
      d.setDate(d.getDate() - daysAgo);
      return d.toISOString().slice(0, 10);
    };
    const future = (daysAhead: number) => {
      const d = new Date(now);
      d.setDate(d.getDate() + daysAhead);
      return d.toISOString().slice(0, 10);
    };

    const sampleTxs: {
      type: TransactionType;
      amount: number;
      category: string;
      merchant: string;
      note: string;
      paymentMethod: string;
      date: string;
    }[] = [
      { type: 'income', amount: 14000, category: 'Pocket Money', merchant: 'Family Monthly Transfer', note: 'Allowance & mess fee', paymentMethod: 'Bank', date: fmt(18) },
      { type: 'income', amount: 8500, category: 'Stipend', merchant: 'Frontend Internship', note: 'Part-time stipend', paymentMethod: 'Bank', date: fmt(11) },
      { type: 'expense', amount: 4200, category: 'Hostel & Rent', merchant: 'Greenview Hostel Mess', note: 'Monthly room & mess', paymentMethod: 'UPI', date: fmt(16) },
      { type: 'expense', amount: 640, category: 'Food & Dining', merchant: 'Swiggy', note: 'Late-night biryani', paymentMethod: 'UPI', date: fmt(12) },
      { type: 'expense', amount: 480, category: 'Transport', merchant: 'Delhi Metro Recharge', note: 'Smart card top-up', paymentMethod: 'UPI', date: fmt(10) },
      { type: 'expense', amount: 890, category: 'Academics', merchant: 'Campus Book Depot', note: 'Data structures textbook & prints', paymentMethod: 'UPI', date: fmt(8) },
      { type: 'expense', amount: 520, category: 'Groceries', merchant: 'Blinkit', note: 'Oats, milk, coffee', paymentMethod: 'UPI', date: fmt(6) },
      { type: 'expense', amount: 349, category: 'Utilities', merchant: 'Jio Fiber Share', note: 'Monthly internet', paymentMethod: 'UPI', date: fmt(5) },
      { type: 'expense', amount: 410, category: 'Food & Dining', merchant: 'Third Wave Coffee', note: 'Study session with friends', paymentMethod: 'Card', date: fmt(3) },
      { type: 'expense', amount: 240, category: 'Food & Dining', merchant: 'Campus Chai & Snacks', note: 'Weekly canteen tab', paymentMethod: 'UPI', date: fmt(1) },
    ];

    await bulkCreateTransactions(
      userId,
      sampleTxs.map((t) => ({ ...t, source: 'manual' })),
    );

    await db
      .insert(budgetLimits)
      .values([
        { userId, category: 'Food & Dining', monthlyLimit: '2500.00' },
        { userId, category: 'Hostel & Rent', monthlyLimit: '4500.00' },
        { userId, category: 'Transport', monthlyLimit: '1000.00' },
        { userId, category: 'Groceries', monthlyLimit: '1200.00' },
        { userId, category: 'Academics', monthlyLimit: '1500.00' },
        { userId, category: 'Entertainment', monthlyLimit: '800.00' },
      ])
      .onConflictDoNothing();

    await db.insert(savingsGoals).values([
      { userId, title: 'Emergency Buffer', targetAmount: '10000.00', currentAmount: '6500.00', targetDate: future(60), category: 'Emergency' },
      { userId, title: 'Semester Laptop Upgrade', targetAmount: '55000.00', currentAmount: '19500.00', targetDate: future(240), category: 'Tech' },
      { userId, title: 'Rishikesh Hostel Trip', targetAmount: '6500.00', currentAmount: '4200.00', targetDate: future(45), category: 'Travel' },
    ]);

    await db.insert(splitExpenses).values([
      {
        userId,
        title: 'Room 304 Wi-Fi & Electricity',
        totalAmount: '1800.00',
        paidBy: 'You',
        category: 'Utilities',
        date: fmt(7),
        participantsJson: JSON.stringify([
          { name: 'You', share: 600, settled: true },
          { name: 'Rohan', share: 600, settled: false },
          { name: 'Kabir', share: 600, settled: true },
        ]),
      },
      {
        userId,
        title: 'Weekend Pizza Night',
        totalAmount: '1260.00',
        paidBy: 'Rohan',
        category: 'Food & Dining',
        date: fmt(3),
        participantsJson: JSON.stringify([
          { name: 'You', share: 420, settled: false },
          { name: 'Rohan', share: 420, settled: true },
          { name: 'Ananya', share: 420, settled: true },
        ]),
      },
    ]);

    await db.insert(subscriptions).values([
      { userId, name: 'Spotify Student', amount: '59.00', billingCycle: 'Monthly', nextBillingDate: future(9), category: 'Music', active: true },
      { userId, name: 'Google One 100GB', amount: '130.00', billingCycle: 'Monthly', nextBillingDate: future(14), category: 'Cloud', active: true },
      { userId, name: 'Amazon Prime Youth', amount: '749.00', billingCycle: 'Annual', nextBillingDate: future(120), category: 'Entertainment', active: true },
    ]);

    await db.insert(netWorthItems).values([
      { userId, kind: 'asset', name: 'Savings Account Balance', amount: '24800.00', category: 'Cash & Bank' },
      { userId, kind: 'asset', name: 'NIFTY 50 Index SIP', amount: '18500.00', category: 'Investments' },
      { userId, kind: 'asset', name: 'Fixed Deposit Emergency', amount: '10000.00', category: 'Fixed Income' },
      { userId, kind: 'liability', name: 'Education Loan (In-Progress)', amount: '45000.00', category: 'Student Loan' },
    ]);

    return { seeded: true };
  } catch (error) {
    wrapDbError('seedStarterWorkspace', error);
  }
}
