import {
  boolean,
  index,
  integer,
  numeric,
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
  monthlyBudget: numeric('monthly_budget', { precision: 14, scale: 2 }).notNull().default('12000.00'),
  targetSavings: numeric('target_savings', { precision: 14, scale: 2 }).notNull().default('3000.00'),
  preferredLanguage: text('preferred_language').notNull().default('Hinglish'),
  virtualCash: numeric('virtual_cash', { precision: 14, scale: 2 }).notNull().default('100000.00'),
  onboarded: boolean('onboarded').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const accounts = pgTable(
  'accounts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    type: text('type').notNull().default('bank'), // 'bank' | 'upi' | 'cash' | 'card' | 'investment'
    openingBalance: numeric('opening_balance', { precision: 14, scale: 2 }).notNull().default('0.00'),
    currency: text('currency').notNull().default('INR'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('accounts_user_idx').on(table.userId)],
);

export const transactions = pgTable(
  'transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull().default('expense'), // 'expense' | 'income' | 'transfer'
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    category: text('category').notNull(),
    merchant: text('merchant').notNull(),
    note: text('note').notNull().default(''),
    paymentMethod: text('payment_method').notNull().default('UPI'),
    accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    toAccountId: integer('to_account_id').references(() => accounts.id, { onDelete: 'set null' }),
    date: text('date').notNull(), // YYYY-MM-DD
    source: text('source').notNull().default('manual'), // 'manual' | 'csv' | 'receipt' | 'bank_sync'
    dedupHash: text('dedup_hash'),
    clientRequestId: text('client_request_id'),
    isRecurring: boolean('is_recurring').notNull().default(false),
    recurrenceRule: text('recurrence_rule').notNull().default(''), // '' | 'weekly' | 'monthly' | 'yearly'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('transactions_user_date_idx').on(table.userId, table.date),
    index('transactions_user_type_idx').on(table.userId, table.type),
    index('transactions_user_category_idx').on(table.userId, table.category),
    uniqueIndex('transactions_user_client_req_uidx').on(table.userId, table.clientRequestId),
    uniqueIndex('transactions_user_dedup_hash_uidx').on(table.userId, table.dedupHash),
  ],
);

export const budgetLimits = pgTable(
  'budget_limits',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    category: text('category').notNull(),
    monthlyLimit: numeric('monthly_limit', { precision: 14, scale: 2 }).notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('budget_limits_user_cat_idx').on(table.userId, table.category)],
);

export const savingsGoals = pgTable(
  'savings_goals',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    targetAmount: numeric('target_amount', { precision: 14, scale: 2 }).notNull(),
    currentAmount: numeric('current_amount', { precision: 14, scale: 2 }).notNull().default('0.00'),
    targetDate: text('target_date').notNull().default(''),
    category: text('category').notNull().default('Emergency'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('savings_goals_user_idx').on(table.userId)],
);

export const splitExpenses = pgTable(
  'split_expenses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    totalAmount: numeric('total_amount', { precision: 14, scale: 2 }).notNull(),
    paidBy: text('paid_by').notNull(),
    category: text('category').notNull().default('Hostel & Mess'),
    date: text('date').notNull(),
    participantsJson: text('participants_json').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('split_expenses_user_date_idx').on(table.userId, table.date)],
);

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    billingCycle: text('billing_cycle').notNull().default('Monthly'),
    nextBillingDate: text('next_billing_date').notNull(),
    category: text('category').notNull().default('Digital'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('subscriptions_user_billing_idx').on(table.userId, table.nextBillingDate)],
);

export const netWorthItems = pgTable(
  'net_worth_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    kind: text('kind').notNull().default('asset'), // 'asset' | 'liability'
    name: text('name').notNull(),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    category: text('category').notNull().default('Savings'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('net_worth_items_user_idx').on(table.userId)],
);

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
    avgPrice: numeric('avg_price', { precision: 14, scale: 2 }).notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('paper_positions_user_symbol_idx').on(table.userId, table.symbol)],
);

export const paperTrades = pgTable(
  'paper_trades',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    side: text('side').notNull(), // 'BUY' | 'SELL'
    quantity: integer('quantity').notNull(),
    price: numeric('price', { precision: 14, scale: 2 }).notNull(),
    total: numeric('total', { precision: 14, scale: 2 }).notNull(),
    tradedAt: timestamp('traded_at').defaultNow().notNull(),
  },
  (table) => [index('paper_trades_user_time_idx').on(table.userId, table.tradedAt)],
);

export const bankConnections = pgTable(
  'bank_connections',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    provider: text('provider').notNull(),
    institutionName: text('institution_name').notNull(),
    consentId: text('consent_id').notNull(),
    status: text('status').notNull().default('pending'), // 'pending' | 'active' | 'expired' | 'revoked' | 'error'
    encryptedToken: text('encrypted_token'),
    consentExpiresAt: timestamp('consent_expires_at'),
    lastSyncedAt: timestamp('last_synced_at'),
    lastError: text('last_error'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('bank_connections_user_idx').on(table.userId)],
);

export const bankSyncLogs = pgTable(
  'bank_sync_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    connectionId: integer('connection_id').references(() => bankConnections.id, {
      onDelete: 'cascade',
    }),
    status: text('status').notNull(), // 'success' | 'partial' | 'error'
    importedCount: integer('imported_count').notNull().default(0),
    duplicateCount: integer('duplicate_count').notNull().default(0),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    finishedAt: timestamp('finished_at'),
  },
  (table) => [index('bank_sync_logs_user_idx').on(table.userId)],
);

export const userSubscriptions = pgTable('user_subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  plan: text('plan').notNull().default('free'), // 'free' | 'trial' | 'monthly' | 'annual'
  status: text('status').notNull().default('inactive'), // 'inactive' | 'trialing' | 'active' | 'past_due' | 'cancelled' | 'expired'
  trialStartsAt: timestamp('trial_starts_at'),
  trialEndsAt: timestamp('trial_ends_at'),
  currentPeriodStart: timestamp('current_period_start'),
  currentPeriodEnd: timestamp('current_period_end'),
  razorpayCustomerId: text('razorpay_customer_id'),
  razorpaySubscriptionId: text('razorpay_subscription_id'),
  razorpayOrderId: text('razorpay_order_id'),
  cancelledAt: timestamp('cancelled_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const paymentOrders = pgTable(
  'payment_orders',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    plan: text('plan').notNull(), // 'monthly' | 'annual'
    amountPaise: integer('amount_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    razorpayOrderId: text('razorpay_order_id').notNull().unique(),
    razorpayPaymentId: text('razorpay_payment_id'),
    status: text('status').notNull().default('created'), // 'created' | 'paid' | 'failed'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    paidAt: timestamp('paid_at'),
  },
  (table) => [index('payment_orders_user_idx').on(table.userId)],
);

export const webhookEvents = pgTable('webhook_events', {
  id: serial('id').primaryKey(),
  provider: text('provider').notNull(),
  eventId: text('event_id').notNull().unique(),
  eventType: text('event_type').notNull(),
  processedAt: timestamp('processed_at').defaultNow().notNull(),
});
