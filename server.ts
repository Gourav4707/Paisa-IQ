import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { getGeminiClient } from './src/lib/gemini.ts';
import {
  bulkCreateTransactions,
  completeAcademyLesson,
  createGoal,
  createNetWorthItem,
  createSplit,
  createSubscription,
  createTransaction,
  deleteGoal,
  deleteNetWorthItem,
  deleteSplit,
  deleteSubscription,
  deleteTransaction,
  executePaperOrder,
  getDashboardSnapshot,
  getOrCreateUser,
  resetPaperPortfolio,
  seedStarterWorkspace,
  toggleSubscription,
  updateGoal,
  updateSplitParticipants,
  updateUserProfile,
  upsertBudget,
} from './src/db/queries.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '10mb' }));

// Public health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Helper to resolve DB user for current authenticated Firebase token
async function resolveUser(req: AuthRequest) {
  const token = req.user!;
  return getOrCreateUser({
    uid: token.uid,
    email: token.email ?? '',
    displayName: typeof token.name === 'string' ? token.name : undefined,
    avatarUrl: typeof token.picture === 'string' ? token.picture : undefined,
  });
}

// Aggregated workspace snapshot
app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userRow = await resolveUser(req);
    const snapshot = await getDashboardSnapshot(userRow);
    res.json(snapshot);
  } catch (error) {
    console.error('GET /api/dashboard error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load dashboard.' });
  }
});

// Seed realistic sample student data on explicit user request
app.post('/api/seed-demo', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userRow = await resolveUser(req);
    const result = await seedStarterWorkspace(userRow.id);
    const snapshot = await getDashboardSnapshot(userRow);
    res.json({ ...result, snapshot });
  } catch (error) {
    console.error('POST /api/seed-demo error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load sample data.' });
  }
});

// Update user profile & settings
const profileSchema = z.object({
  displayName: z.string().min(1).max(100).optional(),
  userType: z.enum(['Student', 'Professional']).optional(),
  institution: z.string().max(120).optional(),
  isHosteller: z.boolean().optional(),
  monthlyBudget: z.number().min(0).max(10000000).optional(),
  targetSavings: z.number().min(0).max(10000000).optional(),
  preferredLanguage: z.enum(['Hinglish', 'Hindi', 'English']).optional(),
  onboarded: z.boolean().optional(),
});

app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile fields.' });
      return;
    }
    const userRow = await resolveUser(req);
    const updated = await updateUserProfile(userRow.id, parsed.data);
    res.json({ user: updated });
  } catch (error) {
    console.error('PATCH /api/me error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save profile.' });
  }
});

// Transactions CRUD
const transactionSchema = z.object({
  type: z.enum(['expense', 'income']),
  amount: z.number().positive().max(100000000),
  category: z.string().min(1).max(60),
  merchant: z.string().min(1).max(120),
  note: z.string().max(240).optional(),
  paymentMethod: z.enum(['UPI', 'Cash', 'Card', 'Bank']).default('UPI'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  source: z.enum(['manual', 'csv', 'receipt']).optional(),
});

app.post('/api/transactions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = transactionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please check transaction details.' });
      return;
    }
    const userRow = await resolveUser(req);
    const row = await createTransaction(userRow.id, parsed.data);
    res.status(201).json({ transaction: row });
  } catch (error) {
    console.error('POST /api/transactions error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to add transaction.' });
  }
});

app.post('/api/transactions/bulk', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ rows: z.array(transactionSchema).min(1).max(200) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid CSV import rows.' });
      return;
    }
    const userRow = await resolveUser(req);
    const inserted = await bulkCreateTransactions(
      userRow.id,
      parsed.data.rows.map((r) => ({
        ...r,
        note: r.note || 'Imported via CSV',
        source: 'csv',
      })),
    );
    res.status(201).json({ count: inserted.length, transactions: inserted });
  } catch (error) {
    console.error('POST /api/transactions/bulk error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to import transactions.' });
  }
});

app.delete('/api/transactions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid transaction ID.' });
      return;
    }
    const userRow = await resolveUser(req);
    await deleteTransaction(userRow.id, id);
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/transactions/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete transaction.' });
  }
});

// Budget Limits
app.put('/api/budgets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({ category: z.string().min(1).max(60), monthlyLimit: z.number().min(0).max(10000000) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid budget input.' });
      return;
    }
    const userRow = await resolveUser(req);
    const row = await upsertBudget(userRow.id, parsed.data.category, parsed.data.monthlyLimit);
    res.json({ budget: row });
  } catch (error) {
    console.error('PUT /api/budgets error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update budget.' });
  }
});

// Savings Goals
app.post('/api/goals', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        title: z.string().min(1).max(100),
        targetAmount: z.number().positive().max(100000000),
        currentAmount: z.number().min(0).max(100000000).optional(),
        targetDate: z.string().max(20).optional(),
        category: z.string().min(1).max(40).default('Savings'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid savings goal details.' });
      return;
    }
    const userRow = await resolveUser(req);
    const row = await createGoal(userRow.id, parsed.data);
    res.status(201).json({ goal: row });
  } catch (error) {
    console.error('POST /api/goals error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to create goal.' });
  }
});

app.patch('/api/goals/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid goal ID.' });
      return;
    }
    const parsed = z
      .object({
        title: z.string().min(1).max(100).optional(),
        targetAmount: z.number().positive().max(100000000).optional(),
        currentAmount: z.number().min(0).max(100000000).optional(),
        targetDate: z.string().max(20).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid goal update.' });
      return;
    }
    const userRow = await resolveUser(req);
    const row = await updateGoal(userRow.id, id, parsed.data);
    res.json({ goal: row });
  } catch (error) {
    console.error('PATCH /api/goals/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update goal.' });
  }
});

app.delete('/api/goals/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid goal ID.' });
      return;
    }
    const userRow = await resolveUser(req);
    await deleteGoal(userRow.id, id);
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/goals/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete goal.' });
  }
});

// Split Expenses
app.post('/api/splits', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        title: z.string().min(1).max(120),
        totalAmount: z.number().positive().max(10000000),
        paidBy: z.string().min(1).max(60),
        category: z.string().min(1).max(50).default('Hostel & Mess'),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        participants: z
          .array(
            z.object({
              name: z.string().min(1).max(60),
              share: z.number().min(0),
              settled: z.boolean(),
            }),
          )
          .min(1)
          .max(20),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid split expense details.' });
      return;
    }
    const userRow = await resolveUser(req);
    const row = await createSplit(userRow.id, parsed.data);
    res.status(201).json({ split: row });
  } catch (error) {
    console.error('POST /api/splits error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to create split expense.' });
  }
});

app.patch('/api/splits/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid split ID.' });
      return;
    }
    const parsed = z
      .object({
        participants: z
          .array(
            z.object({
              name: z.string().min(1).max(60),
              share: z.number().min(0),
              settled: z.boolean(),
            }),
          )
          .min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid participants update.' });
      return;
    }
    const userRow = await resolveUser(req);
    const row = await updateSplitParticipants(userRow.id, id, parsed.data.participants);
    res.json({ split: row });
  } catch (error) {
    console.error('PATCH /api/splits/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update split.' });
  }
});

app.delete('/api/splits/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid split ID.' });
      return;
    }
    const userRow = await resolveUser(req);
    await deleteSplit(userRow.id, id);
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/splits/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete split.' });
  }
});

// Subscriptions
app.post('/api/subscriptions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        name: z.string().min(1).max(80),
        amount: z.number().positive().max(1000000),
        billingCycle: z.enum(['Monthly', 'Annual']).default('Monthly'),
        nextBillingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        category: z.string().min(1).max(40).default('Digital'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid subscription details.' });
      return;
    }
    const userRow = await resolveUser(req);
    const row = await createSubscription(userRow.id, parsed.data);
    res.status(201).json({ subscription: row });
  } catch (error) {
    console.error('POST /api/subscriptions error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to add subscription.' });
  }
});

app.patch('/api/subscriptions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid subscription ID.' });
      return;
    }
    const parsed = z.object({ active: z.boolean() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid active status.' });
      return;
    }
    const userRow = await resolveUser(req);
    const row = await toggleSubscription(userRow.id, id, parsed.data.active);
    res.json({ subscription: row });
  } catch (error) {
    console.error('PATCH /api/subscriptions/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update subscription.' });
  }
});

app.delete('/api/subscriptions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid subscription ID.' });
      return;
    }
    const userRow = await resolveUser(req);
    await deleteSubscription(userRow.id, id);
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/subscriptions/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete subscription.' });
  }
});

// Net Worth items
app.post('/api/networth', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        kind: z.enum(['asset', 'liability']),
        name: z.string().min(1).max(100),
        amount: z.number().min(0).max(1000000000),
        category: z.string().min(1).max(50).default('Savings'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid net worth entry.' });
      return;
    }
    const userRow = await resolveUser(req);
    const row = await createNetWorthItem(userRow.id, parsed.data);
    res.status(201).json({ item: row });
  } catch (error) {
    console.error('POST /api/networth error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to add net worth item.' });
  }
});

app.delete('/api/networth/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid item ID.' });
      return;
    }
    const userRow = await resolveUser(req);
    await deleteNetWorthItem(userRow.id, id);
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/networth/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete item.' });
  }
});

// Academy progress
app.post('/api/academy/:lessonId/complete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const lessonId = String(req.params.lessonId || '').slice(0, 40);
    const parsed = z.object({ quizScore: z.number().int().min(0).max(100) }).safeParse(req.body);
    if (!lessonId || !parsed.success) {
      res.status(400).json({ error: 'Invalid lesson completion data.' });
      return;
    }
    const userRow = await resolveUser(req);
    const row = await completeAcademyLesson(userRow.id, lessonId, parsed.data.quizScore);
    res.json({ progress: row });
  } catch (error) {
    console.error('POST /api/academy/complete error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save progress.' });
  }
});

// Paper Trading Simulator
app.post('/api/paper-trade/order', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        symbol: z.string().min(1).max(20),
        side: z.enum(['BUY', 'SELL']),
        quantity: z.number().int().positive().max(10000),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid trade order.' });
      return;
    }
    const userRow = await resolveUser(req);
    const trade = await executePaperOrder(userRow.id, parsed.data);
    const refreshed = await resolveUser(req);
    const snapshot = await getDashboardSnapshot(refreshed);
    res.status(201).json({ trade, snapshot });
  } catch (error) {
    console.error('POST /api/paper-trade/order error:', error);
    const msg = error instanceof Error ? error.message : 'Order failed.';
    const status = msg.includes('Insufficient') || msg.includes('Not enough') || msg.includes('Unknown') ? 400 : 500;
    res.status(status).json({ error: msg });
  }
});

app.post('/api/paper-trade/reset', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userRow = await resolveUser(req);
    await resetPaperPortfolio(userRow.id);
    const refreshed = await resolveUser(req);
    const snapshot = await getDashboardSnapshot(refreshed);
    res.json({ snapshot });
  } catch (error) {
    console.error('POST /api/paper-trade/reset error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to reset portfolio.' });
  }
});

// AI Money Coach (Gemini Interactions API — server-side only)
app.post('/api/ai/coach', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        question: z.string().min(2).max(1200),
        language: z.enum(['Hinglish', 'Hindi', 'English']).default('Hinglish'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid question.' });
      return;
    }

    const userRow = await resolveUser(req);
    const snapshot = await getDashboardSnapshot(userRow);

    const monthPrefix = new Date().toISOString().slice(0, 7);
    const monthTx = snapshot.transactions.filter((t) => t.date.startsWith(monthPrefix));
    const totalIncome = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const totalExpense = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

    const categoryTotals: Record<string, number> = {};
    for (const t of monthTx) {
      if (t.type === 'expense') {
        categoryTotals[t.category] = (categoryTotals[t.category] || 0) + t.amount;
      }
    }

    const financialContext = JSON.stringify({
      userType: snapshot.user.userType,
      isHosteller: snapshot.user.isHosteller,
      monthlyBudget: snapshot.user.monthlyBudget,
      targetSavings: snapshot.user.targetSavings,
      thisMonthIncomeINR: Math.round(totalIncome),
      thisMonthExpenseINR: Math.round(totalExpense),
      thisMonthNetINR: Math.round(totalIncome - totalExpense),
      spendingByCategoryINR: categoryTotals,
      budgetLimits: snapshot.budgets.map((b) => ({ category: b.category, limitINR: b.monthlyLimit })),
      savingsGoals: snapshot.goals.map((g) => ({
        title: g.title,
        currentINR: g.currentAmount,
        targetINR: g.targetAmount,
      })),
      activeSubscriptions: snapshot.subscriptions
        .filter((s) => s.active)
        .map((s) => ({ name: s.name, amountINR: s.amount, cycle: s.billingCycle })),
      recentTransactions: snapshot.transactions.slice(0, 12).map((t) => ({
        date: t.date,
        type: t.type,
        amountINR: t.amount,
        category: t.category,
        merchant: t.merchant,
      })),
    });

    const languageRule =
      parsed.data.language === 'Hindi'
        ? 'Reply naturally in simple Hindi (Devanagari script) mixed with standard financial numbers in ₹.'
        : parsed.data.language === 'Hinglish'
          ? 'Reply naturally in friendly, sharp Hinglish (Roman Hindi + English) like a practical Indian senior mentor.'
          : 'Reply in crisp, practical English tailored to Indian students and young professionals using ₹.';

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You are PaisaIQ Coach — an intelligent, calm, practical personal finance mentor for Indian college students, hostel residents, and young professionals.
${languageRule}
Use the user's real financial snapshot provided below to cite exact ₹ amounts, percentages, and specific merchants/categories when helpful. Keep responses structured, actionable, and concise (under 220 words unless asked for deeper math).
Never guarantee stock returns, never act as a SEBI-registered adviser or CA, and add a brief reminder when discussing taxes, loans, or investing.`,
      input: `User Financial Snapshot (JSON):\n${financialContext}\n\nUser Question:\n${parsed.data.question}`,
      store: false,
    });

    res.json({ reply: interaction.output_text ?? 'I could not generate advice right now. Please try again.' });
  } catch (error) {
    console.error('POST /api/ai/coach error:', error);
    res.status(500).json({ error: 'Unable to reach AI Coach right now. Please try again shortly.' });
  }
});

// AI Receipt Scanner (Multimodal Gemini Interactions API)
app.post('/api/ai/scan-receipt', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        imageBase64: z.string().min(50).max(8_000_000),
        mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please upload a valid PNG, JPG, or WebP receipt image.' });
      return;
    }

    const ai = getGeminiClient();
    const today = new Date().toISOString().slice(0, 10);
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image',
          mime_type: parsed.data.mimeType,
          data: parsed.data.imageBase64,
        },
        {
          type: 'text',
          text: `Extract receipt details accurately for an Indian expense tracker. Default date to ${today} if unclear. Choose category strictly from: Food & Dining, Hostel & Rent, Transport, Academics, Groceries, Entertainment, Shopping, Health, Subscriptions, Utilities, Miscellaneous.`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            merchant: { type: 'string' },
            amount: { type: 'number' },
            category: { type: 'string' },
            date: { type: 'string' },
            note: { type: 'string' },
          },
          required: ['merchant', 'amount', 'category', 'date', 'note'],
        },
      },
      store: false,
    });

    const raw = interaction.output_text?.trim() || '{}';
    const extracted = JSON.parse(raw);
    res.json({ extracted });
  } catch (error) {
    console.error('POST /api/ai/scan-receipt error:', error);
    res.status(500).json({ error: 'Unable to scan this receipt image. Please enter the details manually.' });
  }
});

// Mount Vite in development or static dist in production
async function startServer() {
  const port = Number(process.env.PORT || 3000);
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`PaisaIQ Web server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
