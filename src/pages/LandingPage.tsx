import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  FileCheck2,
  Lock,
  Mail,
  Menu,
  Phone,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark.tsx';
import { AndroidDownloadButton } from '../components/AndroidDownloadButton.tsx';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';
import { formatNaira } from '../lib/api.ts';
import type { VerificationServiceItem } from '../lib/types.ts';


const AdvancedVerificationArtwork: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 220 180" role="img" aria-label="Advanced identity verification illustration" className={className} xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="av-card" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFFFFF"/><stop offset="1" stopColor="#DCEFE5"/></linearGradient>
      <linearGradient id="av-shield" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#20C987"/><stop offset="1" stopColor="#087344"/></linearGradient>
      <linearGradient id="av-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#B9F5DB" stopOpacity=".95"/><stop offset="1" stopColor="#159A68" stopOpacity=".78"/></linearGradient>
      <linearGradient id="av-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F8FFFB"/><stop offset="1" stopColor="#A8CDB8"/></linearGradient>
      <filter id="av-shadow" x="-30%" y="-30%" width="170%" height="180%"><feGaussianBlur in="SourceAlpha" stdDeviation="5"/><feOffset dy="7"/><feComponentTransfer><feFuncA type="linear" slope=".22"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <ellipse cx="108" cy="157" rx="78" ry="12" fill="#0B3D27" opacity=".12"/>
    <g filter="url(#av-shadow)" transform="rotate(-7 100 90)">
      <rect x="35" y="22" width="112" height="132" rx="12" fill="#0B3D27" opacity=".12"/>
      <rect x="30" y="16" width="112" height="132" rx="12" fill="url(#av-card)" stroke="#B7D8C5" strokeWidth="1.5"/>
      <rect x="43" y="31" width="39" height="45" rx="7" fill="#D2EBDD"/>
      <circle cx="62.5" cy="46" r="9" fill="#75B894"/>
      <path d="M48 68c2-9 27-9 29 0" fill="#75B894"/>
      <rect x="91" y="35" width="36" height="5" rx="2.5" fill="#438B67"/>
      <rect x="91" y="46" width="29" height="4" rx="2" fill="#A4CBB3"/>
      <rect x="91" y="56" width="33" height="4" rx="2" fill="#A4CBB3"/>
      <rect x="43" y="88" width="82" height="5" rx="2.5" fill="#9FC7AE"/>
      <rect x="43" y="101" width="72" height="5" rx="2.5" fill="#C1DCCB"/>
      <rect x="43" y="114" width="78" height="5" rx="2.5" fill="#C1DCCB"/>
      <rect x="43" y="128" width="40" height="7" rx="3.5" fill="#0E8B57" opacity=".85"/>
    </g>
    <g filter="url(#av-shadow)">
      <path d="M151 25l34 13v28c0 27-17 43-34 52-17-9-34-25-34-52V38l34-13z" fill="url(#av-shield)" stroke="#E9FFF3" strokeWidth="3"/>
      <path d="M136 64l11 11 22-25" fill="none" stroke="#FFFFFF" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
    <g filter="url(#av-shadow)" transform="rotate(-13 157 112)">
      <circle cx="153" cy="111" r="27" fill="url(#av-metal)" stroke="#FFFFFF" strokeWidth="4"/>
      <circle cx="153" cy="111" r="19" fill="url(#av-glass)" stroke="#0B8150" strokeWidth="2"/>
      <path d="M167 132l20 21" stroke="#0B6540" strokeWidth="12" strokeLinecap="round"/>
      <path d="M166 130l20 21" stroke="#DDF7E9" strokeWidth="5" strokeLinecap="round"/>
      <path d="M143 104c4-6 11-9 17-7" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity=".8"/>
    </g>
    <circle cx="27" cy="44" r="4" fill="#1CB978"/><circle cx="194" cy="77" r="3" fill="#73D8A9"/><path d="M24 119l7-7m-7 0l7 7" stroke="#68B98D" strokeWidth="2" strokeLinecap="round"/>
  </svg>
);

interface LandingPageProps {
  services: VerificationServiceItem[];
  isMockMode: boolean;
  onNavigateAuth: (mode: 'login' | 'register' | 'claim-admin') => void;
  canClaimInitialAdmin: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  onOpenDashboard: () => void;
}

const INSTANT_LOOKUP_GROUPS = [
  {
    title: 'TIN & Tax',
    services: [
      ['TIN Verification', 'tin'], ['TIN by NIN', 'tin_by_nin'], ['TIN by Phone', 'tin_by_phone'],
      ['TIN by CAC Number', 'tin_by_cac'], ['Tax Clearance Certificate (TCC)', 'tcc'], ['Business Tax Verification', 'business_tax'],
    ],
  },
  {
    title: 'CAC Company Checks',
    services: [['CAC Basic', 'cac_basic'], ['CAC Advanced', 'cac_advance'], ['CAC Premium', 'cac_premium']],
  },
  {
    title: 'Identity Documents',
    services: [
      ['SCUML Verification', 'scuml'], ['Voter’s Card Verification', 'voters_card'],
      ['Driver’s Licence Verification', 'drivers_license'], ['International Passport Verification', 'passport'],
    ],
  },
  {
    title: 'Vehicle Checks',
    services: [['Vehicle Plate Number', 'plate_number'], ['Advanced Plate Number', 'plate_advance'], ['VIN / Chassis Verification', 'vin_chassis']],
  },
  {
    title: 'Banking Checks',
    services: [
      ['Bank Account Verification', 'bank_account'], ['Bank Account Name Match', 'bank_account_match'],
    ],
  },
  {
    title: 'Utility Checks',
    services: [['Electricity Meter Address', 'meter_address']],
  },
] as const;

const FAQS = [
  {
    q: 'Are full NIN or BVN numbers stored in your database?',
    a: 'No. Every identifier is masked immediately (for example *******4821) and replaced with a keyed cryptographic hash for duplicate checks. Application and API logs automatically redact 11-digit numbers and credentials.',
  },
  {
    q: 'How does wallet funding work?',
    a: 'Customers fund their NGN wallet directly through Paystack. Wallet credit is applied only after Paystack transaction verification or a signed server-side webhook confirms the exact payment inside a locked database transaction.',
  },
  {
    q: 'What happens if a verification fails or times out?',
    a: 'If the identity provider returns a confirmed failure, the verification charge is refunded automatically to your wallet with a unique reference. If a network timeout leaves the result unknown, the request pauses for status reconciliation so you are never double-charged.',
  },
  {
    q: 'Can I use the same account on Android and desktop?',
    a: 'Yes. The web platform is an installable Progressive Web App (PWA) and shares the exact same Express/PostgreSQL backend, authentication, wallet balance, and receipt history with the Capacitor Android application.',
  },
  {
    q: 'Is my identity provider API key exposed to browsers or the APK?',
    a: 'Never. All verification services route through a single backend integration module reading encrypted credentials from server environment variables or the protected admin configuration table.',
  },
];

const HOW_STEPS = [
  {
    num: '01',
    title: 'Create Account & Fund Wallet',
    desc: 'Register your individual or business account, verify your contact details, and deposit NGN into your dedicated wallet.',
  },
  {
    num: '02',
    title: 'Select Service & Confirm Authorization',
    desc: 'Pick an authorized NIN, BVN, or CAC service, enter the required details, and confirm authorization from the data owner with your 4-digit PIN.',
  },
  {
    num: '03',
    title: 'Server-Side Adapter Processing',
    desc: 'Our backend validates input, reserves the fee atomically with an idempotency key, and calls the centralized identity API.',
  },
  {
    num: '04',
    title: 'Authorized Result & Receipt',
    desc: 'Inspect the masked confirmation status immediately and print or export a structured receipt for compliance records.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  services,
  isMockMode,
  onNavigateAuth,
  canClaimInitialAdmin,
  isAuthenticated,
  isAdmin,
  onOpenDashboard,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const displayServicePriceKobo = (service: VerificationServiceItem): number => {
    if (service.code !== 'nin_validation' && service.code !== 'nin_modification') return service.priceKobo;
    const configured = Object.values(service.validationPricesJson || {}).filter((price) => Number.isFinite(price) && price >= 0);
    return configured.length ? Math.min(...configured) : service.priceKobo;
  };

  const servicePriceLabel = (service: VerificationServiceItem): string => {
    const price = displayServicePriceKobo(service);
    return service.code === 'nin_validation' || service.code === 'nin_modification'
      ? `From ${formatNaira(price)}`
      : formatNaira(price);
  };

  const ninServices = services.filter(
    (s) => s.category === 'NIN' || /nin|ipe/i.test(s.code) || /nin|ipe/i.test(s.name),
  );
  const bvnServices = services.filter((s) => s.category === 'BVN');
  const businessAndModServices = services.filter(
    (s) => !ninServices.some((nin) => nin.code === s.code)
      && (s.category === 'CAC' || s.category === 'MODIFICATION' || s.category === 'OTHER'),
  );

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#083D1F]">
      {/* Strictly 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#083D1F]/95 backdrop-blur border-b border-white/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="shrink-0">
            <BrandMark tone="dark" />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#services" className="hover:text-white transition-colors whitespace-nowrap shrink-0">Services</a>
            <a href="#advanced-verification" className="hover:text-white transition-colors whitespace-nowrap shrink-0">Advanced Verification</a>
            <a href="#how-it-works" className="hover:text-white transition-colors whitespace-nowrap shrink-0">How It Works</a>
            <a href="#pricing" className="hover:text-white transition-colors whitespace-nowrap shrink-0">Pricing</a>
            <a href="#security" className="hover:text-white transition-colors whitespace-nowrap shrink-0">Security</a>
            <a href="#faq" className="hover:text-white transition-colors whitespace-nowrap shrink-0">FAQ</a>
          </nav>

          <div className="hidden md:flex items-center gap-4 shrink-0">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] text-white transition-colors whitespace-nowrap shrink-0"
              >
                {isAdmin ? 'Open Admin Console' : 'Open Dashboard'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateAuth('register')}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] text-white transition-colors whitespace-nowrap shrink-0"
              >
                Create Account
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 text-slate-200 hover:text-white"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-[#083D1F] border-t border-white/10 px-4 py-4 space-y-3">
            <a href="#services" onClick={() => setMobileMenuOpen(false)} className="block py-1.5 text-sm text-slate-200">Services</a>
            <a href="#advanced-verification" onClick={() => setMobileMenuOpen(false)} className="block py-1.5 text-sm text-slate-200">Advanced Verification</a>
            <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="block py-1.5 text-sm text-slate-200">How It Works</a>
            <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="block py-1.5 text-sm text-slate-200">Pricing</a>
            <a href="#security" onClick={() => setMobileMenuOpen(false)} className="block py-1.5 text-sm text-slate-200">Security</a>
            <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="block py-1.5 text-sm text-slate-200">FAQ</a>
            <div className="pt-3 border-t border-white/10 flex flex-col gap-2.5">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => { setMobileMenuOpen(false); onOpenDashboard(); }}
                  className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#059669] text-white"
                >
                  Open Dashboard
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => { setMobileMenuOpen(false); onNavigateAuth('register'); }}
                    className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#059669] text-white"
                  >
                    Create Account
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMobileMenuOpen(false); onNavigateAuth('login'); }}
                    className="w-full py-2.5 text-sm font-medium rounded-lg border border-white/20 text-white"
                  >
                    Sign In
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="top" className="relative bg-[#083D1F] text-white overflow-hidden">
        <img
          src="/src/assets/images/hero_lagos_fintech_1797865255272.jpg"
          alt="Modern financial district towers in Lagos at twilight"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#062D17] via-[#083D1F]/90 to-[#0D5C2F]/60" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 sm:py-28 lg:py-32">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-emerald-400">
              Nigerian Identity Verification · NIN &amp; BVN Infrastructure
            </p>
            <h1 className="mt-4 font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold leading-[1.08] tracking-tight text-balance">
              Verify NIN and BVN identities with bank-grade control
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              A unified web, PWA, and Android verification platform built for Nigerian businesses and compliance teams. Fund your NGN wallet, run consent-backed identity checks, and issue masked receipts from one protected backend.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] text-white transition-colors"
                >
                  {isAdmin ? 'Open Admin Console' : 'Go to Customer Dashboard'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('register')}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] text-white transition-colors"
                  >
                    Create Account
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('login')}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-lg border border-white/25 text-white hover:bg-white/10 transition-colors"
                  >
                    Sign In
                  </button>
                </>
              )}
              <a
                href="#advanced-verification"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg border border-emerald-300/50 text-white hover:bg-white/10 transition-colors"
              >
                <AdvancedVerificationArtwork className="h-9 w-10" />
                Advanced Verification
                <ArrowRight className="w-4 h-4" />
              </a>
              <AndroidDownloadButton variant="dark" />
              <PWAInstallButton variant="dark" />
            </div>

            {isMockMode && (
              <p className="mt-6 text-xs text-amber-300/95">
                Current integration state: Mock testing mode active until provider API documentation and credentials are connected in the Admin Console.
              </p>
            )}
          </div>
        </div>

        {/* Full-width structural fact bar below hero copy */}
        <div className="relative border-t border-white/10 bg-[#062D17]/80">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-5 grid grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
            <div>
              <p className="font-mono text-base font-semibold text-white">ID &amp; Virtual Purchases</p>
              <p className="mt-0.5 text-xs text-slate-400">NIN, BVN, Data, Airtime &amp; Bills</p>
            </div>
            <div>
              <p className="font-mono text-base font-semibold text-white">NDPC-Aligned</p>
              <p className="mt-0.5 text-xs text-slate-400">Masked IDs &amp; encrypted results</p>
            </div>
            <div>
              <p className="font-mono text-base font-semibold text-white">Atomic NGN Wallet</p>
              <p className="mt-0.5 text-xs text-slate-400">Webhook-verified deposits</p>
            </div>
            <div>
              <p className="font-mono text-base font-semibold text-white">Developer API v1</p>
              <p className="mt-0.5 text-xs text-slate-400">Web, PWA, Android &amp; REST</p>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Services Section */}
      <section id="services" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-emerald-700">Verification Capabilities</p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B172A] text-balance">
            Built around your identity verification API
          </h2>
          <p className="mt-3 text-slate-600 leading-relaxed">
            Every enabled service below is dynamically loaded from PostgreSQL and routed through a single server-side integration module. Administrators can adjust pricing or enable additional provider capabilities without redeploying the frontend.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 rounded-xl overflow-hidden bg-[#0B172A] flex flex-col">
            <img
              src="/src/assets/images/nin_compliance_desk_1797865257450.jpg"
              alt="Nigerian financial compliance officer verifying customer records"
              referrerPolicy="no-referrer"
              className="w-full h-64 lg:h-full object-cover object-top"
            />
          </div>

          <div className="lg:col-span-7 divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
            <div className="p-6 sm:p-8">
              <p className="text-xs font-medium text-slate-500">01. National Identification Number</p>
              <h3 className="mt-1 font-display text-xl font-bold text-[#0B172A]">NIN Verification Services</h3>
              <p className="mt-2 text-sm text-slate-600">
                Confirm 11-digit National Identification Numbers and cross-check submitted names and dates of birth against authorized provider responses.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                {ninServices.map((s) => (
                  <li key={s.code} className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100 last:border-b-0">
                    <span className="font-medium text-slate-900">{s.name}</span>
                    <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {servicePriceLabel(s)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {bvnServices.length > 0 && (
              <div className="p-6 sm:p-8">
                <p className="text-xs font-medium text-slate-500">02. Bank Verification Number</p>
                <h3 className="mt-1 font-display text-xl font-bold text-[#0B172A]">BVN Verification Services</h3>
                <p className="mt-2 text-sm text-slate-600">
                  BVN checks are displayed here when configured. Access remains restricted to properly authorized financial-institution use.
                </p>
                <ul className="mt-4 space-y-2 text-sm text-slate-700">
                  <li className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                    <span className="font-medium text-slate-900">BVN + Bank Account Verification (restricted)</span>
                    <span className="font-mono text-xs text-amber-700">Authorization required</span>
                  </li>
                  {bvnServices.filter((s) => s.code !== 'bvn_bank_verify').map((s) => (
                    <li key={s.code} className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100 last:border-b-0">
                      <span className="font-medium text-slate-900">{s.name}</span>
                      <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {servicePriceLabel(s)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="p-6 sm:p-8">
              <p className="text-xs font-medium text-slate-500">04. Data, Airtime &amp; Bill Payments</p>
              <h3 className="mt-1 font-display text-xl font-bold text-[#0B172A]">Virtual Purchases</h3>
              <p className="mt-2 text-sm text-slate-600">
                Purchase everyday digital utilities directly from your Verify Plus wallet with 4-digit PIN protection and automatic refunds on failed orders.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                <li className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                  <span className="font-medium text-slate-900">Data Bundles</span>
                  <span className="text-xs font-semibold text-emerald-700">MTN · Airtel · Glo · 9mobile</span>
                </li>
                <li className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                  <span className="font-medium text-slate-900">Airtime Top-up (VTU)</span>
                  <span className="text-xs font-semibold text-emerald-700">From ₦50</span>
                </li>
                <li className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                  <span className="font-medium text-slate-900">Cable TV Subscriptions</span>
                  <span className="text-xs font-semibold text-emerald-700">GOtv · DStv · Startimes</span>
                </li>
                <li className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                  <span className="font-medium text-slate-900">Electricity Bill Payments</span>
                  <span className="text-xs font-semibold text-emerald-700">Prepaid &amp; Postpaid</span>
                </li>
                <li className="flex items-center justify-between gap-4 py-1.5">
                  <span className="font-medium text-slate-900">Exam Result Checker PINs</span>
                  <span className="text-xs font-semibold text-emerald-700">WAEC · NECO · NABTEB</span>
                </li>
              </ul>
              <button
                type="button"
                onClick={() => (isAuthenticated ? onOpenDashboard() : onNavigateAuth('register'))}
                className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:text-emerald-900"
              >
                {isAuthenticated ? 'Open Virtual Purchases' : 'Create Account for Virtual Purchases'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Advanced Verification catalogue */}
      <section id="advanced-verification" className="bg-[#F6F8FA] border-y border-slate-200 py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-7 rounded-2xl border border-emerald-100 bg-white p-5 sm:p-7 shadow-sm">
            <div className="flex items-center justify-center rounded-xl bg-gradient-to-br from-emerald-50 via-white to-green-100 p-2">
              <AdvancedVerificationArtwork className="w-36 h-32 sm:w-44 sm:h-40" />
            </div>
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Zainverify · Additional services</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B172A]">
                Advanced Verification
              </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              All 20 instant lookup services are listed across the homepage and this section. TIN, CAC, identity documents, vehicles, bank account checks and utilities appear here; BVN-related checks are listed separately in the main homepage verification section. The provider’s live service list determines which checks are currently available; each service must also be enabled and priced by an administrator before customers can submit a paid request.
            </p>
            </div>
          </div>
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {INSTANT_LOOKUP_GROUPS.map((group) => (
              <div key={group.title} className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-bold text-[#083D1F]">{group.title}</h3>
                <ul className="mt-3 space-y-2">
                  {group.services.map(([label, code]) => (
                    <li key={code} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                      <span className="text-sm text-slate-800">{label}</span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-400">{code}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {(bvnServices.length > 0 || businessAndModServices.length > 0) && (
            <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-4">
              {businessAndModServices.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="text-sm font-bold text-[#083D1F]">CAC, Modifications &amp; Other Services</h3>
                  <ul className="mt-3 space-y-2">
                    {businessAndModServices.map((s) => (
                      <li key={s.code} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                        <span className="text-sm text-slate-800">{s.name}</span>
                        <span className="shrink-0 font-mono text-xs text-slate-500">{servicePriceLabel(s)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          <p className="mt-5 text-xs text-slate-500">
            Bank-account and other non-BVN checks are shown here only as catalogue entries. Listing a service does not mean it is currently available from the provider or enabled for customer transactions. BVN services are displayed separately on the main homepage and remain subject to the required financial-institution authorization.
          </p>
        </div>
      </section>

      {/* Separate payment and wallet information */}
      <section id="payments" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Payments &amp; wallet</p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B172A]">
            One wallet for verification and digital purchases
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Wallet funding and service purchases are separate from the identity lookup catalogue. Customers fund an NGN wallet through Paystack hosted checkout; verification and virtual-purchase fees are then debited from that wallet.
          </p>
        </div>
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <Wallet className="h-6 w-6 text-emerald-700" />
            <h3 className="mt-3 text-sm font-bold text-[#083D1F]">Paystack wallet funding</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Secure hosted checkout for NGN deposits. Your wallet is credited only after the payment is verified by the backend or confirmed through the signed Paystack webhook.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <ShieldCheck className="h-6 w-6 text-emerald-700" />
            <h3 className="mt-3 text-sm font-bold text-[#083D1F]">Verification payments</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Approved verification fees are charged from the wallet only after service availability, authorization, required fields and Transaction PIN checks pass.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <Smartphone className="h-6 w-6 text-emerald-700" />
            <h3 className="mt-3 text-sm font-bold text-[#083D1F]">Virtual purchase payments</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Airtime, data, cable TV, electricity and exam PIN orders use the same wallet. Failed orders follow the refund and reconciliation safeguards.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="bg-[#F6F8FA] border-y border-slate-200 py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-emerald-700">Verification Workflow</p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B172A]">
              Four auditable steps from consent to receipt
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {HOW_STEPS.map((step) => (
              <div key={step.num} className="pt-5 border-t-2 border-[#0B172A]">
                <p className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">{step.num}</p>
                <h3 className="mt-2 font-display text-lg font-bold text-[#0B172A]">{step.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why Choose & Security */}
      <section id="security" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 lg:py-24 space-y-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-xs font-medium text-emerald-700">Security &amp; NDPC Protection</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B172A] text-balance">
                Engineered for sensitive Nigerian identity records
              </h2>
            </div>

            <div className="space-y-4">
              <div className="flex items-start gap-3.5">
                <Lock className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#0B172A]">Backend-Only API Credentials</h3>
                  <p className="text-sm text-slate-600 mt-0.5">Provider secrets are encrypted with AES-256-GCM at rest and never exposed in browser bundles, cookies, or the Android APK.</p>
                </div>
              </div>
              <div className="flex items-start gap-3.5">
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#0B172A]">Purpose Limitation &amp; Redaction</h3>
                  <p className="text-sm text-slate-600 mt-0.5">Every request requires explicit customer consent and purpose declaration. Raw 11-digit numbers are masked and scrubbed from logs.</p>
                </div>
              </div>
              <div className="flex items-start gap-3.5">
                <Wallet className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#0B172A]">Idempotent Wallet Accounting</h3>
                  <p className="text-sm text-slate-600 mt-0.5">PostgreSQL row-level locks and unique transaction references prevent duplicate deductions, double credits, and unverified balances.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <img
              src="/src/assets/images/security_architecture_1797865258798.jpg"
              alt="Precision dark navy metal and emerald glass architectural fins symbolizing data protection"
              referrerPolicy="no-referrer"
              className="w-full h-72 sm:h-96 object-cover rounded-xl"
            />
          </div>
        </div>

        {/* Mobile PWA & Android */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 order-2 lg:order-1">
            <img
              src="/src/assets/images/mobile_pwa_banking_1797865256820.jpg"
              alt="Smartphone ready for mobile identity verification and wallet management"
              referrerPolicy="no-referrer"
              className="w-full h-72 sm:h-96 object-cover rounded-xl"
            />
          </div>
          <div className="lg:col-span-6 order-1 lg:order-2 space-y-4">
            <p className="text-xs font-medium text-emerald-700">Android &amp; Progressive Web App</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#0B172A]">
              One platform across phones, tablets, and desktops
            </h2>
            <p className="text-slate-600 leading-relaxed">
              Install Verify Plus directly from your browser on Android or iOS, or package the same build using the included Capacitor configuration for the Google Play Store. Both clients share the same database, authentication tokens, wallet ledger, and verification services.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <AndroidDownloadButton variant="light" />
              <PWAInstallButton variant="light" />
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <Smartphone className="w-4 h-4 text-emerald-700" />
                Live-synced with verifyplus.com.ng
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic Pricing */}
      <section id="pricing" className="bg-[#083D1F] text-white py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-xl">
              <p className="text-xs font-medium text-emerald-400">Transparent Pay-As-You-Verify Pricing</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight">
                Live rates synced from the Admin Console
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateAuth('register')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] text-white transition-colors self-start whitespace-nowrap"
            >
              Start Verifying
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-10 overflow-x-auto border border-white/15 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/15 text-xs font-medium text-slate-400 bg-white/5">
                  <th className="py-3.5 px-5">Service Name</th>
                  <th className="py-3.5 px-5">Category</th>
                  <th className="py-3.5 px-5 hidden sm:table-cell">Authorized Summary</th>
                  <th className="py-3.5 px-5 text-right">Price per Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-sm">
                {services.map((svc) => (
                  <tr key={svc.code} className="hover:bg-white/5 transition-colors">
                    <td className="py-4 px-5 font-medium text-white">{svc.name}</td>
                    <td className="py-4 px-5 text-slate-300">{svc.category}</td>
                    <td className="py-4 px-5 text-slate-400 hidden sm:table-cell">
                      <span className="inline-flex items-center gap-1.5">
                        <FileCheck2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        Printable &amp; JSON receipt included
                      </span>
                    </td>
                    <td className="py-4 px-5 text-right font-mono font-semibold text-emerald-400 tabular-nums whitespace-nowrap">
                      {servicePriceLabel(svc)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
        <div className="text-center">
          <p className="text-xs font-medium text-emerald-700">Frequently Asked Questions</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0B172A]">
            Security, wallet billing, and integration details
          </h2>
        </div>

        <div className="mt-10 divide-y divide-slate-200 border-y border-slate-200">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-4">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left py-1 font-display text-base font-semibold text-[#0B172A]"
                >
                  <span>{item.q}</span>
                  <ChevronDown className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <p className="mt-2.5 text-sm text-slate-600 leading-relaxed pr-8">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Contact & Support */}
      <section className="bg-[#F6F8FA] border-t border-slate-200 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#0B172A]">Need compliance or API onboarding help?</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Reach our Nigerian support desk for provider onboarding, enterprise limits, or NDPC documentation requests.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-slate-700">
            <span className="inline-flex items-center gap-2">
              <Mail className="w-4 h-4 text-emerald-700" />
              support@verifyplus.com.ng
            </span>
            <a
              href="https://wa.me/2348137663316"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 hover:text-[#0D5C2F]"
            >
              <Phone className="w-4 h-4 text-emerald-700" />
              +234 813 766 3316 (WhatsApp)
            </a>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-[#062D17] text-emerald-100/75 py-10 border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <BrandMark tone="dark" />
            <p className="text-xs text-slate-500">
              &copy; {new Date().getFullYear()} Verify Plus. Consent-based identity verification infrastructure.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs">
            <button type="button" onClick={() => onNavigateAuth('login')} className="hover:text-white transition-colors">
              Customer Sign In
            </button>
            <button type="button" onClick={() => onNavigateAuth('register')} className="hover:text-white transition-colors">
              Register
            </button>
            <button
              type="button"
              onClick={() => onNavigateAuth(canClaimInitialAdmin ? 'claim-admin' : 'login')}
              className="hover:text-white transition-colors"
            >
              {canClaimInitialAdmin ? 'Initial Admin Setup' : 'Admin Portal'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
