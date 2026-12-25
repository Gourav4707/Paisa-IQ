export function formatINR(value: number, maximumFractionDigits = 0): string {
  const num = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits,
    minimumFractionDigits: 0,
  }).format(num);
}

export function formatShortINR(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return formatINR(num);
}

export type AnalyticsPeriod =
  | 'week'
  | 'month'
  | 'last_month'
  | '3m'
  | '6m'
  | 'year'
  | 'custom'
  | 'all';

function toYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computePeriodBounds(
  period: AnalyticsPeriod,
  customFrom?: string,
  customTo?: string,
  now: Date = new Date(),
): { from: string | null; to: string | null; label: string } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (period) {
    case 'week': {
      const start = new Date(today);
      start.setDate(start.getDate() - 6);
      return { from: toYMD(start), to: toYMD(today), label: 'Last 7 days' };
    }
    case 'month': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      return { from: toYMD(start), to: toYMD(end), label: 'This Month' };
    }
    case 'last_month': {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return { from: toYMD(start), to: toYMD(end), label: 'Last Month' };
    }
    case '3m': {
      const start = new Date(today.getFullYear(), today.getMonth() - 2, 1);
      return { from: toYMD(start), to: toYMD(today), label: 'Last 3 Months' };
    }
    case '6m': {
      const start = new Date(today.getFullYear(), today.getMonth() - 5, 1);
      return { from: toYMD(start), to: toYMD(today), label: 'Last 6 Months' };
    }
    case 'year': {
      const start = new Date(today.getFullYear(), 0, 1);
      return { from: toYMD(start), to: toYMD(today), label: `Year ${today.getFullYear()}` };
    }
    case 'custom': {
      const validFrom = customFrom && /^\d{4}-\d{2}-\d{2}$/.test(customFrom) ? customFrom : null;
      const validTo = customTo && /^\d{4}-\d{2}-\d{2}$/.test(customTo) ? customTo : null;
      if (validFrom && validTo && validFrom > validTo) {
        return { from: validTo, to: validFrom, label: `${validTo} to ${validFrom}` };
      }
      return {
        from: validFrom,
        to: validTo,
        label: validFrom && validTo ? `${validFrom} to ${validTo}` : 'Custom Range',
      };
    }
    case 'all':
    default:
      return { from: null, to: null, label: 'All Time' };
  }
}

export interface LoanScheduleRow {
  year: number;
  openingBalance: number;
  principalPaid: number;
  interestPaid: number;
  closingBalance: number;
  section80ETaxSaved: number;
}

export interface LoanResult {
  principal: number;
  effectivePrincipal: number;
  monthlyEmi: number;
  moratoriumInterest: number;
  voluntaryPaid: number;
  interestSavedByVoluntary: number;
  totalRepayment: number;
  totalInterestPaid: number;
  section80EEligibleInterest: number;
  section80ETotalTaxSaved: number;
  schedule: LoanScheduleRow[];
}

function computeEmi(principal: number, monthlyRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  if (monthlyRate <= 0) return principal / months;
  const factor = Math.pow(1 + monthlyRate, months);
  return (principal * monthlyRate * factor) / (factor - 1);
}

export function calculateEducationLoan(params: {
  principal: number;
  annualRatePercent: number;
  tenureYears: number;
  moratoriumMonths: number;
  simpleInterestInMoratorium: boolean;
  voluntaryMonthlyPayment: number;
  taxSlabPercent: number;
}): LoanResult {
  const principal = Math.max(0, params.principal);
  const rate = Math.max(0, params.annualRatePercent);
  const tenureYears = Math.max(1, Math.round(params.tenureYears));
  const moratoriumMonths = Math.max(0, Math.round(params.moratoriumMonths));
  const voluntaryMonthly = Math.max(0, params.voluntaryMonthlyPayment);
  const effectiveTaxRate = (Math.min(30, Math.max(0, params.taxSlabPercent)) / 100) * 1.04;

  const monthlyRate = rate / 100 / 12;
  const tenureMonths = tenureYears * 12;

  const simpleMora = principal * (rate / 100) * (moratoriumMonths / 12);
  const compoundMora =
    moratoriumMonths > 0 && monthlyRate > 0
      ? principal * Math.pow(1 + monthlyRate, moratoriumMonths) - principal
      : simpleMora;
  const grossMora = params.simpleInterestInMoratorium ? simpleMora : compoundMora;
  const voluntaryPaid = moratoriumMonths > 0 ? voluntaryMonthly * moratoriumMonths : 0;
  const capitalized = Math.max(0, grossMora - voluntaryPaid);
  const effectivePrincipal = principal + capitalized;

  const emi = computeEmi(effectivePrincipal, monthlyRate, tenureMonths);
  const totalRepayment = emi * tenureMonths + voluntaryPaid;
  const totalInterestPaid = Math.max(0, totalRepayment - principal);

  const baselineEmi = computeEmi(principal + grossMora, monthlyRate, tenureMonths);
  const interestSavedByVoluntary =
    voluntaryPaid > 0 ? Math.max(0, baselineEmi * tenureMonths - totalRepayment) : 0;

  let balance = effectivePrincipal;
  const schedule: LoanScheduleRow[] = [];
  let section80EEligibleInterest = 0;
  let section80ETotalTaxSaved = 0;

  for (let year = 1; year <= tenureYears; year++) {
    const opening = balance;
    let principalPaid = 0;
    let interestPaid = 0;
    for (let m = 1; m <= 12; m++) {
      const interest = balance * monthlyRate;
      const prin = Math.max(0, emi - interest);
      interestPaid += interest;
      principalPaid += prin;
      balance = Math.max(0, balance - prin);
    }
    const taxSaved = year <= 8 ? interestPaid * effectiveTaxRate : 0;
    if (year <= 8) {
      section80EEligibleInterest += interestPaid;
      section80ETotalTaxSaved += taxSaved;
    }
    schedule.push({
      year,
      openingBalance: Math.round(opening),
      principalPaid: Math.round(principalPaid),
      interestPaid: Math.round(interestPaid),
      closingBalance: Math.round(balance),
      section80ETaxSaved: Math.round(taxSaved),
    });
  }

  return {
    principal,
    effectivePrincipal: Math.round(effectivePrincipal),
    monthlyEmi: Math.round(emi),
    moratoriumInterest: Math.round(grossMora),
    voluntaryPaid: Math.round(voluntaryPaid),
    interestSavedByVoluntary: Math.round(interestSavedByVoluntary),
    totalRepayment: Math.round(totalRepayment),
    totalInterestPaid: Math.round(totalInterestPaid),
    section80EEligibleInterest: Math.round(section80EEligibleInterest),
    section80ETotalTaxSaved: Math.round(section80ETotalTaxSaved),
    schedule,
  };
}

export interface SipYearRow {
  year: number;
  invested: number;
  wealth: number;
  gain: number;
}

export function calculateSip(params: {
  monthlyAmount: number;
  annualReturnPercent: number;
  years: number;
  stepUpPercent: number;
}): {
  totalInvested: number;
  estimatedWealth: number;
  estimatedGain: number;
  schedule: SipYearRow[];
} {
  const r = Math.max(0, params.annualReturnPercent) / 100 / 12;
  const years = Math.max(1, Math.round(params.years));
  const stepUp = Math.max(0, params.stepUpPercent) / 100;

  let currentMonthly = Math.max(0, params.monthlyAmount);
  let totalInvested = 0;
  let wealth = 0;
  const schedule: SipYearRow[] = [];

  for (let year = 1; year <= years; year++) {
    for (let m = 1; m <= 12; m++) {
      totalInvested += currentMonthly;
      wealth = (wealth + currentMonthly) * (1 + r);
    }
    schedule.push({
      year,
      invested: Math.round(totalInvested),
      wealth: Math.round(wealth),
      gain: Math.round(Math.max(0, wealth - totalInvested)),
    });
    currentMonthly = currentMonthly * (1 + stepUp);
  }

  return {
    totalInvested: Math.round(totalInvested),
    estimatedWealth: Math.round(wealth),
    estimatedGain: Math.round(Math.max(0, wealth - totalInvested)),
    schedule,
  };
}

export function autoCategorizeMerchant(text: string): string {
  const lower = text.toLowerCase();
  if (/swiggy|zomato|canteen|mess|chai|cafe|starbucks|mcd|domino|pizza|food|restaurant|blinkit|zepto/.test(lower)) {
    if (/blinkit|zepto|bigbasket|dmart|grocery|milk|vegetable/.test(lower)) return 'Groceries';
    return 'Food & Dining';
  }
  if (/hostel|pg|rent|landlord|flat/.test(lower)) return 'Hostel & Rent';
  if (/uber|ola|rapido|metro|irctc|train|bus|petrol|fuel|auto/.test(lower)) return 'Transport';
  if (/udemy|coursera|book|stationery|print|exam|tuition|college|fee|xerox/.test(lower)) return 'Academics';
  if (/netflix|spotify|prime|hotstar|youtube|movie|pvr|inox|game|steam/.test(lower)) return 'Entertainment';
  if (/amazon|flipkart|myntra|ajio|meesho|nykaa|zudio/.test(lower)) return 'Shopping';
  if (/apollo|pharmacy|med|hospital|clinic|doctor|gym|cult/.test(lower)) return 'Health';
  if (/jio|airtel|vi |bsnl|wifi|broadband|electricity|bill|recharge/.test(lower)) return 'Utilities';
  if (/icloud|google one|notion|chatgpt|subscription/.test(lower)) return 'Subscriptions';
  return 'Miscellaneous';
}

export interface ParsedCsvRow {
  date: string;
  merchant: string;
  amount: number;
  type: 'expense' | 'income';
  category: string;
  paymentMethod: 'UPI' | 'Cash' | 'Card' | 'Bank';
  note: string;
  duplicateKey: string;
}

/**
 * Parses YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY (Indian bank statements), and DD-MMM-YYYY dates.
 */
export function normalizeStatementDate(raw: string, fallbackYmd?: string): string | null {
  const cleaned = raw.trim().replace(/\//g, '-').replace(/\./g, '-');
  if (!cleaned) return fallbackYmd ?? null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    const [y, m, d] = cleaned.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) {
      return cleaned;
    }
    return fallbackYmd ?? null;
  }

  // Indian DD-MM-YYYY or DD-MM-YY
  const dmy = cleaned.match(/^(\d{1,2})-(\d{1,2})-(\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dt = new Date(Date.UTC(year, month - 1, day));
      if (dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day) {
        return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }
    return fallbackYmd ?? null;
  }

  // DD-MMM-YYYY (e.g., 25-Dec-2026)
  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return fallbackYmd ?? null;
}

export function buildClientDuplicateKey(row: {
  date: string;
  type: string;
  amount: number;
  merchant: string;
}): string {
  const paise = Math.round((row.amount + Number.EPSILON) * 100);
  const merchant = row.merchant.toLowerCase().replace(/\s+/g, ' ').trim();
  return `${row.date}|${row.type}|${paise}|${merchant}`;
}

export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++; // escaped quote ""
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

export function parseBankStatementCsv(csvText: string): ParsedCsvRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const rows: ParsedCsvRow[] = [];
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes('date'));
  const descIdx = headers.findIndex((h) =>
    /desc|narration|merchant|particular|remark|title|name/.test(h),
  );
  const debitIdx = headers.findIndex((h) => /debit|withdrawal|\bdr\b/.test(h));
  const creditIdx = headers.findIndex((h) => /credit|deposit|\bcr\b/.test(h));
  const amountIdx = headers.findIndex((h) => /amount|amt/.test(h));
  const typeIdx = headers.findIndex((h) => h.includes('type'));

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 2) continue;

    const rawDesc = cols[descIdx >= 0 ? descIdx : 1] || 'Bank Transaction';
    const rawDate = cols[dateIdx >= 0 ? dateIdx : 0] || '';
    const normalizedDate = normalizeStatementDate(rawDate);
    if (!normalizedDate) continue;

    let amount = 0;
    let type: 'expense' | 'income' = 'expense';

    const cleanNum = (s?: string) => {
      if (!s) return 0;
      const cleaned = s.replace(/[,₹\s]/g, '').replace(/[^0-9.-]/g, '');
      const n = parseFloat(cleaned);
      return Number.isFinite(n) ? n : 0;
    };

    if (debitIdx >= 0 || creditIdx >= 0) {
      const dr = debitIdx >= 0 ? Math.abs(cleanNum(cols[debitIdx])) : 0;
      const cr = creditIdx >= 0 ? Math.abs(cleanNum(cols[creditIdx])) : 0;
      if (dr > 0) {
        amount = dr;
        type = 'expense';
      } else if (cr > 0) {
        amount = cr;
        type = 'income';
      }
    } else if (amountIdx >= 0) {
      const rawAmt = cleanNum(cols[amountIdx]);
      const rawType = typeIdx >= 0 ? (cols[typeIdx] || '').toLowerCase() : '';
      if (rawType.includes('inc') || rawType.includes('cr') || (rawAmt > 0 && rawType.includes('credit'))) {
        type = 'income';
        amount = Math.abs(rawAmt);
      } else if (rawAmt < 0) {
        type = 'expense';
        amount = Math.abs(rawAmt);
      } else {
        type = rawType.includes('in') ? 'income' : 'expense';
        amount = Math.abs(rawAmt);
      }
    }

    if (amount <= 0) continue;

    const roundedAmount = Math.round((amount + Number.EPSILON) * 100) / 100;
    const merchant =
      rawDesc.replace(/UPI\/|IMPS\/|NEFT\/|POS\//gi, '').slice(0, 60).trim() || 'Transaction';
    const paymentMethod: 'UPI' | 'Card' | 'Bank' = /upi/i.test(rawDesc)
      ? 'UPI'
      : /pos|card/i.test(rawDesc)
        ? 'Card'
        : 'Bank';

    rows.push({
      date: normalizedDate,
      merchant,
      amount: roundedAmount,
      type,
      category: type === 'income' ? 'Other Income' : autoCategorizeMerchant(rawDesc),
      paymentMethod,
      note: 'Imported via CSV statement',
      duplicateKey: buildClientDuplicateKey({
        date: normalizedDate,
        type,
        amount: roundedAmount,
        merchant,
      }),
    });
  }

  return rows;
}
