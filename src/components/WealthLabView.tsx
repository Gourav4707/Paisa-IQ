import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RotateCcw } from 'lucide-react';
import { ASSET_MAP, SIMULATED_ASSETS } from '../data/paperMarket.ts';
import type { PaperPositionRecord, PaperTradeRecord } from '../types/finance.ts';
import { calculateEducationLoan, calculateSip, formatINR, formatShortINR } from '../lib/financeMath.ts';
import { authFetch } from '../lib/firebase.ts';

interface WealthLabViewProps {
  virtualCash: number;
  positions: PaperPositionRecord[];
  trades: PaperTradeRecord[];
  onRefresh: () => Promise<void>;
}

export function WealthLabView({ virtualCash, positions, trades, onRefresh }: WealthLabViewProps) {
  const [labTab, setLabTab] = useState<'loan' | 'sip' | 'paper'>('loan');

  // Loan Estimator state
  const [loanPrincipal, setLoanPrincipal] = useState(600000);
  const [loanRate, setLoanRate] = useState(9.2);
  const [loanTenure, setLoanTenure] = useState(7);
  const [moratoriumMonths, setMoratoriumMonths] = useState(48);
  const [simpleMoratorium, setSimpleMoratorium] = useState(true);
  const [voluntaryMonthly, setVoluntaryMonthly] = useState(1500);
  const [taxSlab, setTaxSlab] = useState(20);

  const loanResult = useMemo(
    () =>
      calculateEducationLoan({
        principal: loanPrincipal,
        annualRatePercent: loanRate,
        tenureYears: loanTenure,
        moratoriumMonths,
        simpleInterestInMoratorium: simpleMoratorium,
        voluntaryMonthlyPayment: voluntaryMonthly,
        taxSlabPercent: taxSlab,
      }),
    [loanPrincipal, loanRate, loanTenure, moratoriumMonths, simpleMoratorium, voluntaryMonthly, taxSlab],
  );

  // SIP Projector state
  const [sipMonthly, setSipMonthly] = useState(2000);
  const [sipReturn, setSipReturn] = useState(12);
  const [sipYears, setSipYears] = useState(10);
  const [sipStepUp, setSipStepUp] = useState(10);

  const sipResult = useMemo(
    () =>
      calculateSip({
        monthlyAmount: sipMonthly,
        annualReturnPercent: sipReturn,
        years: sipYears,
        stepUpPercent: sipStepUp,
      }),
    [sipMonthly, sipReturn, sipYears, sipStepUp],
  );

  // Paper Trading state
  const [selectedSymbol, setSelectedSymbol] = useState('NIFTYBEES');
  const [orderSide, setOrderSide] = useState<'BUY' | 'SELL'>('BUY');
  const [orderQty, setOrderQty] = useState('5');
  const [ordering, setOrdering] = useState(false);
  const [paperError, setPaperError] = useState<string | null>(null);
  const [paperSuccess, setPaperSuccess] = useState<string | null>(null);

  const selectedAsset = ASSET_MAP.get(selectedSymbol) || SIMULATED_ASSETS[0];

  const portfolioValue = useMemo(
    () =>
      positions.reduce((sum, p) => {
        const asset = ASSET_MAP.get(p.symbol);
        return sum + p.quantity * (asset ? asset.price : p.avgPrice);
      }, 0),
    [positions],
  );

  const investedBasis = useMemo(
    () => positions.reduce((sum, p) => sum + p.quantity * p.avgPrice, 0),
    [positions],
  );

  const totalAccountValue = virtualCash + portfolioValue;
  const unrealizedPnl = portfolioValue - investedBasis;

  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaperError(null);
    setPaperSuccess(null);
    const qty = parseInt(orderQty, 10);
    if (!Number.isInteger(qty) || qty <= 0) {
      setPaperError('Enter a whole share quantity of at least 1.');
      return;
    }
    setOrdering(true);
    try {
      const res = await authFetch('/api/paper-trade/order', {
        method: 'POST',
        body: JSON.stringify({ symbol: selectedSymbol, side: orderSide, quantity: qty }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Order failed.');
      setPaperSuccess(
        `${orderSide} ${qty} ${selectedSymbol} executed at ${formatINR(selectedAsset.price, 2)}.`,
      );
      await onRefresh();
    } catch (err) {
      setPaperError(err instanceof Error ? err.message : 'Order failed.');
    } finally {
      setOrdering(false);
    }
  };

  const handleResetPaper = async () => {
    setPaperError(null);
    setPaperSuccess(null);
    try {
      await authFetch('/api/paper-trade/reset', { method: 'POST' });
      setPaperSuccess('Virtual portfolio reset to ₹1,00,000 cash.');
      await onRefresh();
    } catch {
      setPaperError('Could not reset virtual portfolio.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Cohesive Lavender Bento Banner */}
      <div className="relative rounded-[28px] overflow-hidden bg-gradient-to-br from-[#EEF2FF] via-[#F7F5FF] to-[#E9E1FF] p-7 sm:p-9">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-end">
          <div className="md:col-span-8 max-w-2xl">
            <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-[#0B0B0D] text-white text-xs font-medium">
              Interactive calculators &amp; risk-free practice
            </span>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold text-[#0B0B0D]">
              Wealth &amp; Planning Lab
            </h2>
            <p className="mt-2 text-sm text-[#52525B]">
              Model education loans with Section 80E, project step-up SIPs, and practice equity allocation safely.
            </p>
          </div>
          <div className="md:col-span-4 hidden md:flex items-end justify-end gap-2.5 h-24">
            <div className="w-10 h-10 rounded-xl bg-[#54B6FF]" />
            <div className="w-10 h-16 rounded-xl bg-[#FF5428]" />
            <div className="w-10 h-20 rounded-xl bg-[#F9C823]" />
            <div className="w-10 h-24 rounded-xl bg-hatch-violet" />
          </div>
        </div>
      </div>

      {/* Mode tabs */}
      <div className="inline-flex items-center gap-1 p-1.5 bg-white border border-black/[0.045] rounded-full shadow-[0_2px_10px_rgba(15,23,42,0.03)] w-fit max-w-full overflow-x-auto">
        {[
          { id: 'loan', label: 'Education Loan & 80E' },
          { id: 'sip', label: 'SIP Compounding' },
          { id: 'paper', label: 'Paper Trading Sandbox' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setLabTab(t.id as 'loan' | 'sip' | 'paper')}
            className={`px-4 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
              labTab === t.id
                ? 'bg-[#0B0B0D] text-white shadow-xs'
                : 'text-[#52525B] hover:text-[#0B0B0D] hover:bg-[#F4F5F7]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Education Loan Tab */}
      {labTab === 'loan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bento-card p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#0B0B0D]">Loan Parameters</h3>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#52525B]">Loan Principal</span>
                <span className="font-mono font-semibold">{formatINR(loanPrincipal)}</span>
              </div>
              <input type="range" min={100000} max={4000000} step={50000} value={loanPrincipal} onChange={(e) => setLoanPrincipal(Number(e.target.value))} className="w-full accent-[#845CF6]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#52525B]">Interest Rate (p.a.)</span>
                <span className="font-mono font-semibold">{loanRate.toFixed(1)}%</span>
              </div>
              <input type="range" min={6} max={15} step={0.1} value={loanRate} onChange={(e) => setLoanRate(Number(e.target.value))} className="w-full accent-[#845CF6]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#52525B]">Repayment Tenure</span>
                <span className="font-mono font-semibold">{loanTenure} years</span>
              </div>
              <input type="range" min={2} max={15} step={1} value={loanTenure} onChange={(e) => setLoanTenure(Number(e.target.value))} className="w-full accent-[#845CF6]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#52525B]">Moratorium Period</span>
                <span className="font-mono font-semibold">{moratoriumMonths} months</span>
              </div>
              <input type="range" min={0} max={60} step={6} value={moratoriumMonths} onChange={(e) => setMoratoriumMonths(Number(e.target.value))} className="w-full accent-[#845CF6]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#52525B]">Voluntary Study Payment / mo</span>
                <span className="font-mono font-semibold">{formatINR(voluntaryMonthly)}</span>
              </div>
              <input type="range" min={0} max={10000} step={500} value={voluntaryMonthly} onChange={(e) => setVoluntaryMonthly(Number(e.target.value))} className="w-full accent-[#845CF6]" />
            </label>
            <label className="flex items-center gap-2 text-xs text-[#52525B] pt-1">
              <input type="checkbox" checked={simpleMoratorium} onChange={(e) => setSimpleMoratorium(e.target.checked)} className="accent-[#845CF6]" />
              Simple interest during moratorium (most Indian PSBs)
            </label>
            <label className="block pt-1">
              <span className="text-xs text-[#52525B]">Estimated Tax Slab (Old Regime, Sec 80E)</span>
              <select
                value={taxSlab}
                onChange={(e) => setTaxSlab(Number(e.target.value))}
                className="paisa-input mt-1.5 text-xs min-h-[38px]"
              >
                <option value={0}>0% (Below slab)</option>
                <option value={5}>5% slab</option>
                <option value={20}>20% slab</option>
                <option value={30}>30% slab</option>
              </select>
            </label>
            <p className="text-[11px] text-[#6B7280] leading-relaxed">
              Educational estimate only — verify exact moratorium terms and Section 80E eligibility with your lender or a Chartered Accountant.
            </p>
          </div>

          <div className="lg:col-span-8 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bento-card p-4">
                <p className="text-xs text-[#6B7280]">Monthly EMI</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#0B0B0D] tabular-nums">{formatINR(loanResult.monthlyEmi)}</p>
              </div>
              <div className="bento-card p-4">
                <p className="text-xs text-[#6B7280]">Total Interest</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#0B0B0D] tabular-nums">{formatShortINR(loanResult.totalInterestPaid)}</p>
              </div>
              <div className="bento-card p-4">
                <p className="text-xs text-[#6B7280]">Saved via Study Pay</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#00A86B] tabular-nums">{formatShortINR(loanResult.interestSavedByVoluntary)}</p>
              </div>
              <div className="bento-card p-4">
                <p className="text-xs text-[#6B7280]">Est. 80E Tax Saved</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#0B0B0D] tabular-nums">{formatShortINR(loanResult.section80ETotalTaxSaved)}</p>
              </div>
            </div>

            <div className="bento-card p-6">
              <h3 className="font-display text-base font-semibold text-[#0B0B0D] mb-4">Annual Principal vs. Interest Repayment</h3>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={loanResult.schedule}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECF0EE" vertical={false} />
                    <XAxis dataKey="year" tickFormatter={(y) => `Yr ${y}`} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => formatShortINR(Number(v))} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v) => formatINR(Number(v))} labelFormatter={(y) => `Repayment Year ${y}`} />
                    <Bar dataKey="principalPaid" name="Principal" stackId="a" fill="#845CF6" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="interestPaid" name="Interest" stackId="a" fill="#00D084" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SIP Compounding Tab */}
      {labTab === 'sip' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bento-card p-6 space-y-5">
            <h3 className="font-display text-base font-semibold text-[#0B0B0D]">SIP Settings</h3>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#52525B]">Monthly SIP Amount</span>
                <span className="font-mono font-semibold">{formatINR(sipMonthly)}</span>
              </div>
              <input type="range" min={500} max={50000} step={500} value={sipMonthly} onChange={(e) => setSipMonthly(Number(e.target.value))} className="w-full accent-[#845CF6]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#52525B]">Expected Return (p.a.)</span>
                <span className="font-mono font-semibold">{sipReturn}%</span>
              </div>
              <input type="range" min={4} max={18} step={0.5} value={sipReturn} onChange={(e) => setSipReturn(Number(e.target.value))} className="w-full accent-[#845CF6]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#52525B]">Time Horizon</span>
                <span className="font-mono font-semibold">{sipYears} years</span>
              </div>
              <input type="range" min={1} max={35} step={1} value={sipYears} onChange={(e) => setSipYears(Number(e.target.value))} className="w-full accent-[#845CF6]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#52525B]">Annual Step-Up</span>
                <span className="font-mono font-semibold">{sipStepUp}% / yr</span>
              </div>
              <input type="range" min={0} max={25} step={1} value={sipStepUp} onChange={(e) => setSipStepUp(Number(e.target.value))} className="w-full accent-[#845CF6]" />
            </label>
            <p className="text-[11px] text-[#6B7280]">
              Illustrative compounding math only. Mutual fund returns fluctuate and are not guaranteed.
            </p>
          </div>

          <div className="lg:col-span-8 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bento-card p-5">
                <p className="text-xs text-[#6B7280]">Total Invested</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#0B0B0D] tabular-nums">{formatShortINR(sipResult.totalInvested)}</p>
              </div>
              <div className="bento-card p-5">
                <p className="text-xs text-[#6B7280]">Estimated Gain</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#00A86B] tabular-nums">{formatShortINR(sipResult.estimatedGain)}</p>
              </div>
              <div className="bento-card p-5">
                <p className="text-xs text-[#6B7280]">Projected Corpus</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#0B0B0D] tabular-nums">{formatShortINR(sipResult.estimatedWealth)}</p>
              </div>
            </div>

            <div className="bento-card p-6">
              <h3 className="font-display text-base font-semibold text-[#0B0B0D] mb-4">Wealth Growth Curve</h3>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={sipResult.schedule}>
                    <defs>
                      <linearGradient id="wealthGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#845CF6" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#845CF6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECF0EE" vertical={false} />
                    <XAxis dataKey="year" tickFormatter={(y) => `Yr ${y}`} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => formatShortINR(Number(v))} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v) => formatINR(Number(v))} labelFormatter={(y) => `Year ${y}`} />
                    <Area type="monotone" dataKey="wealth" name="Projected Value" stroke="#845CF6" strokeWidth={2.5} fill="url(#wealthGrad)" />
                    <Area type="monotone" dataKey="invested" name="Amount Invested" stroke="#00D084" strokeWidth={2} fill="none" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Paper Trading Sandbox Tab */}
      {labTab === 'paper' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#F8F9FA] border border-[#ECEEF0] rounded-xl px-5 py-3 text-xs text-[#52525B]">
            <span>
              Educational simulator using <strong>simulated static prices</strong> — not live NSE/BSE market data.
            </span>
            <button
              type="button"
              onClick={handleResetPaper}
              className="inline-flex items-center gap-1.5 font-medium text-[#0B0B0D] hover:underline whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to ₹1,00,000
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bento-card p-4">
              <p className="text-xs text-[#6B7280]">Total Account Value</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[#0B0B0D] tabular-nums">{formatINR(totalAccountValue)}</p>
            </div>
            <div className="bento-card p-4">
              <p className="text-xs text-[#6B7280]">Available Virtual Cash</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[#0B0B0D] tabular-nums">{formatINR(virtualCash)}</p>
            </div>
            <div className="bento-card p-4">
              <p className="text-xs text-[#6B7280]">Holdings Value</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[#0B0B0D] tabular-nums">{formatINR(portfolioValue)}</p>
            </div>
            <div className="bento-card p-4">
              <p className="text-xs text-[#6B7280]">Unrealized P&amp;L</p>
              <p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${unrealizedPnl >= 0 ? 'text-[#00A86B]' : 'text-[#FF5428]'}`}>
                {unrealizedPnl >= 0 ? '+' : '−'}
                {formatINR(Math.abs(unrealizedPnl))}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Ticker List */}
            <div className="lg:col-span-5 bento-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#F1F3F5]">
                <h3 className="font-display text-sm font-semibold text-[#0B0B0D]">Simulated Market Watchlist</h3>
              </div>
              <div className="divide-y divide-[#F1F3F5]">
                {SIMULATED_ASSETS.map((asset) => {
                  const active = asset.symbol === selectedSymbol;
                  return (
                    <button
                      key={asset.symbol}
                      type="button"
                      onClick={() => setSelectedSymbol(asset.symbol)}
                      className={`w-full text-left px-5 py-3 flex items-center justify-between gap-3 transition-colors ${
                        active ? 'bg-[#F4F1FF]' : 'hover:bg-[#F8F9FA]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0B0B0D]">{asset.symbol}</p>
                        <p className="text-xs text-[#6B7280] truncate">{asset.name} · {asset.sector}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-medium text-[#0B0B0D] tabular-nums">
                          {formatINR(asset.price, 2)}
                        </p>
                        <p className={`font-mono text-xs tabular-nums ${asset.changePct >= 0 ? 'text-[#00A86B]' : 'text-[#FF5428]'}`}>
                          {asset.changePct >= 0 ? '+' : ''}{asset.changePct.toFixed(2)}%
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Order Ticket + Sparkline */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bento-card p-6 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#0B0B0D]">{selectedAsset.symbol}</h3>
                    <p className="text-xs text-[#6B7280] mt-0.5">{selectedAsset.name} · {selectedAsset.description}</p>
                  </div>
                  <p className="font-mono text-xl font-semibold text-[#0B0B0D] tabular-nums shrink-0">
                    {formatINR(selectedAsset.price, 2)}
                  </p>
                </div>

                <div className="h-[150px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={selectedAsset.history}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#ECF0EE" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={54} />
                      <Tooltip formatter={(v) => formatINR(Number(v), 2)} />
                      <Line type="monotone" dataKey="price" stroke="#845CF6" strokeWidth={2.5} dot={{ r: 3, fill: '#845CF6' }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {paperError && (
                  <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-2xl px-3 py-2">{paperError}</p>
                )}
                {paperSuccess && (
                  <p className="text-xs text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl px-3 py-2">{paperSuccess}</p>
                )}

                <form onSubmit={handleOrder} className="pt-4 border-t border-[#F1F3F5] flex flex-wrap items-end gap-3">
                  <div className="inline-flex p-1 bg-[#F1F3F5] rounded-full">
                    {(['BUY', 'SELL'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setOrderSide(s)}
                        className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                          orderSide === s
                            ? s === 'BUY'
                              ? 'bg-[#0B0B0D] text-white'
                              : 'bg-[#FF5428] text-white'
                            : 'text-[#52525B] hover:text-[#0B0B0D]'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <label className="block w-28">
                    <span className="text-xs text-[#52525B]">Quantity</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={orderQty}
                      onChange={(e) => setOrderQty(e.target.value)}
                      className="paisa-input mt-1 min-h-[38px] py-1.5 font-mono"
                    />
                  </label>
                  <div className="text-xs text-[#6B7280] pb-2 flex-1 min-w-[140px]">
                    Est. Order Value:{' '}
                    <span className="font-mono font-semibold text-[#0B0B0D] tabular-nums">
                      {formatINR(selectedAsset.price * Math.max(0, parseInt(orderQty || '0', 10)), 2)}
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={ordering}
                    className="paisa-btn-primary px-5"
                  >
                    {ordering ? 'Executing…' : `Place ${orderSide} order`}
                  </button>
                </form>
              </div>

              <div className="bento-card p-6">
                <h3 className="font-display text-sm font-semibold text-[#0B0B0D] mb-3">Open Holdings ({positions.length})</h3>
                <div className="divide-y divide-[#F1F3F5]">
                  {positions.map((pos) => {
                    const live = ASSET_MAP.get(pos.symbol)?.price ?? pos.avgPrice;
                    const value = pos.quantity * live;
                    return (
                      <div key={pos.id} className="py-2.5 flex items-center justify-between text-sm">
                        <div>
                          <p className="font-medium text-[#0B0B0D]">{pos.symbol}</p>
                          <p className="text-xs text-[#6B7280]">
                            {pos.quantity} shares · Avg {formatINR(pos.avgPrice, 2)}
                          </p>
                        </div>
                        <p className="font-mono text-sm font-medium text-[#0B0B0D] tabular-nums">{formatINR(value, 2)}</p>
                      </div>
                    );
                  })}
                  {positions.length === 0 && (
                    <p className="py-4 text-xs text-[#6B7280]">No virtual positions yet. Select a stock or ETF to place your first practice order.</p>
                  )}
                </div>

                {trades.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-[#F1F3F5]">
                    <h4 className="text-xs font-semibold text-[#6B7280] mb-2">Recent Practice Orders</h4>
                    <div className="space-y-1.5 text-xs">
                      {trades.slice(0, 5).map((tr) => (
                        <div key={tr.id} className="flex items-center justify-between text-[#52525B]">
                          <span>
                            {tr.side} {tr.quantity} {tr.symbol} @ {formatINR(tr.price, 2)}
                          </span>
                          <span className="font-mono tabular-nums">{formatINR(tr.total, 2)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
