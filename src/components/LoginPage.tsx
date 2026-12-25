import { useState } from 'react';
import { ArrowLeft, Star, X } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';

interface LoginPageProps {
  initialEmail?: string;
  authError: string | null;
  onBack: () => void;
}

export function LoginPage({ initialEmail = '', authError, onBack }: LoginPageProps) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setLocalError(null);
    setInfoNote(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoNote(
      'Passwordless Google Sign-In is enabled for this workspace. Opening Google authentication…',
    );
    await handleGoogleLogin();
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-[100dvh] w-full bg-[#ECEEF0] flex items-stretch sm:items-center justify-center sm:p-5 lg:p-7">
      <div className="w-full min-h-[100dvh] sm:min-h-0 sm:max-w-[600px] lg:max-w-[1320px] lg:h-[min(90dvh,780px)] lg:min-h-[560px] bg-white sm:rounded-[28px] sm:shadow-[0_24px_70px_rgba(15,23,42,0.08)] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Sculptural Visual Panel */}
        <section
          aria-label="Welcome to PaisaIQ"
          className="lg:col-span-7 relative overflow-hidden flex flex-col justify-between min-h-[210px] sm:min-h-[250px] lg:min-h-0"
          style={{
            background:
              'radial-gradient(ellipse 75% 58% at 24% 16%, rgba(186,204,255,0.68), transparent 62%), radial-gradient(ellipse 72% 58% at 82% 84%, rgba(248,225,195,0.72), transparent 60%), linear-gradient(155deg, #E8ECFA 0%, #F4F0FA 48%, #F6EDE0 100%)',
          }}
        >
          {/* Ambient drifting glow orbs */}
          <div className="pointer-events-none absolute -top-8 left-1/4 w-56 h-56 lg:w-72 lg:h-72 rounded-full bg-[#C4B5FD]/35 blur-3xl animate-paisa-orbit" />
          <div className="pointer-events-none absolute -bottom-10 right-1/6 w-48 h-48 lg:w-64 lg:h-64 rounded-full bg-[#FDE68A]/38 blur-3xl" />

          {/* Top Bar inside Visual Panel */}
          <div className="relative z-10 px-5 pt-5 sm:px-7 sm:pt-6 lg:px-8 lg:pt-7 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-base lg:text-lg font-display font-bold tracking-tight text-[#0B0B0D] bg-white/85 backdrop-blur-md px-3.5 py-1.5 rounded-full hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF] whitespace-nowrap shrink-0"
            >
              <span className="w-6 h-6 rounded-full bg-[#0B0B0D] text-white inline-flex items-center justify-center text-xs shrink-0">
                P
              </span>
              <span>PaisaIQ</span>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:inline-flex items-center gap-1.5 bg-white/85 backdrop-blur-md px-3.5 py-1.5 rounded-full text-xs font-medium text-[#0B0B0D] whitespace-nowrap">
                <Star className="w-3.5 h-3.5 text-[#00B67A] fill-[#00B67A] shrink-0" />
                <span>Trusted by students &amp; freshers</span>
              </div>

              {/* Compact close button for mobile/tablet so there is no duplicate top bar */}
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to home"
                className="lg:hidden w-10 h-10 rounded-full bg-white/85 backdrop-blur-md text-[#0B0B0D] flex items-center justify-center hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Middle Artwork Stage — locked ribbon + floating ₹ coin inside a single SVG coordinate space */}
          <div className="relative z-0 flex-1 min-h-[115px] sm:min-h-[150px] lg:min-h-0 flex items-center justify-center px-2">
            <svg
              viewBox="0 0 800 360"
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-full max-h-[150px] sm:max-h-[190px] lg:max-h-[380px] overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="ribbonMain" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#141418" />
                  <stop offset="28%" stopColor="#FFFFFF" />
                  <stop offset="52%" stopColor="#B8C0E6" />
                  <stop offset="76%" stopColor="#FFFFFF" />
                  <stop offset="100%" stopColor="#E6D5F8" />
                </linearGradient>
                <linearGradient id="ribbonEdge" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#7C5CFF" stopOpacity="0.45" />
                  <stop offset="50%" stopColor="#0B0B0D" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.32" />
                </linearGradient>
                <radialGradient id="coinOuter" cx="34%" cy="28%" r="72%">
                  <stop offset="0%" stopColor="#FFF7D0" />
                  <stop offset="40%" stopColor="#F2C96B" />
                  <stop offset="82%" stopColor="#C98E23" />
                  <stop offset="100%" stopColor="#9A6612" />
                </radialGradient>
                <linearGradient id="coinInner" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FBE197" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#B97F17" stopOpacity="0.55" />
                </linearGradient>
                <filter id="coinShadow" x="-40%" y="-40%" width="180%" height="180%">
                  <feDropShadow
                    dx="0"
                    dy="18"
                    stdDeviation="16"
                    floodColor="#785310"
                    floodOpacity="0.26"
                  />
                </filter>
                <filter id="ribbonShadow" x="-10%" y="-20%" width="120%" height="140%">
                  <feDropShadow
                    dx="0"
                    dy="14"
                    stdDeviation="14"
                    floodColor="#4C3A8A"
                    floodOpacity="0.12"
                  />
                </filter>
              </defs>

              {/* Wide sweeping metallic ribbon extending cleanly beyond panel edges */}
              <g filter="url(#ribbonShadow)">
                <path
                  d="M -520 265 C -260 110, -40 315, 180 185 C 340 90, 440 285, 610 175 C 760 78, 980 215, 1320 75 L 1320 135 C 990 278, 770 142, 615 242 C 445 352, 345 158, 185 250 C -35 378, -260 175, -520 328 Z"
                  fill="url(#ribbonMain)"
                  stroke="url(#ribbonEdge)"
                  strokeWidth="1.5"
                />
                <path
                  d="M -520 328 C -260 175, -35 378, 185 250 C 345 158, 445 352, 615 242 C 770 142, 990 278, 1320 135"
                  fill="none"
                  stroke="rgba(255,255,255,0.88)"
                  strokeWidth="2.5"
                />
              </g>

              {/* Grounded elliptical shadow directly beneath the floating coin */}
              <ellipse cx="445" cy="245" rx="48" ry="8" fill="#4C3A8A" fillOpacity="0.12" />

              {/* Sculpted golden ₹ coin floating right above the ribbon trough */}
              <g className="animate-paisa-float">
                <g filter="url(#coinShadow)">
                  <circle
                    cx="445"
                    cy="155"
                    r="62"
                    fill="url(#coinOuter)"
                    stroke="#FBEAB8"
                    strokeWidth="6"
                  />
                  <circle
                    cx="445"
                    cy="155"
                    r="44"
                    fill="url(#coinInner)"
                    stroke="#FFF7D0"
                    strokeOpacity="0.72"
                    strokeWidth="1.5"
                  />
                  <text
                    x="445"
                    y="174"
                    textAnchor="middle"
                    fontSize="58"
                    fontWeight="700"
                    fill="#6E4506"
                    fontFamily="Outfit, Plus Jakarta Sans, system-ui, sans-serif"
                  >
                    ₹
                  </text>
                </g>
              </g>
            </svg>
          </div>

          {/* Bottom Headline inside Visual Panel */}
          <div className="relative z-10 px-5 pb-5 sm:px-7 sm:pb-6 lg:px-8 lg:pb-8 max-w-lg">
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl xl:text-[44px] font-bold tracking-tight leading-[1.12] text-[#0B0B0D]">
              Welcome to PaisaIQ
            </h1>
            <p className="mt-1.5 text-sm sm:text-base lg:text-xl font-normal text-[#3F3F46] leading-snug">
              Manage every rupee in a smarter way
            </p>
          </div>
        </section>

        {/* Right Clean White Login Form */}
        <section
          aria-label="Sign in form"
          className="lg:col-span-5 bg-white flex flex-col justify-between px-5 py-6 sm:px-9 sm:py-7 lg:px-10 lg:py-7 overflow-y-auto"
        >
          {/* Desktop top controls (mobile/tablet uses the close button in the top panel) */}
          <div className="hidden lg:flex items-center justify-between gap-4 shrink-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#52525B] hover:text-[#0B0B0D] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF] rounded-md px-1 py-1"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              aria-label="Close login page"
              className="w-9 h-9 rounded-full bg-[#F3F4F6] text-[#0B0B0D] flex items-center justify-center hover:bg-[#E5E7EB] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="w-full max-w-[360px] mx-auto my-auto py-2 sm:py-4 lg:py-5">
            <h2 className="font-display text-[26px] sm:text-3xl font-bold text-[#0B0B0D] text-center leading-tight">
              Log in
            </h2>
            <p className="mt-1.5 text-xs sm:text-[13px] text-[#52525B] text-center">
              or create your synced PaisaIQ account
            </p>

            {displayError && (
              <div
                role="alert"
                className="mt-4 px-4 py-2.5 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-2xl"
              >
                {displayError}
              </div>
            )}
            {infoNote && !displayError && (
              <div
                role="status"
                className="mt-4 px-4 py-2.5 text-xs text-[#4338CA] bg-[#EEF2FF] border border-[#E0E7FF] rounded-2xl"
              >
                {infoNote}
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="mt-6 space-y-3">
              <div>
                <label htmlFor="login-email" className="sr-only">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  className="w-full min-h-[46px] px-5 py-3 text-sm bg-[#F3F4F6] text-[#0B0B0D] placeholder:text-[#6B7280] rounded-full border border-transparent focus:outline-none focus:border-[#7C5CFF] focus:bg-white transition-colors"
                />
              </div>
              <div>
                <label htmlFor="login-password" className="sr-only">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (optional — Google Sign-In)"
                  className="w-full min-h-[46px] px-5 py-3 text-sm bg-[#F3F4F6] text-[#0B0B0D] placeholder:text-[#6B7280] rounded-full border border-transparent focus:outline-none focus:border-[#7C5CFF] focus:bg-white transition-colors"
                />
              </div>
              <button
                type="submit"
                disabled={signingIn}
                className="w-full min-h-[46px] py-3 px-6 text-sm font-semibold text-white bg-[#0B0B0D] rounded-full hover:bg-[#232329] transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF] focus-visible:ring-offset-2"
              >
                {signingIn ? 'Opening Google Sign-In…' : 'Log in'}
              </button>
            </form>

            <div className="my-4 flex items-center gap-3 text-xs text-[#6B7280]">
              <span className="h-px flex-1 bg-[#E5E7EB]" />
              <span className="whitespace-nowrap">instant access</span>
              <span className="h-px flex-1 bg-[#E5E7EB]" />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={signingIn}
              className="w-full min-h-[46px] py-3 px-5 text-sm font-medium text-[#0B0B0D] bg-white border border-[#D1D5DB] rounded-full hover:bg-[#F9FAFB] transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF] focus-visible:ring-offset-2"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.19 7.21 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.03 14.04A7.16 7.16 0 0 1 4.65 12c0-.71.13-1.4.38-2.04V6.82H1.03A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.03 5.18l4-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.21 0 3.05 2.81 1.03 6.82l4 3.14C6.01 6.94 8.76 4.75 12 4.75z"
                />
              </svg>
              <span className="whitespace-nowrap">Continue with Google</span>
            </button>

            <p className="mt-4 text-center text-[11px] sm:text-xs text-[#6B7280]">
              Protected by Google Sign-In · Synced to PostgreSQL
            </p>
          </div>

          <p className="text-center text-xs text-[#6B7280] pt-4 lg:pt-0 shrink-0">
            PaisaIQ never stores bank passwords or UPI PINs
          </p>
        </section>
      </div>
    </div>
  );
}
