import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  FileText,
  Globe,
  Layers,
  Menu,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BrandMark } from '../components/BrandMark'
import { MiniPurpleChart, Sparkline } from '../components/Charts'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Idea Analysis',
    desc: 'Structured executive summary, problem/solution framing, risks, and feasibility score.',
    icon: Sparkles,
    tint: 'bg-[#FDECE6] text-[#DE6B47]',
  },
  {
    step: '02',
    title: 'Idea Validation',
    desc: 'Problem-solution fit, strengths, weaknesses, assumptions, and validation score.',
    icon: ShieldCheck,
    tint: 'bg-[#ECFAD4] text-[#4F7F0F]',
  },
  {
    step: '03',
    title: 'SWOT Matrix',
    desc: 'Actionable four-quadrant analysis with strategic recommendations.',
    icon: Layers,
    tint: 'bg-[#EEEAFD] text-[#6E56CF]',
  },
  {
    step: '04',
    title: 'Market Research',
    desc: 'Tavily-grounded web sources, customer personas, trends, and verified citations.',
    icon: Globe,
    tint: 'bg-[#FDF3DF] text-[#B97A18]',
  },
  {
    step: '05',
    title: 'Competitors',
    desc: 'Benchmarked rivals, strengths/weaknesses, differentiation angles, and source links.',
    icon: Users,
    tint: 'bg-[#E6F8EE] text-[#0E7A45]',
  },
  {
    step: '06',
    title: 'Business Model Canvas',
    desc: 'Complete 9-block visual strategy canvas ready for iteration and review.',
    icon: Layers,
    tint: 'bg-[#EEEAFD] text-[#6E56CF]',
  },
  {
    step: '07',
    title: 'Financial Plan',
    desc: 'Deterministic Python Decimal math for break-even, margins, and 3 sales scenarios.',
    icon: BarChart3,
    tint: 'bg-[#ECFAD4] text-[#4F7F0F]',
  },
  {
    step: '08',
    title: '12-Section Business Plan',
    desc: 'Cohesive investor plan reusing upstream reports, financials, and verified citations.',
    icon: FileText,
    tint: 'bg-[#FDECE6] text-[#DE6B47]',
  },
]

export function LandingPage() {
  const { user } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [apiStatus, setApiStatus] = useState<'checking' | 'ready' | 'degraded' | 'offline'>('checking')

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
    <div className="min-h-screen bg-white text-[#111318] overflow-x-clip">
      {/* Floating Black Pill Navbar (Payline aesthetic) */}
      <header className="sticky top-4 z-40 px-4 sm:px-6 lg:px-10">
        <nav className="mx-auto max-w-[1320px] rounded-full bg-[#0E0F12] text-white px-4 sm:px-5 py-2.5 flex items-center justify-between shadow-float">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <BrandMark size={34} />
            <span className="font-display font-bold tracking-[0.18em] text-sm uppercase">
              StartupGen
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-8 text-sm text-[#D6DAE4]">
            <a href="#features" className="hover:text-[#C8F928] transition">Features</a>
            <a href="#workflow" className="hover:text-[#C8F928] transition">Workflow</a>
            <a href="#download" className="hover:text-[#C8F928] transition">Workspace</a>
            <a href="#contact" className="hover:text-[#C8F928] transition">Contact</a>
          </div>

          <div className="hidden md:flex items-center gap-2.5">
            {user ? (
              <Link
                to="/dashboard"
                className="rounded-full bg-[#C8F928] px-5 py-2.5 text-sm font-semibold text-[#151621] hover:bg-[#d6ff52] transition inline-flex items-center gap-1.5"
              >
                Open Workspace <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-full border border-[#C8F928]/60 px-5 py-2 text-sm font-medium text-white hover:border-[#C8F928] transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-full bg-[#C8F928] px-5 py-2.5 text-sm font-semibold text-[#151621] hover:bg-[#d6ff52] transition"
                >
                  Create Account
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="md:hidden w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white"
            aria-label="Toggle menu"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </nav>

        {menuOpen && (
          <div className="md:hidden mx-auto max-w-[1320px] mt-2 rounded-3xl bg-[#151621] text-white p-5 shadow-float flex flex-col gap-4">
            <a href="#features" onClick={() => setMenuOpen(false)} className="text-sm text-[#D6DAE4]">Features</a>
            <a href="#workflow" onClick={() => setMenuOpen(false)} className="text-sm text-[#D6DAE4]">Workflow</a>
            <a href="#download" onClick={() => setMenuOpen(false)} className="text-sm text-[#D6DAE4]">Workspace</a>
            <a href="#contact" onClick={() => setMenuOpen(false)} className="text-sm text-[#D6DAE4]">Contact</a>
            <div className="flex flex-col gap-2 pt-2 border-t border-white/10">
              {user ? (
                <Link
                  to="/dashboard"
                  className="rounded-full bg-[#C8F928] px-5 py-2.5 text-center text-sm font-semibold text-[#151621]"
                >
                  Open Workspace
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="rounded-full border border-[#C8F928]/60 px-5 py-2.5 text-center text-sm font-medium text-white"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    className="rounded-full bg-[#C8F928] px-5 py-2.5 text-center text-sm font-semibold text-[#151621]"
                  >
                    Create Account
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10 pt-14 sm:pt-20 pb-10">
        <div className="flex flex-col items-center text-center max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E6E8EE] bg-[#F8F9FB] px-3.5 py-1.5 text-xs font-medium text-[#5A6070] mb-6">
            <span
              className={`w-2 h-2 rounded-full ${
                apiStatus === 'ready'
                  ? 'bg-[#17B26A]'
                  : apiStatus === 'degraded'
                    ? 'bg-[#F79009]'
                    : apiStatus === 'offline'
                      ? 'bg-[#EF4444]'
                      : 'bg-[#8A90A2] animate-pulse'
              }`}
            />
            <span>
              {apiStatus === 'ready'
                ? 'FastAPI Backend & MongoDB Connected'
                : apiStatus === 'degraded'
                  ? 'Backend Online (Database Degraded)'
                  : apiStatus === 'offline'
                    ? 'Backend Offline — Start uvicorn on :8000'
                    : 'Checking backend status...'}
            </span>
          </div>

          <h1 className="font-display text-4xl sm:text-6xl lg:text-[66px] font-semibold tracking-[-0.035em] leading-[1.06] text-[#111318]">
            Revolutionizing startup validation for a better tomorrow. Today.
          </h1>

          <p className="mt-5 max-w-2xl text-base sm:text-lg text-[#5A6070] leading-relaxed">
            Turn raw ideas into Tavily-grounded market research, 9-block Business Model Canvases,
            deterministic financial scenarios, and 12-section investor-ready business plans.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={user ? '/dashboard' : '/register'}
              className="rounded-full bg-[#0E0F12] px-8 py-3.5 text-sm font-semibold text-white hover:bg-[#232536] transition shadow-card"
            >
              {user ? 'Go to Dashboard' : 'Get Started'}
            </Link>
            <a
              href="#workflow"
              className="rounded-full border border-[#111318] bg-white px-8 py-3.5 text-sm font-medium text-[#111318] hover:bg-[#F8F9FB] transition"
            >
              Learn more
            </a>
          </div>
        </div>

        {/* Peeking Dark-Bezel Dashboard Preview + Floating Payline Cards */}
        <div id="features" className="relative mt-14 sm:mt-20 max-w-[1180px] mx-auto pb-6">
          {/* Left floating cards (desktop) */}
          <div className="hidden lg:flex flex-col gap-4 absolute -left-6 top-10 z-20 w-[240px]">
            <div className="inline-flex self-end items-center gap-2 rounded-full bg-white border border-[#E6E8EE] px-4 py-2.5 shadow-float">
              <span className="w-6 h-6 rounded-full bg-[#C8F928] text-[#151621] flex items-center justify-center">
                <Check className="w-3.5 h-3.5 stroke-[2.6]" />
              </span>
              <span className="text-xs font-bold text-[#111318]">+86 Feasibility</span>
            </div>

            <div className="rounded-2xl bg-white border border-[#E6E8EE] px-4 py-3 shadow-float flex items-center gap-3 -rotate-2">
              <div className="w-9 h-9 rounded-xl bg-[#EEEAFD] text-[#6E56CF] flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#111318]">Tavily Research</p>
                <p className="text-[10px] text-[#8A90A2]">Verified web citations</p>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E6E8EE] p-4 shadow-float rotate-1">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="w-9 h-9 rounded-full bg-[#FDECE6] text-[#DE6B47] font-bold text-xs flex items-center justify-center">
                  AI
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#111318]">FinTech SaaS MVP</p>
                  <p className="text-[10px] text-[#8A90A2]">12-section plan</p>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[#C8F928] px-2.5 py-0.5 text-[10px] font-bold text-[#151621]">
                  Validated
                </span>
                <span className="text-[10px] font-semibold text-[#5A6070]">SWOT · BMC</span>
              </div>
            </div>
          </div>

          {/* Right floating cards (desktop) */}
          <div className="hidden lg:flex flex-col gap-4 absolute -right-6 top-6 z-20 w-[230px]">
            <div className="rotate-2">
              <MiniPurpleChart
                title="Average spend in half a year"
                values={[28, 66, 38, 86, 52, 40]}
                labels={['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']}
              />
            </div>

            <div className="rounded-2xl bg-white border border-[#E6E8EE] p-4 shadow-float -rotate-1">
              <div className="flex -space-x-2 mb-3">
                {['#DE6B47', '#6E56CF', '#17B26A'].map((color, idx) => (
                  <div
                    key={color}
                    className="w-8 h-8 rounded-full border-2 border-white flex items-center justify-center text-[10px] font-bold text-white"
                    style={{ backgroundColor: color }}
                  >
                    {['AR', 'MK', 'TG'][idx]}
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#5A6070]">Share pitch deck</span>
                <span className="w-6 h-6 rounded-full bg-[#C8F928] flex items-center justify-center text-[#151621]">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          </div>

          {/* Main Dashboard Bezel (Eduplex inside Payline frame) */}
          <div className="mx-auto max-w-[900px] rounded-[30px] bg-[#0E0F12] p-2.5 sm:p-3.5 shadow-float">
            <div className="rounded-[22px] bg-[#F8F9FB] overflow-hidden grid grid-cols-1 sm:grid-cols-[175px_1fr] min-h-[340px]">
              {/* Mini Dark Sidebar */}
              <div className="hidden sm:flex flex-col justify-between bg-[#151621] p-4 text-white">
                <div>
                  <div className="flex items-center gap-2 mb-6 px-1">
                    <BrandMark size={24} />
                    <span className="text-[11px] font-bold tracking-[0.14em] uppercase">
                      StartupGen
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5 text-xs">
                    {['Dashboard', 'Projects', 'Validation', 'Research', 'Canvas', 'Finance'].map(
                      (item, idx) => (
                        <div
                          key={item}
                          className={`rounded-xl px-3 py-2 font-medium ${
                            idx === 0
                              ? 'bg-[#C8F928] text-[#151621] font-semibold'
                              : 'text-[#9EA5B8]'
                          }`}
                        >
                          {item}
                        </div>
                      )
                    )}
                  </div>
                </div>
                <div className="rounded-2xl bg-[#C8F928] p-3 text-[#151621]">
                  <p className="text-[10px] font-bold uppercase tracking-wider">AI Ready</p>
                  <p className="text-xs font-semibold mt-0.5 leading-snug">Export 12-section plan</p>
                </div>
              </div>

              {/* Mini Main Panel */}
              <div className="p-4 sm:p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base sm:text-xl font-semibold text-[#111318]">
                    Welcome back, Founder 👋
                  </h2>
                  <div className="inline-flex items-center gap-2 rounded-full bg-white border border-[#E6E8EE] px-2.5 py-1 text-[11px] font-medium">
                    <span className="w-5 h-5 rounded-full bg-[#C8F928]" />
                    <span className="hidden sm:inline">Workspace Live</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      label: 'Available capital',
                      value: '₹12,48,050',
                      delta: '+12.4%',
                      deltaColor: 'text-[#17B26A]',
                      color: '#17B26A',
                      pts: [10, 14, 12, 22, 19, 28, 30],
                    },
                    {
                      label: 'Projected revenue',
                      value: '₹4,83,200',
                      delta: '+8.1%',
                      deltaColor: 'text-[#EE46BC]',
                      color: '#EE46BC',
                      pts: [24, 19, 26, 15, 22, 16, 20],
                    },
                    {
                      label: 'Monthly fees & fixed',
                      value: '₹32,040',
                      delta: '-2.7%',
                      deltaColor: 'text-[#F79009]',
                      color: '#F79009',
                      pts: [14, 18, 22, 16, 20, 15, 13],
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="rounded-2xl bg-white border border-[#E6E8EE] p-3.5 shadow-card"
                    >
                      <p className="text-[10px] font-medium text-[#8A90A2]">{kpi.label}</p>
                      <div className="flex items-baseline gap-1.5 mt-1 mb-2">
                        <span className="text-base font-bold text-[#111318]">{kpi.value}</span>
                        <span className={`text-[10px] font-semibold ${kpi.deltaColor}`}>
                          {kpi.delta}
                        </span>
                      </div>
                      <Sparkline points={kpi.pts} color={kpi.color} height={24} />
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl bg-white border border-[#E6E8EE] p-4 shadow-card">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold text-[#111318]">
                      Deterministic financial scenarios
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#4F7F0F] bg-[#ECFAD4] rounded-full px-2 py-0.5">
                      <TrendingUp className="w-3 h-3" /> Break-even ready
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-4 items-end h-24 pt-2">
                    {[
                      { label: 'Low (0.7×)', h: '52%', bg: '#EEEAFD', txt: '₹3.38L' },
                      { label: 'Medium (1.0×)', h: '76%', bg: '#C8F928', txt: '₹4.83L' },
                      { label: 'High (1.4×)', h: '100%', bg: '#151621', txt: '₹6.76L' },
                    ].map((s) => (
                      <div key={s.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
                        <span className="text-[10px] font-bold text-[#111318]">{s.txt}</span>
                        <div className="w-full max-w-[96px] rounded-t-xl" style={{ height: s.h, backgroundColor: s.bg }} />
                        <span className="text-[10px] text-[#8A90A2] font-medium">{s.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8-Step Pipeline Section */}
      <section id="workflow" className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10 py-16 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <span className="inline-block rounded-full bg-[#ECFAD4] text-[#4F7F0F] px-3 py-1 text-xs font-semibold mb-3">
              End-to-End FastAPI Pipeline
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#111318]">
              Eight modular reports, one workspace
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#5A6070]">
            Every screen connects directly to your Phase 11 FastAPI routes with persistent MongoDB storage,
            force-refresh controls, and deterministic Python calculations.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {WORKFLOW_STEPS.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.step}
                className="rounded-3xl bg-[#F8F9FB] border border-[#E6E8EE] p-5 hover:bg-white hover:shadow-card transition"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${item.tint}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-[#8A90A2]">{item.step}</span>
                </div>
                <h3 className="text-base font-semibold text-[#111318]">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5A6070]">{item.desc}</p>
              </div>
            )
          })}
        </div>
      </section>

      {/* Electric-Lime CTA Banner (Payline Image 0) */}
      <section className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10 py-6">
        <div className="relative overflow-hidden rounded-[32px] bg-lime-hero bg-subtle-waves px-6 sm:px-12 py-16 sm:py-20 text-center shadow-card">
          <div className="hidden lg:block absolute left-10 top-1/2 -translate-y-1/2 w-52 -rotate-3">
            <MiniPurpleChart
              title="6-month revenue forecast"
              values={[30, 62, 40, 82, 56, 44]}
              labels={['J', 'A', 'S', 'O', 'N', 'D']}
            />
          </div>

          <div className="hidden lg:flex flex-col gap-3 absolute right-10 top-1/2 -translate-y-1/2 w-52 rotate-2">
            <div className="rounded-2xl bg-white p-3.5 shadow-float flex items-center gap-2.5 text-left">
              <div className="w-8 h-8 rounded-xl bg-[#EEEAFD] text-[#6E56CF] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#111318]">12-Section Plan</p>
                <p className="text-[10px] text-[#8A90A2]">Print &amp; JSON export</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white p-3.5 shadow-float flex items-center gap-2.5 text-left">
              <div className="w-8 h-8 rounded-xl bg-[#ECFAD4] text-[#4F7F0F] flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#111318]">Break-Even Engine</p>
                <p className="text-[10px] text-[#8A90A2]">Deterministic INR/USD</p>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex flex-col items-center max-w-xl mx-auto">
            <BrandMark size={44} inverted />
            <h2 className="mt-5 font-display text-4xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.08] text-[#111318]">
              Ready to get started?
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#232A14]">
              Create a free account and generate your first validated startup plan today.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="rounded-full bg-[#151621] px-7 py-3 text-sm font-semibold text-white hover:bg-[#232536] transition"
              >
                Create account
              </Link>
              <Link
                to="/login"
                className="rounded-full bg-white border border-[#151621] px-7 py-3 text-sm font-medium text-[#151621] hover:bg-[#F8F9FB] transition"
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Contact + Links + Companion Card + Lime Glow Footer */}
      <footer id="contact" className="relative mt-14 pt-10 pb-8 bg-lime-footer-glow overflow-hidden">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-12 border-b border-[#E6E8EE]/80">
            <span className="text-2xl sm:text-3xl font-medium text-[#111318]">Contact Us</span>
            <a
              href="mailto:hello@startupgen.ai"
              className="text-2xl sm:text-3xl font-medium text-[#111318] hover:text-[#4F7F0F] transition"
            >
              hello@startupgen.ai
            </a>
          </div>

          <div
            id="download"
            className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-10 py-12 items-start"
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-8">
              <div>
                <h4 className="text-sm font-semibold text-[#111318] mb-3.5">Platform</h4>
                <ul className="space-y-2.5 text-sm text-[#5A6070]">
                  <li><a href="#features" className="hover:text-[#111318]">Overview</a></li>
                  <li><a href="#workflow" className="hover:text-[#111318]">8-Step Pipeline</a></li>
                  <li><Link to="/register" className="hover:text-[#111318]">Create Account</Link></li>
                </ul>
              </div>
              <div>
                <h4 className="text-sm font-semibold text-[#111318] mb-3.5">Product</h4>
                <ul className="space-y-2.5 text-sm text-[#5A6070]">
                  <li><Link to="/dashboard" className="hover:text-[#111318]">Dashboard</Link></li>
                  <li><Link to="/projects" className="hover:text-[#111318]">Projects</Link></li>
                  <li><a href="/docs" className="hover:text-[#111318]">FastAPI Swagger</a></li>
                </ul>
              </div>
              <div>
                <h4 className="text-sm font-semibold text-[#111318] mb-3.5">Support</h4>
                <ul className="space-y-2.5 text-sm text-[#5A6070]">
                  <li><a href="/health" className="hover:text-[#111318]">API Health</a></li>
                  <li><a href="/ready" className="hover:text-[#111318]">DB Readiness</a></li>
                  <li><a href="mailto:hello@startupgen.ai" className="hover:text-[#111318]">Contact Us</a></li>
                </ul>
              </div>
            </div>

            <div className="rounded-3xl bg-white border border-[#E6E8EE] p-6 shadow-card flex items-center justify-between gap-6 w-full lg:w-[400px]">
              <div>
                <p className="text-base font-medium text-[#111318] leading-snug">
                  Responsive on
                  <br />
                  every device:
                </p>
                <div className="flex items-center gap-2.5 mt-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#151621] text-white px-3.5 py-2 text-[11px] font-medium">
                    <Smartphone className="w-3.5 h-3.5 text-[#C8F928]" /> Mobile
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F4F7] text-[#111318] px-3.5 py-2 text-[11px] font-medium">
                    Desktop
                  </span>
                </div>
              </div>
              <div className="w-24 rounded-2xl border-[3px] border-[#151621] bg-[#F8F9FB] p-2.5 shrink-0">
                <p className="text-[8px] font-medium text-[#8A90A2]">Feasibility</p>
                <p className="text-lg font-bold text-[#151621] leading-tight">86%</p>
                <span className="inline-block mt-1 rounded-full bg-[#C8F928] px-2 py-0.5 text-[7px] font-bold text-[#151621]">
                  Validated
                </span>
                <p className="mt-2 text-[9px] font-semibold text-[#6F2CF4]">₹4.83L / mo</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-4">
            <div className="flex items-center gap-3">
              <BrandMark size={36} />
              <span className="font-display font-bold text-3xl sm:text-5xl tracking-[0.16em] text-[#111318] uppercase">
                StartupGen
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-5 text-xs text-[#5A6070]">
              <span>Privacy Policy</span>
              <span>Terms of Service</span>
              <span>© 2026 StartupGen AI</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
