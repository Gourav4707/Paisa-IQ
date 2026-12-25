export type TransactionType = 'expense' | 'income' | 'transfer';
export type PaymentMethod = 'UPI' | 'Cash' | 'Card' | 'Bank';
export type TransactionSource = 'manual' | 'csv' | 'receipt' | 'bank_sync';
export type RecurrenceRule = '' | 'weekly' | 'monthly' | 'yearly';
export type AccountType = 'bank' | 'upi' | 'cash' | 'card' | 'investment';
export type PreferredLanguage = 'Hinglish' | 'Hindi' | 'English';
export type UserType = 'Student' | 'Professional';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  userType: UserType;
  institution: string;
  isHosteller: boolean;
  monthlyBudget: number;
  targetSavings: number;
  preferredLanguage: PreferredLanguage;
  virtualCash: number;
  onboarded: boolean;
}

export interface AccountRecord {
  id: number;
  name: string;
  type: AccountType;
  openingBalance: number;
  currentBalance: number;
  currency: string;
  isDefault: boolean;
}

export interface TransactionRecord {
  id: number;
  type: TransactionType;
  amount: number;
  category: string;
  merchant: string;
  note: string;
  paymentMethod: PaymentMethod;
  accountId: number | null;
  toAccountId: number | null;
  date: string;
  source: TransactionSource;
  isRecurring: boolean;
  recurrenceRule: RecurrenceRule;
  clientRequestId?: string | null;
  createdAt?: string;
}

export interface PaginatedTransactionsResponse {
  items: TransactionRecord[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface AnalyticsResponse {
  period: string;
  label: string;
  from: string | null;
  to: string | null;
  totals: {
    income: number;
    expense: number;
    netSavings: number;
    savingsRate: number;
    transferVolume: number;
    transactionCount: number;
  };
  categorySpending: { category: string; amount: number; count: number; pct: number }[];
  monthlySeries: { month: string; label: string; income: number; expense: number; net: number }[];
  dailySeries: {
    date: string;
    label: string;
    income: number;
    expense: number;
    net: number;
    cumulativeNet: number;
  }[];
  budgetUtilization: {
    category: string;
    limit: number;
    spent: number;
    remaining: number;
    pct: number;
  }[];
  recurring: {
    monthlyEquivalent: number;
    activeSubscriptions: number;
    recurringTransactions: number;
  };
  accounts: AccountRecord[];
  totalAccountBalance: number;
  netWorth: {
    assets: number;
    liabilities: number;
    net: number;
  };
  unusualSpends: { id: number; merchant: string; category: string; amount: number; date: string; reason: string }[];
}

export interface BankStatusResponse {
  configured: boolean;
  provider: string | null;
  status: string;
  message: string;
  supportedFallback: string;
  connections: {
    id: number;
    provider: string;
    institutionName: string;
    status: string;
    lastSyncedAt: string | null;
    consentExpiresAt: string | null;
    lastError: string | null;
  }[];
  recentLogs: {
    id: number;
    status: string;
    importedCount: number;
    duplicateCount: number;
    errorMessage: string | null;
    startedAt: string;
  }[];
}

export interface BillingStatusResponse {
  configured: boolean;
  webhookConfigured: boolean;
  keyId: string | null;
  message: string;
  plans: {
    trial: { id: 'trial'; name: string; amountInr: number; durationDays: number };
    monthly: { id: 'monthly'; name: string; amountInr: number; amountPaise: number; durationDays: number };
    annual: { id: 'annual'; name: string; amountInr: number; amountPaise: number; durationDays: number };
  };
  subscription: {
    plan: 'free' | 'trial' | 'monthly' | 'annual';
    status: 'inactive' | 'trialing' | 'active' | 'past_due' | 'cancelled' | 'expired';
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    cancelledAt: string | null;
    entitled: boolean;
  };
}

export interface BudgetLimitRecord {
  id: number;
  category: string;
  monthlyLimit: number;
}

export interface SavingsGoalRecord {
  id: number;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  category: string;
}

export interface SplitParticipant {
  name: string;
  share: number;
  settled: boolean;
}

export interface SplitExpenseRecord {
  id: number;
  title: string;
  totalAmount: number;
  paidBy: string;
  category: string;
  date: string;
  participants: SplitParticipant[];
}

export interface SubscriptionRecord {
  id: number;
  name: string;
  amount: number;
  billingCycle: 'Monthly' | 'Annual';
  nextBillingDate: string;
  category: string;
  active: boolean;
}

export interface NetWorthItemRecord {
  id: number;
  kind: 'asset' | 'liability';
  name: string;
  amount: number;
  category: string;
}

export interface AcademyProgressRecord {
  id: number;
  lessonId: string;
  completed: boolean;
  quizScore: number;
}

export interface PaperPositionRecord {
  id: number;
  symbol: string;
  quantity: number;
  avgPrice: number;
}

export interface PaperTradeRecord {
  id: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  total: number;
  tradedAt: string;
}

export interface DashboardSnapshot {
  user: UserProfile;
  accounts: AccountRecord[];
  transactions: TransactionRecord[];
  budgets: BudgetLimitRecord[];
  goals: SavingsGoalRecord[];
  splits: SplitExpenseRecord[];
  subscriptions: SubscriptionRecord[];
  netWorthItems: NetWorthItemRecord[];
  academyProgress: AcademyProgressRecord[];
  paperPositions: PaperPositionRecord[];
  paperTrades: PaperTradeRecord[];
}

export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Hostel & Rent',
  'Transport',
  'Academics',
  'Groceries',
  'Entertainment',
  'Shopping',
  'Health',
  'Subscriptions',
  'Utilities',
  'Miscellaneous',
] as const;

export const INCOME_CATEGORIES = [
  'Pocket Money',
  'Stipend',
  'Salary',
  'Freelance',
  'Scholarship',
  'Gift',
  'Other Income',
] as const;

export const TRANSFER_CATEGORIES = ['Self Transfer', 'Account Top-Up', 'Credit Card Payment'] as const;
