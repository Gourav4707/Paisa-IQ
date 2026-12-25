import { useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  PiggyBank,
  Star,
  TrendingUp,
} from 'lucide-react';

interface LandingPageProps {
  onGoToLogin: (prefillEmail?: string) => void;
}

const TESTIMONIALS = [
  {
    name: 'Aarav Mehta',
    role: 'B.Tech Final Year · NIT Surathkal',
    initials: 'AM',
    quote:
      'PaisaIQ made me realize my monthly pocket money is simply a tool to build freedom early. Splitting hostel bills and tracking UPI leaks became effortless.',
  },
  {
    name: 'Ananya Sharma',
    role: 'Software Engineer · Bengaluru',
    initials: 'AS',
    quote:
      'The Education Loan estimator showed me how paying ₹2,000 a month during final year saved over ₹65,000 in compounding interest.',
  },
  {
    name: 'Rohan Kulkarni',
    role: 'MBA Student · Pune',
    initials: 'RK',
    quote:
      'Asking the Hinglish AI Coach about my Swiggy spends feels like talking to a sharp senior who actually knows every rupee in my account.',
  },
];

type TourTab = 'dashboard' | 'coach' | 'splits' | 'loan';

const TOUR_TABS: { id: TourTab; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard Bento' },
  { id: 'coach', label: 'AI Coach' },
  { id: 'splits', label: 'Hostel Splits' },
  { id: 'loan', label: 'Loan & SIP Lab' },
];

export function LandingPage({ onGoToLogin }: LandingPageProps) {
  const [email, setEmail] = useState('');
  const [activeTestimonial, setActiveTestimonial] = useState(0);
  const [tourTab, setTourTab] = useState<TourTab>('dashboard');

  const currentStory = TESTIMONIALS[activeTestimonial];

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGoToLogin(email.trim());
  };

  return (
    <div className="min-h-screen bg-white text-[#0B0B0D] flex flex-col">
      {/* Top Bar */}
      <header className="w-full sticky top-0 z-30 bg-[#F4F1FF]/85 backdrop-blur-md border-b border-[#E5E0F8]/70">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span className="w-8 h-8 rounded-xl bg-[#0B0B0D] text-white inline-flex items-center justify-center font-display font-bold text-sm">
              P
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-[#0B0B0D]">
              PaisaIQ
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#52525B]">
            <a href="#how" className="hover:text-[#0B0B0D] transition-colors whitespace-nowrap shrink-0">
              How it works
            </a>
            <a href="#why" className="hover:text-[#0B0B0D] transition-colors whitespace-nowrap shrink-0">
              Why PaisaIQ
            </a>
            <a href="#stories" className="hover:text-[#0B0B0D] transition-colors whitespace-nowrap shrink-0">
              Stories
            </a>
            <a href="#reel" className="hover:text-[#0B0B0D] transition-colors whitespace-nowrap shrink-0">
              Product tour
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onGoToLogin()}
            className="px-5 py-2 text-sm font-medium text-white bg-[#0B0B0D] rounded-full hover:bg-[#232329] transition-colors whitespace-nowrap shrink-0"
          >
            Log in
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Video 1 Inspired Hero Section */}
        <section className="bg-lavender-aurora pt-14 pb-20 lg:pt-20 lg:pb-24 overflow-hidden">
          <div className="max-w-6xl mx-auto px-6 text-center">
            <button
              type="button"
              onClick={() => onGoToLogin()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#7C5CFF] rounded-full hover:bg-[#6B47F5] transition-colors"
            >
              <span>No SMS permission required</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <h1 className="mt-6 font-display text-4xl sm:text-6xl lg:text-[64px] font-bold tracking-tight leading-[1.06] text-[#0B0B0D] max-w-3xl mx-auto">
              Turn calculation into confidence
            </h1>
            <p className="mt-4 text-base sm:text-lg text-[#52525B] max-w-xl mx-auto">
              Budget pocket money, split hostel bills, scan receipts with AI, and plan education loans in one calm web workspace.
            </p>

            {/* Centered pill input + black button matching Video 1 */}
            <form
              onSubmit={handleHeroSubmit}
              className="mt-8 max-w-md mx-auto flex items-center bg-white border border-[#E4E1F0] rounded-full p-1.5 shadow-[0_12px_36px_rgba(124,92,255,0.12)]"
            >
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                aria-label="Email address"
                className="flex-1 min-w-0 min-h-[44px] px-4 py-2 text-sm bg-transparent text-[#0B0B0D] placeholder:text-[#6B7280] focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0B0B0D] rounded-full hover:bg-[#232329] transition-colors whitespace-nowrap shrink-0"
              >
                Start free
              </button>
            </form>

            {/* Framed Interactive Preview Window matching Video 1 hero frame */}
            <div className="mt-12 max-w-5xl mx-auto rounded-[28px] bg-[#0B0B0D] p-2.5 sm:p-3.5 shadow-[0_30px_80px_rgba(15,23,42,0.14)]">
              <div className="rounded-[20px] bg-[#F4F5F7] p-5 sm:p-7 text-left">
                <div className="flex items-center justify-between gap-4 pb-5">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-full bg-[#0B0B0D] text-white inline-flex items-center justify-center text-xs font-bold">
                      P
                    </span>
                    <span className="hidden sm:inline-flex items-center gap-1 bg-white px-2 py-1 rounded-full text-xs font-medium text-[#52525B]">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#0B0B0D] text-white">Dashboard</span>
                      <span className="px-2.5 py-0.5">Budgets</span>
                      <span className="px-2.5 py-0.5">Academy</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onGoToLogin()}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0B0B0D] rounded-full"
                  >
                    + Add expense
                  </button>
                </div>

                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B0B0D]">
                  Good morning, Aarav!
                </h2>

                <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
                  {/* Account Card */}
                  <div className="md:col-span-4 bg-white rounded-2xl p-4 shadow-xs">
                    <p className="text-xs font-medium text-[#6B7280]">My accounts</p>
                    <div className="mt-3 rounded-xl bg-gradient-to-br from-[#7C5CFF] to-[#9E84FF] p-4 text-white">
                      <p className="text-[11px] opacity-80">Savings &amp; UPI</p>
                      <p className="mt-4 font-mono text-xl font-semibold tabular-nums">₹24,800</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-[#52525B]">
                      <span>Net worth</span>
                      <span className="font-mono font-semibold text-[#0B0B0D] tabular-nums">₹53,300</span>
                    </div>
                  </div>

                  {/* Spending Plan */}
                  <div className="md:col-span-4 bg-white rounded-2xl p-4 shadow-xs flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-medium text-[#6B7280]">Monthly spending plan</p>
                      <p className="mt-2 font-mono text-3xl font-bold text-[#0B0B0D] tabular-nums">
                        ₹14.2k
                      </p>
                    </div>
                    <div className="mt-6 grid grid-cols-3 gap-2 items-end h-20">
                      <div className="h-10 rounded-lg bg-[#E5E7EB]" />
                      <div className="h-16 rounded-lg bg-hatch-violet" />
                      <div className="h-12 rounded-lg bg-[#0B0B0D]" />
                    </div>
                  </div>

                  {/* Donut Ring */}
                  <div className="md:col-span-4 bg-white rounded-2xl p-4 shadow-xs flex flex-col items-center justify-center">
                    <div className="relative w-32 h-32">
                      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                        <circle cx="60" cy="60" r="44" fill="none" stroke="#EEF0F3" strokeWidth="14" />
                        <circle cx="60" cy="60" r="44" fill="none" stroke="#FF5428" strokeWidth="14" strokeDasharray="96 276" strokeLinecap="round" />
                        <circle cx="60" cy="60" r="44" fill="none" stroke="#F9C823" strokeWidth="14" strokeDasharray="74 276" strokeDashoffset="-104" strokeLinecap="round" />
                        <circle cx="60" cy="60" r="44" fill="none" stroke="#7C5CFF" strokeWidth="14" strokeDasharray="60 276" strokeDashoffset="-186" strokeLinecap="round" />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="font-mono text-base font-bold text-[#0B0B0D] tabular-nums">₹7,729</span>
                        <span className="text-[10px] text-[#6B7280]">spent</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How PaisaIQ Works Section matching Video 1 floating collage */}
        <section id="how" className="max-w-6xl mx-auto px-6 py-20 text-center">
          <p className="inline-flex items-center px-3.5 py-1 text-xs font-medium text-[#52525B] bg-[#F4F5F7] rounded-full">
            How it works
          </p>
          <h2 className="mt-4 font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0B0B0D]">
            How PaisaIQ works
          </h2>
          <p className="mt-3 text-base text-[#6B7280]">
            PaisaIQ helps students ditch money stress. You’re next.
          </p>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
            {/* Income Violet Card */}
            <div className="space-y-4">
              <div className="rounded-3xl bg-gradient-to-br from-[#7C5CFF] to-[#987CFF] p-6 text-left text-white shadow-[0_18px_40px_rgba(124,92,255,0.25)]">
                <p className="text-xs opacity-80">Monthly Income · Past 30 days</p>
                <p className="mt-3 font-mono text-3xl font-bold tabular-nums">₹22,500</p>
                <div className="mt-5 h-10 flex items-end gap-1.5">
                  {[35, 52, 46, 68, 60, 88, 95].map((h, i) => (
                    <span
                      key={i}
                      className="flex-1 bg-white/40 rounded-t-sm"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>

              <div className="rounded-3xl bg-white border border-[#ECEEF0] p-5 text-left shadow-sm">
                <p className="text-xs text-[#6B7280]">Split Balance Settled</p>
                <p className="mt-1 font-mono text-2xl font-bold text-[#0B0B0D] tabular-nums">₹4,682</p>
                <p className="mt-2 text-xs text-[#00A86B]">+12.4% faster roommate settlements</p>
              </div>
            </div>

            {/* Growth Centerpiece Card */}
            <div className="rounded-3xl bg-white border border-[#ECEEF0] p-7 text-left shadow-[0_24px_60px_rgba(15,23,42,0.08)]">
              <p className="text-sm font-medium text-[#52525B]">Financial growth</p>
              <p className="mt-2 font-mono text-5xl font-bold text-[#0B0B0D] tabular-nums">+18%</p>
              <p className="mt-2 text-xs text-[#6B7280]">Average monthly savings rate after 30 days</p>

              <div className="mt-8 grid grid-cols-2 gap-3 items-end h-36">
                <div className="h-28 rounded-2xl bg-hatch-violet" />
                <div className="h-36 rounded-2xl bg-[#0B0B0D]" />
              </div>
            </div>

            {/* Profile & Account Switcher Card */}
            <div className="space-y-4">
              <div className="rounded-3xl bg-white border border-[#ECEEF0] overflow-hidden text-left shadow-sm">
                <div className="bg-[#0B0B0D] text-white px-5 py-3 flex items-center justify-between text-xs font-medium">
                  <span>My profile</span>
                  <span className="opacity-70">PostgreSQL Sync</span>
                </div>
                <div className="p-5 space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#0B0B0D]">AI Coach</span>
                    <span className="text-xs text-[#7C5CFF] font-medium">Hinglish</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#0B0B0D]">Loan Estimator</span>
                    <span className="text-xs text-[#6B7280]">Sec 80E</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#0B0B0D]">Academy Progress</span>
                    <span className="text-xs text-[#00A86B] font-medium">14 Modules</span>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl bg-white border border-[#ECEEF0] p-5 text-left shadow-sm">
                <p className="text-xs text-[#6B7280]">Paper Trading Capital</p>
                <p className="mt-1 font-mono text-2xl font-bold text-[#0B0B0D] tabular-nums">₹1,00,000</p>
                <p className="mt-1 text-xs text-[#6B7280]">Risk-free practice portfolio</p>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive PaisaIQ Live Tour (zero embedded third-party video) */}
        <section id="reel" className="max-w-6xl mx-auto px-6 pb-16">
          <div className="rounded-[32px] bg-[#F5F3FF] border border-[#E6E0FF] p-6 sm:p-10">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-7">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0B0B0D]">
                  Explore every module live
                </h2>
                <p className="text-sm text-[#52525B] mt-1">
                  Switch views below to preview what opens right after sign-in.
                </p>
              </div>
              <div className="inline-flex flex-wrap items-center gap-1 bg-white p-1.5 rounded-full shadow-xs w-fit">
                {TOUR_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTourTab(t.id)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
                      tourTab === t.id
                        ? 'bg-[#0B0B0D] text-white'
                        : 'text-[#52525B] hover:text-[#0B0B0D]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {tourTab === 'dashboard' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="bg-white rounded-3xl p-6 shadow-xs flex flex-col justify-between">
                  <p className="text-xs font-medium text-[#6B7280]">Cashflow conversion</p>
                  <div className="mt-5 grid grid-cols-4 gap-2.5 items-end h-32">
                    <div className="h-16 rounded-xl bg-[#00D084]" />
                    <div className="h-28 rounded-xl bg-hatch-violet" />
                    <div className="h-14 rounded-xl bg-[#FF5428]" />
                    <div className="h-20 rounded-xl bg-[#F9C823]" />
                  </div>
                </div>
                <div className="bg-white rounded-3xl p-6 shadow-xs space-y-3.5">
                  <p className="text-xs font-medium text-[#6B7280]">Category performance</p>
                  <div className="h-7 rounded-lg bg-[#F9C823] flex items-center justify-end px-3 font-mono text-[11px] font-semibold text-[#0B0B0D]">₹4,200</div>
                  <div className="h-7 w-4/5 rounded-lg bg-[#FF5428] flex items-center justify-end px-3 font-mono text-[11px] font-semibold text-white">₹2,150</div>
                  <div className="h-7 w-3/5 rounded-lg bg-hatch-violet flex items-center justify-end px-3 font-mono text-[11px] font-semibold text-white">₹1,340</div>
                </div>
                <div className="bg-white rounded-3xl p-6 shadow-xs flex flex-col justify-between">
                  <p className="text-xs font-medium text-[#6B7280]">Monthly activity</p>
                  <div className="mt-4 flex items-center justify-around h-28 relative">
                    <div className="absolute left-0 right-0 top-1/2 border-t-2 border-dashed border-[#E5E7EB]" />
                    <div className="w-8 h-20 rounded-xl bg-[#00D084] z-10 -translate-y-3" />
                    <div className="w-8 h-24 rounded-xl bg-hatch-violet z-10 -translate-y-2" />
                    <div className="w-8 h-16 rounded-xl bg-[#54B6FF] z-10 -translate-y-4" />
                  </div>
                </div>
              </div>
            )}

            {tourTab === 'coach' && (
              <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-3xl mx-auto space-y-4 shadow-xs">
                <div className="flex justify-end">
                  <div className="bg-[#0B0B0D] text-white text-sm px-4 py-2.5 rounded-2xl max-w-md">
                    Mera is mahine Swiggy pe kitna spend hua aur kahan save karoon?
                  </div>
                </div>
                <div className="flex justify-start">
                  <div className="bg-[#F4F1FF] text-[#0B0B0D] text-sm px-5 py-3.5 rounded-2xl max-w-lg leading-relaxed">
                    Is mahine Food &amp; Dining mein aapne <strong>₹1,290</strong> spend kiye hain (52% of your ₹2,500 limit). Weekly late-night orders 2 baar skip karne se mahine mein ~₹700 seedha aapke Emergency Buffer goal mein ja sakta hai.
                  </div>
                </div>
              </div>
            )}

            {tourTab === 'splits' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-white rounded-3xl p-6 shadow-xs space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-display font-semibold text-[#0B0B0D]">Room 304 Wi-Fi &amp; Power</p>
                      <p className="text-xs text-[#6B7280]">Paid by You · 3 roommates</p>
                    </div>
                    <span className="font-mono font-bold text-[#0B0B0D]">₹1,800</span>
                  </div>
                  <div className="pt-2 border-t border-[#F1F3F5] flex justify-between text-xs">
                    <span className="text-[#52525B]">Rohan · ₹600</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#F4F1FF] text-[#7C5CFF] font-medium">Pending</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[#6B7280] line-through">Kabir · ₹600</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#F0FDF4] text-[#00A86B] font-medium">Settled</span>
                  </div>
                </div>
                <div className="bg-white rounded-3xl p-6 shadow-xs flex flex-col justify-center">
                  <p className="text-xs text-[#6B7280]">Net roommate balance</p>
                  <p className="mt-2 font-mono text-4xl font-bold text-[#00A86B] tabular-nums">+₹180</p>
                  <p className="mt-1 text-xs text-[#6B7280]">Auto-calculated across every shared hostel bill</p>
                </div>
              </div>
            )}

            {tourTab === 'loan' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div className="bg-white rounded-3xl p-6 shadow-xs">
                  <p className="text-xs text-[#6B7280]">Est. Monthly EMI</p>
                  <p className="mt-2 font-mono text-3xl font-bold text-[#0B0B0D] tabular-nums">₹11,480</p>
                  <p className="mt-1 text-xs text-[#6B7280]">₹6L loan · 9.2% · 7 yrs</p>
                </div>
                <div className="bg-white rounded-3xl p-6 shadow-xs">
                  <p className="text-xs text-[#6B7280]">Saved via study pay</p>
                  <p className="mt-2 font-mono text-3xl font-bold text-[#00A86B] tabular-nums">₹42.6k</p>
                  <p className="mt-1 text-xs text-[#6B7280]">Paying ₹1,500/mo in college</p>
                </div>
                <div className="bg-white rounded-3xl p-6 shadow-xs">
                  <p className="text-xs text-[#6B7280]">Section 80E estimate</p>
                  <p className="mt-2 font-mono text-3xl font-bold text-[#7C5CFF] tabular-nums">₹49.8k</p>
                  <p className="mt-1 text-xs text-[#6B7280]">Illustrative 20% old regime</p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Why Choose Us 3-column bento matching Video 1 */}
        <section id="why" className="max-w-6xl mx-auto px-6 py-16">
          <div className="text-center">
            <p className="inline-flex items-center px-3.5 py-1 text-xs font-medium text-[#52525B] bg-[#F4F5F7] rounded-full">
              Recognition
            </p>
            <h2 className="mt-4 font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0B0B0D]">
              Why students choose us
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
            <article className="bento-card-interactive rounded-3xl bg-[#F7F7F9] p-7 border border-[#ECEEF0] flex flex-col justify-between">
              <div>
                <TrendingUp className="w-5 h-5 text-[#0B0B0D]" />
                <h3 className="mt-4 font-display text-xl font-bold text-[#0B0B0D]">Wealth boost</h3>
                <p className="mt-2 text-sm text-[#52525B] leading-relaxed">
                  Track pocket money, stipends, and SIP growth in one crisp view so your balance grows every semester.
                </p>
              </div>
              <div className="mt-6 rounded-2xl bg-gradient-to-br from-[#7C5CFF] to-[#987CFF] p-4 text-white">
                <p className="text-xs opacity-85">SIP Corpus · 10 yrs</p>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums">₹5.6L</p>
              </div>
            </article>

            <article className="bento-card-interactive rounded-3xl bg-[#F7F7F9] p-7 border border-[#ECEEF0] flex flex-col justify-between">
              <div>
                <PiggyBank className="w-5 h-5 text-[#0B0B0D]" />
                <h3 className="mt-4 font-display text-xl font-bold text-[#0B0B0D]">Savings and habits</h3>
                <p className="mt-2 text-sm text-[#52525B] leading-relaxed">
                  Visual category limits alert you at 80% and 100% before late-night orders derail your month.
                </p>
              </div>
              <div className="mt-6 rounded-2xl bg-white p-4 border border-[#ECEEF0] space-y-2.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#52525B]">Food &amp; Dining</span>
                  <span className="font-mono font-semibold tabular-nums">₹1.2k</span>
                </div>
                <div className="h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                  <div className="h-full w-3/4 rounded-full bg-[#FF5428]" />
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#52525B]">Emergency Goal</span>
                  <span className="font-mono font-semibold tabular-nums">₹6.5k</span>
                </div>
                <div className="h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                  <div className="h-full w-2/3 rounded-full bg-[#00D084]" />
                </div>
              </div>
            </article>

            <article className="bento-card-interactive rounded-3xl bg-[#F7F7F9] p-7 border border-[#ECEEF0] flex flex-col justify-between">
              <div>
                <Lightbulb className="w-5 h-5 text-[#0B0B0D]" />
                <h3 className="mt-4 font-display text-xl font-bold text-[#0B0B0D]">PaisaIQ effect</h3>
                <p className="mt-2 text-sm text-[#52525B] leading-relaxed">
                  Pair real AI coaching in Hindi, Hinglish, or English with 14 bite-sized financial literacy modules.
                </p>
              </div>
              <div className="mt-6 rounded-2xl bg-white p-4 border border-[#ECEEF0]">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-[#0B0B0D]">Net Worth</span>
                  <span className="font-mono font-bold text-[#00A86B] tabular-nums">₹53,300</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 items-end h-10">
                  <div className="h-5 rounded bg-[#F9C823]" />
                  <div className="h-7 rounded bg-[#54B6FF]" />
                  <div className="h-10 rounded bg-hatch-violet" />
                  <div className="h-8 rounded bg-[#00D084]" />
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* Testimonials Carousel matching Video 1 */}
        <section id="stories" className="max-w-4xl mx-auto px-6 py-16 text-center">
          <p className="inline-flex items-center px-3.5 py-1 text-xs font-medium text-[#52525B] bg-[#F4F5F7] rounded-full">
            Real experiences
          </p>
          <h2 className="mt-4 font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0B0B0D]">
            Stories from our users
          </h2>

          <div className="mt-10 relative">
            <div className="max-w-md mx-auto rounded-3xl bg-white border border-[#ECEEF0] p-8 shadow-[0_20px_50px_rgba(15,23,42,0.06)]">
              <div className="w-14 h-14 mx-auto rounded-full bg-gradient-to-br from-[#7C5CFF] to-[#0B0B0D] text-white flex items-center justify-center font-display font-bold text-lg">
                {currentStory.initials}
              </div>
              <p className="mt-4 font-display text-lg font-semibold text-[#0B0B0D]">{currentStory.name}</p>
              <p className="text-xs text-[#6B7280]">{currentStory.role}</p>

              <div className="mt-3 flex items-center justify-center gap-1 text-[#F59E0B]">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star key={s} className="w-4 h-4 fill-current" />
                ))}
                <span className="ml-1 text-xs font-semibold text-[#0B0B0D]">5.0</span>
              </div>

              <p className="mt-4 text-sm text-[#3F3F46] leading-relaxed">
                “{currentStory.quote}”
              </p>
            </div>

            <div className="mt-6 flex items-center justify-center gap-4">
              <button
                type="button"
                aria-label="Previous story"
                onClick={() => setActiveTestimonial((i) => (i - 1 + TESTIMONIALS.length) % TESTIMONIALS.length)}
                className="w-9 h-9 rounded-full border border-[#E5E7EB] flex items-center justify-center hover:bg-[#F4F5F7]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1.5">
                {TESTIMONIALS.map((t, idx) => (
                  <button
                    key={t.name}
                    type="button"
                    aria-label={`View story by ${t.name}`}
                    onClick={() => setActiveTestimonial(idx)}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === activeTestimonial ? 'w-7 bg-[#7C5CFF]' : 'w-2 bg-[#D1D5DB]'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                aria-label="Next story"
                onClick={() => setActiveTestimonial((i) => (i + 1) % TESTIMONIALS.length)}
                className="w-9 h-9 rounded-full border border-[#E5E7EB] flex items-center justify-center hover:bg-[#F4F5F7]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* Closing Lavender Banner matching Video 1 */}
        <section className="max-w-6xl mx-auto px-6 pb-20">
          <div className="rounded-[32px] bg-gradient-to-br from-[#EDE9FE] via-[#F4F1FF] to-[#DDD6FE] px-6 py-16 text-center relative overflow-hidden">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#7C5CFF] text-white flex items-center justify-center font-display font-bold text-xl shadow-lg shadow-[#7C5CFF]/30">
              P
            </div>
            <h2 className="mt-5 font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0B0B0D]">
              Your money, your choice. PaisaIQ
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#52525B] max-w-md mx-auto">
              Start free with Google Sign-In and organize every rupee across web and mobile.
            </p>
            <button
              type="button"
              onClick={() => onGoToLogin()}
              className="mt-7 px-7 py-3 text-sm font-semibold text-white bg-[#0B0B0D] rounded-full hover:bg-[#232329] transition-colors"
            >
              Open PaisaIQ workspace
            </button>
          </div>
        </section>
      </main>

      {/* Lavender Fade Footer */}
      <footer className="bg-lavender-footer pt-12 pb-8 overflow-hidden">
        <div className="max-w-6xl mx-auto px-6">
          <div className="flex flex-wrap items-center justify-center gap-8 text-sm font-medium text-[#52525B]">
            <a href="#top" className="hover:text-[#0B0B0D]">Overview</a>
            <a href="#how" className="hover:text-[#0B0B0D]">Features</a>
            <a href="#why" className="hover:text-[#0B0B0D]">Academy</a>
            <a href="#stories" className="hover:text-[#0B0B0D]">Stories</a>
            <button type="button" onClick={() => onGoToLogin()} className="hover:text-[#0B0B0D]">
              Log in
            </button>
          </div>

          <p className="mt-10 font-display text-[clamp(3.75rem,17vw,10.5rem)] font-bold tracking-tighter leading-none text-white/90 text-center select-none">
            paisaiq
          </p>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#52525B]">
            <span>© {new Date().getFullYear()} PaisaIQ Web · Educational personal finance workspace</span>
            <span>Never asks for UPI PINs, OTPs, or banking passwords</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
