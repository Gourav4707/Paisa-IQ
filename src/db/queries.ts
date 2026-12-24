import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  academyProgress,
  budgetLimits,
  netWorthItems,
  paperPositions,
  paperTrades,
  savingsGoals,
  splitExpenses,
  subscriptions,
  transactions,
  users,
} from './schema.ts';
import { ASSET_MAP } from '../data/paperMarket.ts';

function wrapDbError(label: string, error: unknown): never {
  console.error(`Database error (${label}):`, error);
  throw new Error('Unable to complete database request. Please try again.', { cause: error });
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
        set: { email: params.email },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

export async function getDashboardSnapshot(userRow: typeof users.$inferSelect) {
  try {
    const uid = userRow.id;
    const [txRows, budgetRows, goalRows, splitRows, subRows, nwRows, acRows, posRows, tradeRows] =
      await Promise.all([
        db
          .select()
          .from(transactions)
          .where(eq(transactions.userId, uid))
          .orderBy(desc(transactions.date), desc(transactions.id))
          .limit(300),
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
      user: {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        displayName: userRow.displayName,
        avatarUrl: userRow.avatarUrl,
        userType: userRow.userType as 'Student' | 'Professional',
        institution: userRow.institution,
        isHosteller: userRow.isHosteller,
        monthlyBudget: userRow.monthlyBudget,
        targetSavings: userRow.targetSavings,
        preferredLanguage: userRow.preferredLanguage as 'Hinglish' | 'Hindi' | 'English',
        virtualCash: userRow.virtualCash,
        onboarded: userRow.onboarded,
      },
      transactions: txRows.map((t) => ({
        id: t.id,
        type: t.type as 'expense' | 'income',
        amount: t.amount,
        category: t.category,
        merchant: t.merchant,
        note: t.note,
        paymentMethod: t.paymentMethod as 'UPI' | 'Cash' | 'Card' | 'Bank',
        date: t.date,
        source: t.source as 'manual' | 'csv' | 'receipt',
      })),
      budgets: budgetRows.map((b) => ({
        id: b.id,
        category: b.category,
        monthlyLimit: b.monthlyLimit,
      })),
      goals: goalRows.map((g) => ({
        id: g.id,
        title: g.title,
        targetAmount: g.targetAmount,
        currentAmount: g.currentAmount,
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
          totalAmount: s.totalAmount,
          paidBy: s.paidBy,
          category: s.category,
          date: s.date,
          participants,
        };
      }),
      subscriptions: subRows.map((s) => ({
        id: s.id,
        name: s.name,
        amount: s.amount,
        billingCycle: s.billingCycle as 'Monthly' | 'Annual',
        nextBillingDate: s.nextBillingDate,
        category: s.category,
        active: s.active,
      })),
      netWorthItems: nwRows.map((n) => ({
        id: n.id,
        kind: n.kind as 'asset' | 'liability',
        name: n.name,
        amount: n.amount,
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
        avgPrice: p.avgPrice,
      })),
      paperTrades: tradeRows.map((t) => ({
        id: t.id,
        symbol: t.symbol,
        side: t.side as 'BUY' | 'SELL',
        quantity: t.quantity,
        price: t.price,
        total: t.total,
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
    const [updated] = await db
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return updated;
  } catch (error) {
    wrapDbError('updateUserProfile', error);
  }
}

export async function createTransaction(
  userId: number,
  input: {
    type: 'expense' | 'income';
    amount: number;
    category: string;
    merchant: string;
    note?: string;
    paymentMethod: string;
    date: string;
    source?: string;
  },
) {
  try {
    const [row] = await db
      .insert(transactions)
      .values({
        userId,
        type: input.type,
        amount: input.amount,
        category: input.category,
        merchant: input.merchant,
        note: input.note || '',
        paymentMethod: input.paymentMethod,
        date: input.date,
        source: input.source || 'manual',
      })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('createTransaction', error);
  }
}

export async function bulkCreateTransactions(
  userId: number,
  rows: {
    type: 'expense' | 'income';
    amount: number;
    category: string;
    merchant: string;
    note: string;
    paymentMethod: string;
    date: string;
    source: string;
  }[],
) {
  try {
    if (rows.length === 0) return [];
    const inserted = await db
      .insert(transactions)
      .values(rows.map((r) => ({ ...r, userId })))
      .returning();
    return inserted;
  } catch (error) {
    wrapDbError('bulkCreateTransactions', error);
  }
}

export async function deleteTransaction(userId: number, id: number) {
  try {
    const [deleted] = await db
      .delete(transactions)
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
      .returning();
    return deleted;
  } catch (error) {
    wrapDbError('deleteTransaction', error);
  }
}

export async function upsertBudget(userId: number, category: string, monthlyLimit: number) {
  try {
    const [row] = await db
      .insert(budgetLimits)
      .values({ userId, category, monthlyLimit })
      .onConflictDoUpdate({
        target: [budgetLimits.userId, budgetLimits.category],
        set: { monthlyLimit, updatedAt: new Date() },
      })
      .returning();
    return row;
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
        targetAmount: input.targetAmount,
        currentAmount: input.currentAmount || 0,
        targetDate: input.targetDate || '',
        category: input.category,
      })
      .returning();
    return row;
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
    const [row] = await db
      .update(savingsGoals)
      .set(input)
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
      .returning();
    return row;
  } catch (error) {
    wrapDbError('updateGoal', error);
  }
}

export async function deleteGoal(userId: number, id: number) {
  try {
    await db.delete(savingsGoals).where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)));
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
        totalAmount: input.totalAmount,
        paidBy: input.paidBy,
        category: input.category,
        date: input.date,
        participantsJson: JSON.stringify(input.participants),
      })
      .returning();
    return row;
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
      .set({ participantsJson: JSON.stringify(participants) })
      .where(and(eq(splitExpenses.id, id), eq(splitExpenses.userId, userId)))
      .returning();
    return row;
  } catch (error) {
    wrapDbError('updateSplitParticipants', error);
  }
}

export async function deleteSplit(userId: number, id: number) {
  try {
    await db.delete(splitExpenses).where(and(eq(splitExpenses.id, id), eq(splitExpenses.userId, userId)));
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
        amount: input.amount,
        billingCycle: input.billingCycle,
        nextBillingDate: input.nextBillingDate,
        category: input.category,
        active: true,
      })
      .returning();
    return row;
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
    return row;
  } catch (error) {
    wrapDbError('toggleSubscription', error);
  }
}

export async function deleteSubscription(userId: number, id: number) {
  try {
    await db.delete(subscriptions).where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)));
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
      .values({ userId, ...input })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('createNetWorthItem', error);
  }
}

export async function deleteNetWorthItem(userId: number, id: number) {
  try {
    await db.delete(netWorthItems).where(and(eq(netWorthItems.id, id), eq(netWorthItems.userId, userId)));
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
      const [user] = await tx.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) throw new Error('Account not found.');

      const total = Math.round(asset.price * qty * 100) / 100;
      const existingRows = await tx
        .select()
        .from(paperPositions)
        .where(and(eq(paperPositions.userId, userId), eq(paperPositions.symbol, input.symbol)))
        .limit(1);
      const existing = existingRows[0];

      if (input.side === 'BUY') {
        if (user.virtualCash < total) {
          throw new Error('Insufficient virtual cash balance for this order.');
        }
        const nextCash = Math.round((user.virtualCash - total) * 100) / 100;
        await tx.update(users).set({ virtualCash: nextCash }).where(eq(users.id, userId));

        if (existing) {
          const newQty = existing.quantity + qty;
          const newAvg = (existing.quantity * existing.avgPrice + total) / newQty;
          await tx
            .update(paperPositions)
            .set({ quantity: newQty, avgPrice: Math.round(newAvg * 100) / 100, updatedAt: new Date() })
            .where(eq(paperPositions.id, existing.id));
        } else {
          await tx.insert(paperPositions).values({
            userId,
            symbol: input.symbol,
            quantity: qty,
            avgPrice: asset.price,
          });
        }
      } else {
        if (!existing || existing.quantity < qty) {
          throw new Error(`Not enough ${input.symbol} shares to sell.`);
        }
        const nextCash = Math.round((user.virtualCash + total) * 100) / 100;
        await tx.update(users).set({ virtualCash: nextCash }).where(eq(users.id, userId));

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
          price: asset.price,
          total,
        })
        .returning();

      return trade;
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Insufficient') || error.message.includes('Not enough') || error.message.includes('Unknown'))) {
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
      await tx.update(users).set({ virtualCash: 100000 }).where(eq(users.id, userId));
    });
  } catch (error) {
    wrapDbError('resetPaperPortfolio', error);
  }
}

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

    await db.insert(transactions).values([
      { userId, type: 'income', amount: 14000, category: 'Pocket Money', merchant: 'Family Monthly Transfer', note: 'Allowance & mess fee', paymentMethod: 'Bank', date: fmt(18), source: 'manual' },
      { userId, type: 'income', amount: 8500, category: 'Stipend', merchant: 'Frontend Internship', note: 'Part-time stipend', paymentMethod: 'Bank', date: fmt(11), source: 'manual' },
      { userId, type: 'expense', amount: 4200, category: 'Hostel & Rent', merchant: 'Greenview Hostel Mess', note: 'Monthly room & mess', paymentMethod: 'UPI', date: fmt(16), source: 'manual' },
      { userId, type: 'expense', amount: 640, category: 'Food & Dining', merchant: 'Swiggy', note: 'Late-night biryani', paymentMethod: 'UPI', date: fmt(12), source: 'manual' },
      { userId, type: 'expense', amount: 480, category: 'Transport', merchant: 'Delhi Metro Recharge', note: 'Smart card top-up', paymentMethod: 'UPI', date: fmt(10), source: 'manual' },
      { userId, type: 'expense', amount: 890, category: 'Academics', merchant: 'Campus Book Depot', note: 'Data structures textbook & prints', paymentMethod: 'UPI', date: fmt(8), source: 'manual' },
      { userId, type: 'expense', amount: 520, category: 'Groceries', merchant: 'Blinkit', note: 'Oats, milk, coffee', paymentMethod: 'UPI', date: fmt(6), source: 'manual' },
      { userId, type: 'expense', amount: 349, category: 'Utilities', merchant: 'Jio Fiber Share', note: 'Monthly internet', paymentMethod: 'UPI', date: fmt(5), source: 'manual' },
      { userId, type: 'expense', amount: 410, category: 'Food & Dining', merchant: 'Third Wave Coffee', note: 'Study session with friends', paymentMethod: 'Card', date: fmt(3), source: 'manual' },
      { userId, type: 'expense', amount: 240, category: 'Food & Dining', merchant: 'Campus Chai & Snacks', note: 'Weekly canteen tab', paymentMethod: 'UPI', date: fmt(1), source: 'manual' },
    ]);

    await db
      .insert(budgetLimits)
      .values([
        { userId, category: 'Food & Dining', monthlyLimit: 2500 },
        { userId, category: 'Hostel & Rent', monthlyLimit: 4500 },
        { userId, category: 'Transport', monthlyLimit: 1000 },
        { userId, category: 'Groceries', monthlyLimit: 1200 },
        { userId, category: 'Academics', monthlyLimit: 1500 },
        { userId, category: 'Entertainment', monthlyLimit: 800 },
      ])
      .onConflictDoNothing();

    await db.insert(savingsGoals).values([
      { userId, title: 'Emergency Buffer', targetAmount: 10000, currentAmount: 6500, targetDate: future(60), category: 'Emergency' },
      { userId, title: 'Semester Laptop Upgrade', targetAmount: 55000, currentAmount: 19500, targetDate: future(240), category: 'Tech' },
      { userId, title: 'Rishikesh Hostel Trip', targetAmount: 6500, currentAmount: 4200, targetDate: future(45), category: 'Travel' },
    ]);

    await db.insert(splitExpenses).values([
      {
        userId,
        title: 'Room 304 Wi-Fi & Electricity',
        totalAmount: 1800,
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
        totalAmount: 1260,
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
      { userId, name: 'Spotify Student', amount: 59, billingCycle: 'Monthly', nextBillingDate: future(9), category: 'Music', active: true },
      { userId, name: 'Google One 100GB', amount: 130, billingCycle: 'Monthly', nextBillingDate: future(14), category: 'Cloud', active: true },
      { userId, name: 'Amazon Prime Youth', amount: 749, billingCycle: 'Annual', nextBillingDate: future(120), category: 'Entertainment', active: true },
    ]);

    await db.insert(netWorthItems).values([
      { userId, kind: 'asset', name: 'Savings Account Balance', amount: 24800, category: 'Cash & Bank' },
      { userId, kind: 'asset', name: 'NIFTY 50 Index SIP', amount: 18500, category: 'Investments' },
      { userId, kind: 'asset', name: 'Fixed Deposit Emergency', amount: 10000, category: 'Fixed Income' },
      { userId, kind: 'liability', name: 'Education Loan (In-Progress)', amount: 45000, category: 'Student Loan' },
    ]);

    return { seeded: true };
  } catch (error) {
    wrapDbError('seedStarterWorkspace', error);
  }
}
