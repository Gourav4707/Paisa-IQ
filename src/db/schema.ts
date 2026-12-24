import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  avatarUrl: text('avatar_url').notNull().default(''),
  userType: text('user_type').notNull().default('Student'),
  institution: text('institution').notNull().default(''),
  isHosteller: boolean('is_hosteller').notNull().default(true),
  monthlyBudget: doublePrecision('monthly_budget').notNull().default(12000),
  targetSavings: doublePrecision('target_savings').notNull().default(3000),
  preferredLanguage: text('preferred_language').notNull().default('Hinglish'),
  virtualCash: doublePrecision('virtual_cash').notNull().default(100000),
  onboarded: boolean('onboarded').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const transactions = pgTable('transactions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull().default('expense'), // 'expense' | 'income'
  amount: doublePrecision('amount').notNull(),
  category: text('category').notNull(),
  merchant: text('merchant').notNull(),
  note: text('note').notNull().default(''),
  paymentMethod: text('payment_method').notNull().default('UPI'),
  date: text('date').notNull(), // YYYY-MM-DD
  source: text('source').notNull().default('manual'), // 'manual' | 'csv' | 'receipt'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const budgetLimits = pgTable(
  'budget_limits',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    category: text('category').notNull(),
    monthlyLimit: doublePrecision('monthly_limit').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('budget_limits_user_cat_idx').on(table.userId, table.category)],
);

export const savingsGoals = pgTable('savings_goals', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  targetAmount: doublePrecision('target_amount').notNull(),
  currentAmount: doublePrecision('current_amount').notNull().default(0),
  targetDate: text('target_date').notNull().default(''),
  category: text('category').notNull().default('Emergency'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const splitExpenses = pgTable('split_expenses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  totalAmount: doublePrecision('total_amount').notNull(),
  paidBy: text('paid_by').notNull(),
  category: text('category').notNull().default('Hostel & Mess'),
  date: text('date').notNull(),
  participantsJson: text('participants_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subscriptions = pgTable('subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  amount: doublePrecision('amount').notNull(),
  billingCycle: text('billing_cycle').notNull().default('Monthly'),
  nextBillingDate: text('next_billing_date').notNull(),
  category: text('category').notNull().default('Digital'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const netWorthItems = pgTable('net_worth_items', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  kind: text('kind').notNull().default('asset'), // 'asset' | 'liability'
  name: text('name').notNull(),
  amount: doublePrecision('amount').notNull(),
  category: text('category').notNull().default('Savings'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const academyProgress = pgTable(
  'academy_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    lessonId: text('lesson_id').notNull(),
    completed: boolean('completed').notNull().default(true),
    quizScore: integer('quiz_score').notNull().default(0),
    completedAt: timestamp('completed_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('academy_progress_user_lesson_idx').on(table.userId, table.lessonId)],
);

export const paperPositions = pgTable(
  'paper_positions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    quantity: integer('quantity').notNull(),
    avgPrice: doublePrecision('avg_price').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('paper_positions_user_symbol_idx').on(table.userId, table.symbol)],
);

export const paperTrades = pgTable('paper_trades', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  symbol: text('symbol').notNull(),
  side: text('side').notNull(), // 'BUY' | 'SELL'
  quantity: integer('quantity').notNull(),
  price: doublePrecision('price').notNull(),
  total: doublePrecision('total').notNull(),
  tradedAt: timestamp('traded_at').defaultNow().notNull(),
});
