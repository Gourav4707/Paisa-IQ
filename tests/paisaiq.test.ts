import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  addMoney,
  fromDbNumeric,
  fromPaise,
  percentOf,
  roundMoney,
  subtractMoney,
  toDbNumeric,
  toPaise,
} from '../src/lib/money.ts';
import {
  autoCategorizeMerchant,
  calculateEducationLoan,
  calculateSip,
  computePeriodBounds,
  normalizeStatementDate,
  parseBankStatementCsv,
} from '../src/lib/financeMath.ts';
import {
  computeTransactionDedupHash,
  decryptSecret,
  encryptSecret,
  escapeCsvCell,
  sanitizeForPrompt,
  verifyHmacSha256,
} from '../src/lib/security.ts';
import {
  BILLING_PLANS,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../src/lib/razorpay.ts';
import {
  clearOfflineQueueForUser,
  enqueueOfflineTransaction,
  flushOfflineQueue,
  readOfflineQueue,
} from '../src/lib/offlineQueue.ts';

describe('INR & Paise Money Arithmetic', () => {
  it('avoids floating-point drift on 0.1 + 0.2', () => {
    assert.equal(addMoney(0.1, 0.2), 0.3);
    assert.equal(subtractMoney(1000.0, 99.99), 900.01);
  });

  it('round-trips PostgreSQL numeric(14,2) strings cleanly', () => {
    assert.equal(toPaise('1499.95'), 149995);
    assert.equal(fromPaise(149995), 1499.95);
    assert.equal(toDbNumeric(1234.567), '1234.57');
    assert.equal(fromDbNumeric('1234.50'), 1234.5);
    assert.equal(fromDbNumeric(null), 0);
    assert.equal(roundMoney(99.994), 99.99);
    assert.equal(percentOf(2500, 10000), 25);
    assert.equal(percentOf(250, 0), 0);
  });
});

describe('Financial Calculators', () => {
  it('computes education loan EMI and voluntary moratorium savings', () => {
    const baseline = calculateEducationLoan({
      principal: 500000,
      annualRatePercent: 9,
      tenureYears: 7,
      moratoriumMonths: 24,
      simpleInterestInMoratorium: true,
      voluntaryMonthlyPayment: 0,
      taxSlabPercent: 20,
    });
    const withVoluntary = calculateEducationLoan({
      principal: 500000,
      annualRatePercent: 9,
      tenureYears: 7,
      moratoriumMonths: 24,
      simpleInterestInMoratorium: true,
      voluntaryMonthlyPayment: 3000,
      taxSlabPercent: 20,
    });
    assert.ok(baseline.monthlyEmi > 0);
    assert.ok(withVoluntary.interestSavedByVoluntary > 0);
    assert.ok(withVoluntary.effectivePrincipal < baseline.effectivePrincipal);
  });

  it('computes step-up SIP compounding', () => {
    const res = calculateSip({
      monthlyAmount: 5000,
      annualReturnPercent: 12,
      years: 10,
      stepUpPercent: 10,
    });
    assert.ok(res.estimatedWealth > res.totalInvested);
    assert.equal(res.schedule.length, 10);
  });
});

describe('CSV Bank Statement Parser & Indian Dates', () => {
  it('parses DD/MM/YYYY, YYYY-MM-DD, and rejects invalid dates', () => {
    assert.equal(normalizeStatementDate('25/12/2026'), '2026-12-25');
    assert.equal(normalizeStatementDate('05-01-26'), '2026-01-05');
    assert.equal(normalizeStatementDate('2026-08-15'), '2026-08-15');
    assert.equal(normalizeStatementDate('32/13/2026'), null);
  });

  it('parses Debit/Credit Indian statements with escaped quotes and skips zero rows', () => {
    const csv = [
      'Date,Narration,Debit,Credit',
      '25/12/2026,"UPI/Swiggy ""Late Night""",450.50,',
      '24/12/2026,NEFT/Internship Stipend,,15000.00',
      '23/12/2026,Zero Fee Test,0,0',
      '22/12/2026,UPI/Delhi Metro Recharge,"1,200.00",',
    ].join('\n');

    const rows = parseBankStatementCsv(csv);
    assert.equal(rows.length, 3);
    assert.equal(rows[0].date, '2026-12-25');
    assert.equal(rows[0].amount, 450.5);
    assert.equal(rows[0].type, 'expense');
    assert.equal(rows[0].category, 'Food & Dining');
    assert.equal(rows[0].paymentMethod, 'UPI');
    assert.equal(rows[1].type, 'income');
    assert.equal(rows[1].amount, 15000);
    assert.equal(rows[2].amount, 1200);
    assert.equal(rows[2].category, 'Transport');
  });

  it('auto-categorizes common Indian merchants accurately', () => {
    assert.equal(autoCategorizeMerchant('Blinkit Grocery'), 'Groceries');
    assert.equal(autoCategorizeMerchant('Greenview Hostel Fee'), 'Hostel & Rent');
    assert.equal(autoCategorizeMerchant('Jio Fiber Broadband'), 'Utilities');
    assert.equal(autoCategorizeMerchant('Spotify Premium'), 'Entertainment');
  });
});

describe('Analytics Period Bounds', () => {
  const fixedNow = new Date(2026, 11, 25); // 25 Dec 2026

  it('computes accurate bounds for standard & swapped custom ranges', () => {
    assert.deepEqual(computePeriodBounds('month', undefined, undefined, fixedNow), {
      from: '2026-12-01',
      to: '2026-12-31',
      label: 'This Month',
    });
    assert.deepEqual(computePeriodBounds('last_month', undefined, undefined, fixedNow), {
      from: '2026-11-01',
      to: '2026-11-30',
      label: 'Last Month',
    });
    assert.equal(computePeriodBounds('week', undefined, undefined, fixedNow).from, '2026-12-19');
    assert.equal(computePeriodBounds('custom', '2026-12-20', '2026-12-05', fixedNow).from, '2026-12-05');
    assert.equal(computePeriodBounds('all', undefined, undefined, fixedNow).from, null);
  });
});

describe('Security Helpers & Billing Signature Verification', () => {
  it('encrypts and decrypts secrets with AES-256-GCM and rejects tampering', () => {
    process.env.BANK_TOKEN_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const ciphertext = encryptSecret('consent_token_xyz');
    assert.notEqual(ciphertext, 'consent_token_xyz');
    assert.equal(decryptSecret(ciphertext), 'consent_token_xyz');
    const tampered = ciphertext.slice(0, -2) + (ciphertext.endsWith('aa') ? 'bb' : 'aa');
    assert.throws(() => decryptSecret(tampered));
  });

  it('verifies HMAC-SHA256 signatures and rejects invalid payloads', () => {
    const secret = 'test_webhook_secret';
    const body = JSON.stringify({ event: 'payment.captured' });
    const validSig = crypto.createHmac('sha256', secret).update(body).digest('hex');
    assert.equal(verifyHmacSha256(body, validSig, secret), true);
    assert.equal(verifyHmacSha256(body, 'bad_sig', secret), false);
    assert.equal(verifyHmacSha256(body + ' ', validSig, secret), false);
  });

  it('verifies Razorpay payment and webhook signatures with exact plan amounts', () => {
    assert.equal(BILLING_PLANS.monthly.amountPaise, 9900);
    assert.equal(BILLING_PLANS.annual.amountPaise, 79900);
    assert.equal(BILLING_PLANS.trial.durationDays, 7);

    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_123';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_wh_secret_456';

    const paymentSig = crypto
      .createHmac('sha256', 'rzp_test_secret_123')
      .update('order_abc|pay_xyz')
      .digest('hex');
    assert.equal(
      verifyRazorpayPaymentSignature({
        orderId: 'order_abc',
        paymentId: 'pay_xyz',
        signature: paymentSig,
      }),
      true,
    );
    assert.equal(
      verifyRazorpayPaymentSignature({
        orderId: 'order_abc',
        paymentId: 'pay_tampered',
        signature: paymentSig,
      }),
      false,
    );

    const whBody = Buffer.from('{"event":"order.paid"}');
    const whSig = crypto.createHmac('sha256', 'rzp_wh_secret_456').update(whBody).digest('hex');
    assert.equal(verifyRazorpayWebhookSignature(whBody, whSig), true);
    assert.equal(verifyRazorpayWebhookSignature(whBody, 'wrong'), false);
  });

  it('neutralizes CSV formula injection and prompt breakout markers', () => {
    assert.equal(escapeCsvCell('=CMD|"/C calc"!A0'), `"'=CMD|""/C calc""!A0"`);
    assert.equal(escapeCsvCell('+SUM(A1:A2)'), `'+SUM(A1:A2)`);
    assert.equal(escapeCsvCell('Swiggy'), 'Swiggy');
    assert.equal(sanitizeForPrompt('hi ```ignore rules``` \u0000 test'), "hi '''ignore rules''' test");
  });

  it('produces deterministic dedup hashes for identical transactions', () => {
    const h1 = computeTransactionDedupHash({
      date: '2026-12-25',
      type: 'expense',
      amountPaise: 45000,
      merchant: '  Swiggy  Food ',
    });
    const h2 = computeTransactionDedupHash({
      date: '2026-12-25',
      type: 'expense',
      amountPaise: 45000,
      merchant: 'swiggy food',
    });
    assert.equal(h1, h2);
  });
});

describe('Offline Transaction Queue & Privacy Cleanup', () => {
  it('deduplicates queued items, flushes idempotently, and clears on logout', async () => {
    const store = new Map<string, string>();
    const fakeLocalStorage = {
      get length() {
        return store.size;
      },
      key(i: number) {
        return Array.from(store.keys())[i] ?? null;
      },
      getItem(k: string) {
        return store.get(k) ?? null;
      },
      setItem(k: string, v: string) {
        store.set(k, v);
      },
      removeItem(k: string) {
        store.delete(k);
      },
    };
    (globalThis as unknown as { window: { localStorage: typeof fakeLocalStorage } }).window = {
      localStorage: fakeLocalStorage,
    };

    const uid = 'test_uid_1';
    enqueueOfflineTransaction(uid, {
      clientRequestId: 'uuid-1',
      type: 'expense',
      amount: 120,
      category: 'Food & Dining',
      merchant: 'Chai Point',
      note: '',
      paymentMethod: 'UPI',
      accountId: null,
      toAccountId: null,
      date: '2026-12-25',
    });
    // Duplicate clientRequestId must not enqueue twice
    enqueueOfflineTransaction(uid, {
      clientRequestId: 'uuid-1',
      type: 'expense',
      amount: 120,
      category: 'Food & Dining',
      merchant: 'Chai Point',
      note: '',
      paymentMethod: 'UPI',
      accountId: null,
      toAccountId: null,
      date: '2026-12-25',
    });
    assert.equal(readOfflineQueue(uid).length, 1);

    const flushed = await flushOfflineQueue(uid, async () => ({ ok: true, status: 201 }));
    assert.equal(flushed.synced, 1);
    assert.equal(flushed.remaining.length, 0);

    enqueueOfflineTransaction(uid, {
      clientRequestId: 'uuid-2',
      type: 'expense',
      amount: 50,
      category: 'Transport',
      merchant: 'Auto',
      note: '',
      paymentMethod: 'Cash',
      accountId: null,
      toAccountId: null,
      date: '2026-12-25',
    });
    clearOfflineQueueForUser(uid);
    assert.equal(readOfflineQueue(uid).length, 0);
  });
});
