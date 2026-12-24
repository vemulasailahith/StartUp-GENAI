import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FileText,
  Globe,
  Layers,
  LayoutGrid,
  Menu,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BrandMark } from '../components/BrandMark'
import { useAuth } from '../context/AuthContext'
import { api, backendUrl } from '../lib/api'

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Idea Analysis',
    desc: 'Executive summary, problem-solution framing, audience, risks, and feasibility score.',
    icon: Sparkles,
  },
  {
    step: '02',
    title: 'Idea Validation',
    desc: 'Problem-solution fit, strengths, weaknesses, assumptions, and validation score.',
    icon: ShieldCheck,
  },
  {
    step: '03',
    title: 'SWOT Matrix',
    desc: 'Structured four-quadrant analysis paired with strategic recommendations.',
    icon: Layers,
  },
  {
    step: '04',
    title: 'Market Research',
    desc: 'Live Tavily web search with customer personas, trends, and verified source URLs.',
    icon: Globe,
  },
  {
    step: '05',
    title: 'Competitors',
    desc: 'Benchmarked rivals, strengths, weaknesses, and differentiation opportunities.',
    icon: Users,
  },
  {
    step: '06',
    title: 'Business Model Canvas',
    desc: 'Complete 9-block visual strategy canvas ready for team review and iteration.',
    icon: LayoutGrid,
  },
  {
    step: '07',
    title: 'Financial Plan',
    desc: 'Exact Python Decimal math for break-even units, margins, and 3 revenue scenarios.',
    icon: BarChart3,
  },
  {
    step: '08',
    title: '12-Section Plan',
    desc: 'Investor-ready plan synthesizing upstream reports, financials, and citations.',
    icon: FileText,
  },
]

const PREVIEW_TABS = ['Overview', 'Canvas', 'Financials'] as const

export function LandingPage() {
  const { user } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [previewTab, setPreviewTab] = useState<(typeof PREVIEW_TABS)[number]>('Overview')
  const [apiStatus, setApiStatus] = useState<'checking' | 'ready' | 'degraded' | 'offline'>(
    'checking'
  )

  useEffect(() => {
    let alive = true
    api
      .ready()
      .then(() => {
        if (alive) setApiStatus('ready')
      })
      .catch(async () => {
        try {
          await api.health()
          if (alive) setApiStatus('degraded')
        } catch {
          if (alive) setApiStatus('offline')
        }
      })
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="min-h-screen bg-white text-[#0F1117] flex flex-col">
      {/* Clean Sticky Frosted Navbar */}
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-[#ECEEF3]">
        <div className="mx-auto max-w-[1240px] h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <BrandMark size={30} />
            <span className="font-display font-bold tracking-[0.12em] text-sm uppercase text-[#0F1117]">
              StartupGen
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#525866]">
            <a href="#preview" className="hover:text-[#0F1117] transition">
              Product
            </a>
            <a href="#pipeline" className="hover:text-[#0F1117] transition">
              Pipeline
            </a>
            <a href="#architecture" className="hover:text-[#0F1117] transition">
              Platform
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <span
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F7F9] border border-[#E6E8EF] px-3 py-1 text-[11px] font-medium text-[#525866]"
              title="Live backend connectivity check"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  apiStatus === 'ready'
                    ? 'bg-[#22C55E]'
                    : apiStatus === 'degraded'
                      ? 'bg-[#F59E0B]'
                      : apiStatus === 'offline'
                        ? 'bg-[#EF4444]'
                        : 'bg-[#868C98] animate-pulse'
                }`}
              />
              {apiStatus === 'ready'
                ? 'API Online'
                : apiStatus === 'degraded'
                  ? 'DB Degraded'
                  : apiStatus === 'offline'
                    ? 'API Offline'
                    : 'Checking'}
            </span>

            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C0D12] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2130] transition"
              >
                Open Workspace <ArrowRight className="w-3.5 h-3.5 text-[#C6F432]" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-3.5 py-2 text-xs font-semibold text-[#525866] hover:text-[#0F1117] transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-[#0C0D12] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2130] transition"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="md:hidden w-9 h-9 rounded-xl border border-[#E6E8EF] flex items-center justify-center"
            aria-label="Toggle menu"
          >
            {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>

        {menuOpen && (
          <div className="md:hidden border-t border-[#ECEEF3] bg-white px-4 py-4 space-y-3">
            <a
              href="#preview"
              onClick={() => setMenuOpen(false)}
              className="block text-sm font-medium text-[#525866]"
            >
              Product
            </a>
            <a
              href="#pipeline"
              onClick={() => setMenuOpen(false)}
              className="block text-sm font-medium text-[#525866]"
            >
              Pipeline
            </a>
            <a
              href="#architecture"
              onClick={() => setMenuOpen(false)}
              className="block text-sm font-medium text-[#525866]"
            >
              Platform
            </a>
            <div className="pt-2 border-t border-[#ECEEF3] flex gap-2">
              {user ? (
                <Link
                  to="/dashboard"
                  className="flex-1 text-center rounded-xl bg-[#0C0D12] px-4 py-2.5 text-xs font-semibold text-white"
                >
                  Open Workspace
                </Link>
              ) : (
                <>
                  <Link
                    to="/login?demo=1"
                    className="flex-1 text-center rounded-xl border border-[#E6E8EF] px-4 py-2.5 text-xs font-semibold text-[#0F1117]"
                  >
                    Try Demo
                  </Link>
                  <Link
                    to="/register"
                    className="flex-1 text-center rounded-xl bg-[#0C0D12] px-4 py-2.5 text-xs font-semibold text-white"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative bg-hero-glow">
        <div className="absolute inset-0 bg-dot-grid [mask-image:linear-gradient(to_bottom,black_30%,transparent_90%)] pointer-events-none" />
        <div className="relative mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8 pt-16 sm:pt-22 pb-16">
          <div className="max-w-3xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-white border border-[#E6E8EF] px-3.5 py-1.5 text-xs font-medium text-[#525866] shadow-card mb-6">
              <span className="inline-block w-2 h-2 rounded-full bg-[#C6F432] ring-4 ring-[#C6F432]/30" />
              <span>AI Validation · Tavily Research · Decimal Financials</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[60px] font-bold tracking-[-0.035em] leading-[1.07] text-[#0F1117]">
              From raw startup idea to{' '}
              <span className="relative inline-block">
                <span className="relative z-10">investor-ready plan</span>
                <span className="absolute bottom-1 left-0 right-0 h-3 bg-[#C6F432]/70 -z-0 rounded-sm" />
              </span>
            </h1>

            <p className="mt-6 max-w-2xl mx-auto text-base sm:text-lg text-[#525866] leading-relaxed">
              Validate problem-solution fit, ground market research in live citations, model
              exact break-even economics, and export a cohesive 12-section business plan inside
              one structured founder workspace.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0C0D12] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#1E2130] transition shadow-card"
              >
                <span>{user ? 'Open Dashboard' : 'Start Free Workspace'}</span>
                <ArrowRight className="w-4 h-4 text-[#C6F432]" />
              </Link>
              <Link
                to="/login?demo=1"
                className="inline-flex items-center gap-2 rounded-xl bg-[#C6F432] px-6 py-3.5 text-sm font-bold text-[#0C0D12] hover:bg-[#d6f863] transition shadow-card"
              >
                <Sparkles className="w-4 h-4" />
                <span>Try Live Demo Account</span>
              </Link>
            </div>
          </div>

          {/* Clean, Uncluttered Interactive Product Preview */}
          <div id="preview" className="mt-14 sm:mt-16 max-w-[1060px] mx-auto">
            <div className="rounded-2xl sm:rounded-3xl bg-[#0C0D12] p-2 sm:p-3 shadow-float border border-[#1E2030]">
              {/* Browser Top Bar */}
              <div className="flex items-center justify-between gap-4 px-3 pb-2.5 pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3A3D4D]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3A3D4D]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3A3D4D]" />
                </div>
                <div className="inline-flex items-center rounded-lg bg-white/[0.06] p-0.5">
                  {PREVIEW_TABS.map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setPreviewTab(tab)}
                      className={`rounded-md px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                        previewTab === tab
                          ? 'bg-[#C6F432] text-[#0C0D12]'
                          : 'text-[#9AA1B2] hover:text-white'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
                <span className="hidden sm:inline text-[11px] font-mono text-[#6D7384]">
                  app.startupgen.ai
                </span>
              </div>

              {/* Inner App Window */}
              <div className="rounded-xl sm:rounded-2xl bg-[#F6F7F9] overflow-hidden grid grid-cols-1 md:grid-cols-[200px_1fr] min-h-[360px]">
                {/* Mini Sidebar */}
                <div className="hidden md:flex flex-col justify-between bg-[#0C0D12] text-white p-4 border-r border-white/[0.06]">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 px-1">
                      <BrandMark size={22} inverted />
                      <span className="text-[11px] font-bold tracking-[0.12em] uppercase">
                        StartupGen
                      </span>
                    </div>
                    <div className="space-y-1 text-xs">
                      {[
                        '01 Analysis',
                        '02 Validation',
                        '03 SWOT',
                        '04 Research',
                        '05 Competitors',
                        '06 Canvas',
                        '07 Finance',
                        '08 Business Plan',
                      ].map((label, i) => {
                        const active =
                          (previewTab === 'Overview' && i === 0) ||
                          (previewTab === 'Canvas' && i === 5) ||
                          (previewTab === 'Financials' && i === 6)
                        return (
                          <div
                            key={label}
                            className={`rounded-lg px-2.5 py-1.5 flex items-center justify-between ${
                              active
                                ? 'bg-white/10 text-white font-semibold'
                                : 'text-[#7F8697]'
                            }`}
                          >
                            <span>{label}</span>
                            {i !== 3 && i !== 4 && (
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  active ? 'bg-[#C6F432]' : 'bg-[#22C55E]'
                                }`}
                              />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/[0.06] px-3 py-2 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                    <span className="text-[10px] text-[#B4BAC9]">API &amp; DB Connected</span>
                  </div>
                </div>

                {/* Preview Body */}
                <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6E8EF]">
                    <div>
                      <p className="text-[11px] font-medium text-[#868C98]">Sample Demo Project</p>
                      <h3 className="text-base font-bold text-[#0F1117]">
                        FinFlow AI — SMB Cashflow Copilot
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#F0F9D4] text-[#3F6A08] px-2.5 py-1 text-[11px] font-semibold">
                        Validated
                      </span>
                      <span className="rounded-full bg-white border border-[#E6E8EF] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#0F1117]">
                        6 / 8 Modules
                      </span>
                    </div>
                  </div>

                  {previewTab === 'Overview' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="rounded-xl bg-white border border-[#E6E8EF] p-4 shadow-card">
                          <p className="text-[11px] text-[#868C98]">Feasibility Score</p>
                          <p className="text-2xl font-bold text-[#0F1117] tabular-nums mt-1">
                            84<span className="text-sm font-medium text-[#868C98]">/100</span>
                          </p>
                          <div className="mt-2 h-1.5 rounded-full bg-[#ECEEF3] overflow-hidden">
                            <div className="h-full w-[84%] rounded-full bg-[#C6F432]" />
                          </div>
                        </div>
                        <div className="rounded-xl bg-white border border-[#E6E8EF] p-4 shadow-card">
                          <p className="text-[11px] text-[#868C98]">Break-Even Units</p>
                          <p className="text-2xl font-bold text-[#0F1117] tabular-nums mt-1">
                            82<span className="text-sm font-medium text-[#868C98]"> / mo</span>
                          </p>
                          <p className="mt-1.5 text-[11px] text-[#16A34A] font-medium">
                            Base case: 140 active SMBs
                          </p>
                        </div>
                        <div className="rounded-xl bg-white border border-[#E6E8EF] p-4 shadow-card">
                          <p className="text-[11px] text-[#868C98]">Projected Profit</p>
                          <p className="text-2xl font-bold text-[#0F1117] tabular-nums mt-1">
                            ₹75,060
                          </p>
                          <p className="mt-1.5 text-[11px] text-[#6366F1] font-medium">
                            35.8% net margin
                          </p>
                        </div>
                      </div>
                      <div className="rounded-xl bg-white border border-[#E6E8EF] p-4 shadow-card space-y-2">
                        <p className="text-xs font-semibold text-[#0F1117]">Executive Summary</p>
                        <p className="text-xs text-[#525866] leading-relaxed">
                          Cashflow forecasting and GST-aware invoicing copilot tailored for Indian
                          SMBs and boutique agencies. Unifies bank statements, overdue invoice alerts,
                          and 90-day runway simulations in one uncluttered dashboard.
                        </p>
                      </div>
                    </div>
                  )}

                  {previewTab === 'Canvas' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {[
                        {
                          title: 'Value Propositions',
                          items: ['Zero-spreadsheet 90-day runway', 'Automated overdue nudges'],
                          bg: 'bg-[#F0F9D4]/75 border-[#D6EBA3]',
                        },
                        {
                          title: 'Customer Segments',
                          items: ['Digital agencies (5–50 staff)', 'B2B consulting studios'],
                          bg: 'bg-[#EEF2FF]/75 border-[#D4DAFA]',
                        },
                        {
                          title: 'Revenue Streams',
                          items: ['Starter SaaS ₹1,499/mo', 'Growth tier ₹3,499/mo'],
                          bg: 'bg-white border-[#E6E8EF]',
                        },
                        {
                          title: 'Channels',
                          items: ['CA & bookkeeping referrals', 'Free runway health check'],
                          bg: 'bg-white border-[#E6E8EF]',
                        },
                        {
                          title: 'Key Partners',
                          items: ['Chartered accountants', 'Account Aggregator APIs'],
                          bg: 'bg-white border-[#E6E8EF]',
                        },
                        {
                          title: 'Cost Structure',
                          items: ['Product & API engineering', 'Cloud hosting & LLM calls'],
                          bg: 'bg-white border-[#E6E8EF]',
                        },
                      ].map((block) => (
                        <div
                          key={block.title}
                          className={`rounded-xl border p-3.5 shadow-card ${block.bg}`}
                        >
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0F1117] mb-1.5">
                            {block.title}
                          </p>
                          <ul className="space-y-1 text-[11px] text-[#525866]">
                            {block.items.map((x) => (
                              <li key={x}>• {x}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}

                  {previewTab === 'Financials' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-3 items-end rounded-xl bg-white border border-[#E6E8EF] p-5 h-44 shadow-card">
                        {[
                          { label: 'Low (0.7×)', rev: '₹1,46,902', h: '50%', bar: 'bg-[#C7D2FE]' },
                          { label: 'Medium (1.0×)', rev: '₹2,09,860', h: '72%', bar: 'bg-[#C6F432]' },
                          { label: 'High (1.4×)', rev: '₹2,93,804', h: '100%', bar: 'bg-[#0C0D12]' },
                        ].map((bar) => (
                          <div
                            key={bar.label}
                            className="flex flex-col items-center justify-end gap-2 h-full"
                          >
                            <span className="text-[11px] font-bold tabular-nums text-[#0F1117]">
                              {bar.rev}
                            </span>
                            <div
                              className={`w-full max-w-[110px] rounded-t-xl ${bar.bar}`}
                              style={{ height: bar.h }}
                            />
                            <span className="text-[10px] font-medium text-[#868C98]">
                              {bar.label}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525866] px-1">
                        <span className="inline-flex items-center gap-1.5">
                          <TrendingUp className="w-3.5 h-3.5 text-[#16A34A]" /> Computed with
                          Python <code className="font-mono text-[#0F1117]">Decimal</code> precision
                        </span>
                        <span className="font-semibold text-[#0F1117] tabular-nums">
                          Setup: ₹3,20,000 · Remaining: ₹4,80,000
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Value Pillars */}
      <section id="architecture" className="border-y border-[#ECEEF3] bg-[#F9FAFB]">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            {
              title: 'Grounded, never guessed',
              desc: 'Market research and competitor reports pull live web sources via Tavily and enforce URL verification before saving.',
            },
            {
              title: 'Deterministic finance math',
              desc: 'LLMs never compute your numbers. Revenue, margins, break-even units, and scenarios use exact Python Decimal arithmetic.',
            },
            {
              title: 'Built for production security',
              desc: 'Argon2id password hashing, HS256 JWT auth, strict per-user ownership isolation, and MongoDB Atlas persistence.',
            },
          ].map((pillar) => (
            <div key={pillar.title} className="flex items-start gap-3.5">
              <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-[#0F1117]">{pillar.title}</h3>
                <p className="mt-1 text-xs text-[#525866] leading-relaxed">{pillar.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 8-Step Pipeline Bento Grid */}
      <section id="pipeline" className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8 py-20">
        <div className="max-w-2xl mb-12">
          <span className="inline-block rounded-full bg-[#F0F9D4] text-[#3F6A08] px-3 py-1 text-xs font-semibold mb-3">
            8-Module Startup Pipeline
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F1117]">
            Every deliverable a founder needs, connected end to end
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#525866]">
            Each step persists to MongoDB, supports force-refresh regeneration, and feeds directly
            into your final 12-section business plan.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PIPELINE_STEPS.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.step}
                className="group rounded-2xl bg-white border border-[#E6E8EF] p-5 shadow-card hover:border-[#0C0D12]/30 hover:-translate-y-0.5 transition flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-[#F6F7F9] border border-[#E6E8EF] text-[#0F1117] flex items-center justify-center group-hover:bg-[#C6F432] group-hover:border-[#C6F432] transition">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-[#868C98]">
                    {item.step}
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#0F1117]">{item.title}</h3>
                  <p className="mt-1 text-xs text-[#525866] leading-relaxed">{item.desc}</p>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Clean Obsidian CTA Banner */}
      <section className="mx-auto max-w-[1240px] w-full px-4 sm:px-6 lg:px-8 pb-20">
        <div className="rounded-3xl bg-obsidian-glow text-white px-6 sm:px-12 py-14 sm:py-16 flex flex-col md:flex-row items-start md:items-center justify-between gap-8 border border-white/10 shadow-float">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
              Explore a full workspace in seconds
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#B4BAC9] leading-relaxed">
              Launch the pre-seeded demo account with saved analysis, SWOT, canvas, financials, and
              a 12-section business plan—or create your own account.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/login?demo=1"
              className="rounded-xl bg-[#C6F432] px-6 py-3 text-sm font-bold text-[#0C0D12] hover:bg-[#d6f863] transition"
            >
              Try Demo Account
            </Link>
            <Link
              to={user ? '/dashboard' : '/register'}
              className="rounded-xl bg-white/10 border border-white/15 px-6 py-3 text-sm font-semibold text-white hover:bg-white/15 transition"
            >
              {user ? 'Open Dashboard' : 'Create Account'}
            </Link>
          </div>
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="mt-auto border-t border-[#ECEEF3] bg-white bg-lime-footer-glow">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            <BrandMark size={28} />
            <div>
              <p className="font-display font-bold text-xs tracking-[0.14em] uppercase text-[#0F1117]">
                StartupGen AI
              </p>
              <p className="text-[11px] text-[#868C98]">
                FastAPI · MongoDB Atlas · GroqCloud · Tavily
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#525866]">
            <Link to="/dashboard" className="hover:text-[#0F1117]">
              Dashboard
            </Link>
            <Link to="/projects" className="hover:text-[#0F1117]">
              Projects
            </Link>
            <a href={backendUrl('/docs')} target="_blank" rel="noreferrer" className="hover:text-[#0F1117]">
              Swagger API
            </a>
            <a href={backendUrl('/health')} target="_blank" rel="noreferrer" className="hover:text-[#0F1117]">
              API Health
            </a>
            <a href={backendUrl('/ready')} target="_blank" rel="noreferrer" className="hover:text-[#0F1117]">
              DB Readiness
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
