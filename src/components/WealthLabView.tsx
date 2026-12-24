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

const LAB_BANNER = '/src/assets/images/wealth_lab_editorial_1798113991449.jpg';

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
      {/* Banner */}
      <div className="relative h-44 sm:h-52 rounded-2xl overflow-hidden bg-gradient-to-br from-[#064E46] to-[#13695F] border border-[#E2E8E5]">
        <img
          src={LAB_BANNER}
          alt="Ascending stepped teal and smoked glass geometric blocks on limestone"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#062925]/85 via-[#062925]/55 to-transparent" />
        <div className="absolute inset-0 p-6 sm:p-8 flex flex-col justify-end text-white max-w-2xl">
          <p className="text-xs font-medium text-white/80">Interactive calculators &amp; risk-free practice</p>
          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold">Wealth &amp; Planning Lab</h2>
          <p className="mt-1 text-sm text-white/85">
            Model education loans with Section 80E, project step-up SIPs, and practice equity allocation safely.
          </p>
        </div>
      </div>

      {/* Mode tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#E9EFEC] rounded-lg w-fit">
        {[
          { id: 'loan', label: 'Education Loan & 80E' },
          { id: 'sip', label: 'SIP Compounding' },
          { id: 'paper', label: 'Paper Trading Sandbox' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setLabTab(t.id as 'loan' | 'sip' | 'paper')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              labTab === t.id ? 'bg-white text-[#0E221E] shadow-xs' : 'text-[#4D615C] hover:text-[#0E221E]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Education Loan Tab */}
      {labTab === 'loan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#0E221E]">Loan Parameters</h3>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#4D615C]">Loan Principal</span>
                <span className="font-mono font-semibold">{formatINR(loanPrincipal)}</span>
              </div>
              <input type="range" min={100000} max={4000000} step={50000} value={loanPrincipal} onChange={(e) => setLoanPrincipal(Number(e.target.value))} className="w-full accent-[#064E46]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#4D615C]">Interest Rate (p.a.)</span>
                <span className="font-mono font-semibold">{loanRate.toFixed(1)}%</span>
              </div>
              <input type="range" min={6} max={15} step={0.1} value={loanRate} onChange={(e) => setLoanRate(Number(e.target.value))} className="w-full accent-[#064E46]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#4D615C]">Repayment Tenure</span>
                <span className="font-mono font-semibold">{loanTenure} years</span>
              </div>
              <input type="range" min={2} max={15} step={1} value={loanTenure} onChange={(e) => setLoanTenure(Number(e.target.value))} className="w-full accent-[#064E46]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#4D615C]">Moratorium Period</span>
                <span className="font-mono font-semibold">{moratoriumMonths} months</span>
              </div>
              <input type="range" min={0} max={60} step={6} value={moratoriumMonths} onChange={(e) => setMoratoriumMonths(Number(e.target.value))} className="w-full accent-[#064E46]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#4D615C]">Voluntary Study Payment / mo</span>
                <span className="font-mono font-semibold">{formatINR(voluntaryMonthly)}</span>
              </div>
              <input type="range" min={0} max={10000} step={500} value={voluntaryMonthly} onChange={(e) => setVoluntaryMonthly(Number(e.target.value))} className="w-full accent-[#064E46]" />
            </label>
            <label className="flex items-center gap-2 text-xs text-[#4D615C] pt-1">
              <input type="checkbox" checked={simpleMoratorium} onChange={(e) => setSimpleMoratorium(e.target.checked)} className="accent-[#064E46]" />
              Simple interest during moratorium (most Indian PSBs)
            </label>
            <label className="block pt-1">
              <span className="text-xs text-[#4D615C]">Estimated Tax Slab (Old Regime, Sec 80E)</span>
              <select value={taxSlab} onChange={(e) => setTaxSlab(Number(e.target.value))} className="mt-1 w-full px-3 py-1.5 text-xs bg-white border border-[#D4DDD9] rounded-lg">
                <option value={0}>0% (Below slab)</option>
                <option value={5}>5% slab</option>
                <option value={20}>20% slab</option>
                <option value={30}>30% slab</option>
              </select>
            </label>
            <p className="text-[11px] text-[#64748B] leading-relaxed">
              Educational estimate only — verify exact moratorium terms and Section 80E eligibility with your lender or a Chartered Accountant.
            </p>
          </div>

          <div className="lg:col-span-8 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-4">
                <p className="text-xs text-[#64748B]">Monthly EMI</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#064E46] tabular-nums">{formatINR(loanResult.monthlyEmi)}</p>
              </div>
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-4">
                <p className="text-xs text-[#64748B]">Total Interest</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#0E221E] tabular-nums">{formatShortINR(loanResult.totalInterestPaid)}</p>
              </div>
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-4">
                <p className="text-xs text-[#64748B]">Saved via Study Pay</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#16A34A] tabular-nums">{formatShortINR(loanResult.interestSavedByVoluntary)}</p>
              </div>
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-4">
                <p className="text-xs text-[#64748B]">Est. 80E Tax Saved</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#064E46] tabular-nums">{formatShortINR(loanResult.section80ETotalTaxSaved)}</p>
              </div>
            </div>

            <div className="bg-white border border-[#E2E8E5] rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-[#0E221E] mb-4">Annual Principal vs. Interest Repayment</h3>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={loanResult.schedule}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECF0EE" vertical={false} />
                    <XAxis dataKey="year" tickFormatter={(y) => `Yr ${y}`} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => formatShortINR(Number(v))} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v) => formatINR(Number(v))} labelFormatter={(y) => `Repayment Year ${y}`} />
                    <Bar dataKey="principalPaid" name="Principal" stackId="a" fill="#064E46" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="interestPaid" name="Interest" stackId="a" fill="#65C466" radius={[6, 6, 0, 0]} />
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
          <div className="lg:col-span-4 bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-5">
            <h3 className="font-display text-base font-semibold text-[#0E221E]">SIP Settings</h3>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#4D615C]">Monthly SIP Amount</span>
                <span className="font-mono font-semibold">{formatINR(sipMonthly)}</span>
              </div>
              <input type="range" min={500} max={50000} step={500} value={sipMonthly} onChange={(e) => setSipMonthly(Number(e.target.value))} className="w-full accent-[#064E46]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#4D615C]">Expected Return (p.a.)</span>
                <span className="font-mono font-semibold">{sipReturn}%</span>
              </div>
              <input type="range" min={4} max={18} step={0.5} value={sipReturn} onChange={(e) => setSipReturn(Number(e.target.value))} className="w-full accent-[#064E46]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#4D615C]">Time Horizon</span>
                <span className="font-mono font-semibold">{sipYears} years</span>
              </div>
              <input type="range" min={1} max={35} step={1} value={sipYears} onChange={(e) => setSipYears(Number(e.target.value))} className="w-full accent-[#064E46]" />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#4D615C]">Annual Step-Up</span>
                <span className="font-mono font-semibold">{sipStepUp}% / yr</span>
              </div>
              <input type="range" min={0} max={25} step={1} value={sipStepUp} onChange={(e) => setSipStepUp(Number(e.target.value))} className="w-full accent-[#064E46]" />
            </label>
            <p className="text-[11px] text-[#64748B]">
              Illustrative compounding math only. Mutual fund returns fluctuate and are not guaranteed.
            </p>
          </div>

          <div className="lg:col-span-8 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                <p className="text-xs text-[#64748B]">Total Invested</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#0E221E] tabular-nums">{formatShortINR(sipResult.totalInvested)}</p>
              </div>
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                <p className="text-xs text-[#64748B]">Estimated Gain</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#16A34A] tabular-nums">{formatShortINR(sipResult.estimatedGain)}</p>
              </div>
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                <p className="text-xs text-[#64748B]">Projected Corpus</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#064E46] tabular-nums">{formatShortINR(sipResult.estimatedWealth)}</p>
              </div>
            </div>

            <div className="bg-white border border-[#E2E8E5] rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-[#0E221E] mb-4">Wealth Growth Curve</h3>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={sipResult.schedule}>
                    <defs>
                      <linearGradient id="wealthGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#064E46" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#064E46" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECF0EE" vertical={false} />
                    <XAxis dataKey="year" tickFormatter={(y) => `Yr ${y}`} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => formatShortINR(Number(v))} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v) => formatINR(Number(v))} labelFormatter={(y) => `Year ${y}`} />
                    <Area type="monotone" dataKey="wealth" name="Projected Value" stroke="#064E46" strokeWidth={2.5} fill="url(#wealthGrad)" />
                    <Area type="monotone" dataKey="invested" name="Amount Invested" stroke="#65C466" strokeWidth={2} fill="none" />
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
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FAFBFB] border border-[#E2E8E5] rounded-xl px-5 py-3 text-xs text-[#4D615C]">
            <span>
              Educational simulator using <strong>simulated static prices</strong> — not live NSE/BSE market data.
            </span>
            <button
              type="button"
              onClick={handleResetPaper}
              className="inline-flex items-center gap-1.5 font-medium text-[#064E46] hover:underline whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to ₹1,00,000
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-4">
              <p className="text-xs text-[#64748B]">Total Account Value</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[#064E46] tabular-nums">{formatINR(totalAccountValue)}</p>
            </div>
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-4">
              <p className="text-xs text-[#64748B]">Available Virtual Cash</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[#0E221E] tabular-nums">{formatINR(virtualCash)}</p>
            </div>
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-4">
              <p className="text-xs text-[#64748B]">Holdings Value</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[#0E221E] tabular-nums">{formatINR(portfolioValue)}</p>
            </div>
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-4">
              <p className="text-xs text-[#64748B]">Unrealized P&amp;L</p>
              <p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${unrealizedPnl >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                {unrealizedPnl >= 0 ? '+' : '−'}
                {formatINR(Math.abs(unrealizedPnl))}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Ticker List */}
            <div className="lg:col-span-5 bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#EEF2F0]">
                <h3 className="font-display text-sm font-semibold text-[#0E221E]">Simulated Market Watchlist</h3>
              </div>
              <div className="divide-y divide-[#EEF2F0]">
                {SIMULATED_ASSETS.map((asset) => {
                  const active = asset.symbol === selectedSymbol;
                  return (
                    <button
                      key={asset.symbol}
                      type="button"
                      onClick={() => setSelectedSymbol(asset.symbol)}
                      className={`w-full text-left px-5 py-3 flex items-center justify-between gap-3 transition-colors ${
                        active ? 'bg-[#EDF5F3]' : 'hover:bg-[#FAFBFB]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0E221E]">{asset.symbol}</p>
                        <p className="text-xs text-[#64748B] truncate">{asset.name} · {asset.sector}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-medium text-[#0E221E] tabular-nums">
                          {formatINR(asset.price, 2)}
                        </p>
                        <p className={`font-mono text-xs tabular-nums ${asset.changePct >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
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
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#0E221E]">{selectedAsset.symbol}</h3>
                    <p className="text-xs text-[#64748B] mt-0.5">{selectedAsset.name} · {selectedAsset.description}</p>
                  </div>
                  <p className="font-mono text-xl font-semibold text-[#064E46] tabular-nums shrink-0">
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
                      <Line type="monotone" dataKey="price" stroke="#064E46" strokeWidth={2.5} dot={{ r: 3, fill: '#064E46' }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {paperError && (
                  <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">{paperError}</p>
                )}
                {paperSuccess && (
                  <p className="text-xs text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2">{paperSuccess}</p>
                )}

                <form onSubmit={handleOrder} className="pt-3 border-t border-[#EEF2F0] flex flex-wrap items-end gap-3">
                  <div className="inline-flex p-0.5 bg-[#EDF2EF] rounded-md">
                    {(['BUY', 'SELL'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setOrderSide(s)}
                        className={`px-4 py-1.5 text-xs font-semibold rounded transition-colors ${
                          orderSide === s
                            ? s === 'BUY'
                              ? 'bg-[#064E46] text-white'
                              : 'bg-[#DC2626] text-white'
                            : 'text-[#4D615C]'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <label className="block w-28">
                    <span className="text-xs text-[#4D615C]">Quantity</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={orderQty}
                      onChange={(e) => setOrderQty(e.target.value)}
                      className="mt-1 w-full px-3 py-1.5 text-sm font-mono border border-[#D4DDD9] rounded-lg"
                    />
                  </label>
                  <div className="text-xs text-[#64748B] pb-2 flex-1 min-w-[140px]">
                    Est. Order Value:{' '}
                    <span className="font-mono font-semibold text-[#0E221E]">
                      {formatINR(selectedAsset.price * Math.max(0, parseInt(orderQty || '0', 10)), 2)}
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={ordering}
                    className="px-5 py-2 text-xs font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] disabled:opacity-50"
                  >
                    {ordering ? 'Executing...' : `Place ${orderSide} order`}
                  </button>
                </form>
              </div>

              <div className="bg-white border border-[#E2E8E5] rounded-xl p-6">
                <h3 className="font-display text-sm font-semibold text-[#0E221E] mb-3">Open Holdings ({positions.length})</h3>
                <div className="divide-y divide-[#EEF2F0]">
                  {positions.map((pos) => {
                    const live = ASSET_MAP.get(pos.symbol)?.price ?? pos.avgPrice;
                    const value = pos.quantity * live;
                    return (
                      <div key={pos.id} className="py-2.5 flex items-center justify-between text-sm">
                        <div>
                          <p className="font-medium text-[#0E221E]">{pos.symbol}</p>
                          <p className="text-xs text-[#64748B]">
                            {pos.quantity} shares · Avg {formatINR(pos.avgPrice, 2)}
                          </p>
                        </div>
                        <p className="font-mono text-sm font-medium text-[#0E221E] tabular-nums">{formatINR(value, 2)}</p>
                      </div>
                    );
                  })}
                  {positions.length === 0 && (
                    <p className="py-4 text-xs text-[#64748B]">No virtual positions yet. Select a stock or ETF to place your first practice order.</p>
                  )}
                </div>

                {trades.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-[#EEF2F0]">
                    <h4 className="text-xs font-semibold text-[#64748B] mb-2">Recent Practice Orders</h4>
                    <div className="space-y-1.5 text-xs">
                      {trades.slice(0, 5).map((tr) => (
                        <div key={tr.id} className="flex items-center justify-between text-[#4D615C]">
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
