export type TransactionType = 'expense' | 'income';
export type PaymentMethod = 'UPI' | 'Cash' | 'Card' | 'Bank';
export type TransactionSource = 'manual' | 'csv' | 'receipt';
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

export interface TransactionRecord {
  id: number;
  type: TransactionType;
  amount: number;
  category: string;
  merchant: string;
  note: string;
  paymentMethod: PaymentMethod;
  date: string;
  source: TransactionSource;
  createdAt?: string;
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
