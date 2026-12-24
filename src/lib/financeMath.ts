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
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return formatINR(value);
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
}

export function parseBankStatementCsv(csvText: string): ParsedCsvRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const rows: ParsedCsvRow[] = [];
  const today = new Date().toISOString().slice(0, 10);

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes('date'));
  const descIdx = headers.findIndex((h) =>
    /desc|narration|merchant|particular|remark|title|name/.test(h),
  );
  const debitIdx = headers.findIndex((h) => /debit|withdrawal|dr/.test(h));
  const creditIdx = headers.findIndex((h) => /credit|deposit|cr/.test(h));
  const amountIdx = headers.findIndex((h) => /amount|amt/.test(h));
  const typeIdx = headers.findIndex((h) => h.includes('type'));

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 2) continue;

    const rawDesc = cols[descIdx >= 0 ? descIdx : 1] || 'Bank Transaction';
    const rawDate = (cols[dateIdx >= 0 ? dateIdx : 0] || today).replace(/\//g, '-');
    const normalizedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : (() => {
          const parsed = new Date(rawDate);
          return Number.isNaN(parsed.getTime()) ? today : parsed.toISOString().slice(0, 10);
        })();

    let amount = 0;
    let type: 'expense' | 'income' = 'expense';

    const cleanNum = (s?: string) => {
      if (!s) return 0;
      const n = parseFloat(s.replace(/[^0-9.-]/g, ''));
      return Number.isFinite(n) ? n : 0;
    };

    if (debitIdx >= 0 || creditIdx >= 0) {
      const dr = Math.abs(cleanNum(cols[debitIdx]));
      const cr = Math.abs(cleanNum(cols[creditIdx]));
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
      if (rawType.includes('inc') || rawType.includes('cr') || rawAmt > 0 && rawType.includes('credit')) {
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

    const merchant = rawDesc.replace(/UPI\/|IMPS\/|NEFT\/|POS\//gi, '').slice(0, 60).trim() || 'Transaction';
    const paymentMethod: 'UPI' | 'Card' | 'Bank' = /upi/i.test(rawDesc)
      ? 'UPI'
      : /pos|card/i.test(rawDesc)
        ? 'Card'
        : 'Bank';

    rows.push({
      date: normalizedDate,
      merchant,
      amount: Math.round(amount * 100) / 100,
      type,
      category: type === 'income' ? 'Other Income' : autoCategorizeMerchant(rawDesc),
      paymentMethod,
      note: 'Imported via CSV statement',
    });
  }

  return rows;
}
