import { useState } from 'react';
import { ArrowRight, BookOpen, Calculator, LineChart, Users, Wallet } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';

interface LandingPageProps {
  authError: string | null;
}

const HERO_IMAGE = '/src/assets/images/hero_landing_finance_1798113990881.jpg';

export function LandingPage({ authError }: LandingPageProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setSigningIn(true);
    setLocalError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed. Please try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#112420] flex flex-col">
      {/* Top Bar Contract: exactly 3 zones */}
      <header className="w-full border-b border-[#E2E8E5] bg-white/90 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="font-display text-xl font-bold tracking-tight text-[#064E46] whitespace-nowrap shrink-0">
            PaisaIQ
          </a>
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#475C57]">
            <a href="#platform" className="hover:text-[#064E46] transition-colors whitespace-nowrap shrink-0">
              Platform
            </a>
            <a href="#coach" className="hover:text-[#064E46] transition-colors whitespace-nowrap shrink-0">
              AI Coach
            </a>
            <a href="#academy" className="hover:text-[#064E46] transition-colors whitespace-nowrap shrink-0">
              Academy
            </a>
            <a href="#wealth-lab" className="hover:text-[#064E46] transition-colors whitespace-nowrap shrink-0">
              Wealth Lab
            </a>
          </nav>
          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="px-4 py-2 text-sm font-medium text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-10 lg:pt-16 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-[#064E46] mb-4">
                Built for Indian students, hostel life, and early careers
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-tight leading-[1.08] text-[#0E221E] max-w-xl">
                Clarity for every rupee you spend, split, and save.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-[#4D615C] leading-relaxed max-w-xl">
                PaisaIQ Web replaces scattered spreadsheets and phone-only trackers with a calm, full-screen finance workspace—complete with CSV statement import, AI receipt scanning, roommate bill splitting, loan planning, and Hindi/Hinglish coaching.
              </p>

              {displayError && (
                <div className="mt-5 px-4 py-3 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg max-w-lg">
                  {displayError}
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <span>{signingIn ? 'Opening Google Sign-In...' : 'Open your workspace'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#platform"
                  className="px-4 py-3 text-sm font-medium text-[#112420] hover:text-[#064E46] transition-colors whitespace-nowrap shrink-0"
                >
                  Explore capabilities
                </a>
              </div>
              <p className="mt-5 text-xs text-[#64748B]">
                Synced securely to PostgreSQL · Google Sign-In · No SMS or UPI PIN permissions ever required
              </p>
            </div>

            <div className="lg:col-span-6 relative min-h-[320px] lg:min-h-[460px] rounded-2xl overflow-hidden bg-gradient-to-br from-[#064E46] to-[#13695F] border border-[#E2E8E5]">
              <img
                src={HERO_IMAGE}
                alt="Sunlit minimalist study desk with laptop, grid notebook, brass pen, and teal bookmark"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center lg:h-full"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#062925]/65 via-transparent to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 text-white">
                <p className="text-xs font-medium text-white/80">PaisaIQ Workspace</p>
                <p className="mt-1 font-display text-xl font-semibold">
                  Intelligent Finance. Limitless Growth.
                </p>
              </div>
            </div>
          </div>

          {/* 4-column summary strip below hero */}
          <div className="mt-10 pt-8 border-t border-[#DCE3DF] grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="font-mono text-2xl font-semibold text-[#064E46] tabular-nums">14</p>
              <p className="mt-1 text-sm text-[#4D615C]">Guided Academy modules with quizzes</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-[#064E46] tabular-nums">₹1,00,000</p>
              <p className="mt-1 text-sm text-[#4D615C]">Virtual capital in Paper Trading Lab</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-[#064E46] tabular-nums">3</p>
              <p className="mt-1 text-sm text-[#4D615C]">AI Coach languages: Hindi, Hinglish, English</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-[#064E46] tabular-nums">Sec 80E</p>
              <p className="mt-1 text-sm text-[#4D615C]">Education loan &amp; moratorium modeling</p>
            </div>
          </div>
        </section>

        {/* Platform Capabilities */}
        <section id="platform" className="max-w-7xl mx-auto px-6 py-14 border-t border-[#DCE3DF]">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#0E221E]">
              Everything in one desktop-ready financial command center
            </h2>
            <p className="mt-3 text-base text-[#4D615C]">
              Built to turn daily mess dues, UPI spends, internship stipends, and shared hostel bills into calm, predictable habits.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <article className="bg-white border border-[#E2E8E5] rounded-xl p-6">
              <Wallet className="w-5 h-5 text-[#064E46]" />
              <h3 className="mt-4 font-display text-lg font-semibold text-[#0E221E]">
                Transactions, CSV Import &amp; Budgets
              </h3>
              <p className="mt-2 text-sm text-[#4D615C] leading-relaxed">
                Import bank statement CSVs with smart merchant categorization, scan paper receipts automatically, and watch category thresholds at 50%, 80%, and 100%.
              </p>
            </article>

            <article id="coach" className="bg-white border border-[#E2E8E5] rounded-xl p-6">
              <LineChart className="w-5 h-5 text-[#064E46]" />
              <h3 className="mt-4 font-display text-lg font-semibold text-[#0E221E]">
                AI Money Coach in Your Language
              </h3>
              <p className="mt-2 text-sm text-[#4D615C] leading-relaxed">
                Ask questions in Hinglish, Hindi, or English and receive sharp, personalized advice grounded directly in your real monthly spending, goals, and subscriptions.
              </p>
            </article>

            <article className="bg-white border border-[#E2E8E5] rounded-xl p-6">
              <Users className="w-5 h-5 text-[#064E46]" />
              <h3 className="mt-4 font-display text-lg font-semibold text-[#0E221E]">
                Hostel &amp; Flatmate Bill Splits
              </h3>
              <p className="mt-2 text-sm text-[#4D615C] leading-relaxed">
                Track shared Wi-Fi, electricity, groceries, and weekend dinners. Instantly see exact net balances and settle individual shares with one click.
              </p>
            </article>

            <article id="academy" className="bg-white border border-[#E2E8E5] rounded-xl p-6">
              <BookOpen className="w-5 h-5 text-[#064E46]" />
              <h3 className="mt-4 font-display text-lg font-semibold text-[#0E221E]">
                14-Module Financial Academy
              </h3>
              <p className="mt-2 text-sm text-[#4D615C] leading-relaxed">
                Master 50/30/20 budgeting, emergency funds, index SIPs, CIBIL scores, scam prevention, education loans, and filing your first ITR with saved quiz scores.
              </p>
            </article>

            <article id="wealth-lab" className="bg-white border border-[#E2E8E5] rounded-xl p-6">
              <Calculator className="w-5 h-5 text-[#064E46]" />
              <h3 className="mt-4 font-display text-lg font-semibold text-[#0E221E]">
                Loan, Moratorium &amp; SIP Lab
              </h3>
              <p className="mt-2 text-sm text-[#4D615C] leading-relaxed">
                Compare simple vs. compound moratorium interest, model voluntary college payments, estimate Section 80E deductions, and project step-up SIP compounding.
              </p>
            </article>

            <article className="bg-white border border-[#E2E8E5] rounded-xl p-6">
              <LineChart className="w-5 h-5 text-[#064E46]" />
              <h3 className="mt-4 font-display text-lg font-semibold text-[#0E221E]">
                Paper Trading Sandbox
              </h3>
              <p className="mt-2 text-sm text-[#4D615C] leading-relaxed">
                Practice equity and ETF allocation using ₹1,00,000 virtual capital and simulated educational Indian market prices before risking real money.
              </p>
            </article>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#DCE3DF] bg-white">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <span>PaisaIQ Web · Educational personal finance &amp; budgeting workspace</span>
          <span>Never asks for UPI PINs, OTPs, or banking passwords</span>
        </div>
      </footer>
    </div>
  );
}
