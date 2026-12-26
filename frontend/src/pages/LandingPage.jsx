import {
  ArrowRight,
  Columns3,
  IndianRupee,
  LayoutGrid,
  Menu,
  Rocket,
  TrendingUp,
  X,
  XCircle,
  Zap,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../components/ui/Badge'
import { BrandMark } from '../components/ui/BrandMark'
import { Button } from '../components/ui/Button'
import { useAuth } from '../context/useAuth'

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Submit your startup idea',
    desc: 'Describe the problem, target customer, and geography in plain language.',
    featured: false,
  },
  {
    num: '02',
    title: 'Analyze and validate the opportunity',
    desc: 'Receive a structured feasibility score, fit diagnosis, and risk audit.',
    featured: false,
  },
  {
    num: '03',
    title: 'Research the market and competitors',
    desc: 'Review industry sizing, customer personas, and competitor comparison tables.',
    featured: false,
  },
  {
    num: '04',
    title: 'Build your business model',
    desc: 'Populate your 9-block canvas, SWOT matrix, and INR financial projections.',
    featured: false,
  },
  {
    num: '05',
    title: 'Generate your business plan and pitch deck',
    desc: 'Export polished DOCX, PDF, and PPTX deliverables ready for investors.',
    featured: true,
  },
]

function HeroWorkspacePreview() {
  return (
    <div className="bg-[#20221c] border border-[#454839] rounded-[20px] p-5 sm:p-6 text-white animate-fade-up">
      {/* Top Workspace Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#454839] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#454839] bg-[#11120f] text-[#c8ff00]">
            <Rocket size={16} />
          </div>
          <div>
            <p className="text-[16px] font-medium leading-6 text-white">
              KisanLink Logistics
            </p>
            <p className="text-[12px] font-medium leading-4 tracking-[0.1px] text-[#e1e4cf]">
              Cold-Chain SaaS · Seed Stage
            </p>
          </div>
        </div>
        <Badge variant="lime">Validated</Badge>
      </div>

      {/* Validation Score + Market Research */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="flex items-center gap-4 rounded-xl border border-[#454839] bg-[#11120f] px-4 py-4">
          <div className="relative h-20 w-20 shrink-0">
            <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
              <circle
                cx="40"
                cy="40"
                r="32"
                fill="none"
                stroke="#20221c"
                strokeWidth="7"
              />
              <circle
                cx="40"
                cy="40"
                r="32"
                fill="none"
                stroke="#c8ff00"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray="201"
                strokeDashoffset="32"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center font-mono text-[20px] font-medium text-white">
              84
            </span>
          </div>
          <div>
            <p className="text-[12px] font-medium tracking-[0.1px] text-[#e1e4cf]">
              Validation Score
            </p>
            <p className="text-[16px] font-medium leading-6 text-[#c8ff00]">
              Strong Fit
            </p>
            <p className="text-[12px] font-medium leading-4 text-[#e1e4cf]">
              Problem-Solution: 91%
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#454839] bg-[#11120f] p-4">
          <div className="flex items-center justify-between">
            <p className="text-[12px] font-medium tracking-[0.1px] text-[#e1e4cf]">
              Market Research
            </p>
            <TrendingUp size={16} className="text-[#c8ff00]" />
          </div>
          <p className="font-mono text-[26px] sm:text-[28px] font-semibold leading-[34px] tracking-[-0.4px] text-white">
            ₹18,400 Cr
          </p>
          <p className="text-[12px] font-medium leading-4 tracking-[0.1px] text-[#e1e4cf]">
            SAM · 18.4% CAGR across Tier-2 hubs
          </p>
        </div>
      </div>

      {/* Financial Projection Preview */}
      <div className="mt-4 rounded-xl border border-[#454839] bg-[#11120f] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[12px] font-medium tracking-[0.1px] text-[#e1e4cf]">
              Financial Projection (Medium Case)
            </p>
            <p className="text-[16px] font-medium leading-6 text-white">
              Break-even in Month 14
            </p>
          </div>
          <span className="font-mono text-[14px] font-medium text-[#c8ff00]">
            +₹42.6L Y2 Net
          </span>
        </div>

        <div className="mt-3">
          <svg
            viewBox="0 0 460 110"
            className="w-full h-[108px]"
            role="img"
            aria-label="Projected revenue and cost break-even curve"
          >
            <defs>
              <linearGradient id="limeArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#c8ff00" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#c8ff00" stopOpacity="0" />
              </linearGradient>
            </defs>
            <line x1="0" y1="22" x2="460" y2="22" stroke="#20221c" strokeWidth="1" />
            <line x1="0" y1="56" x2="460" y2="56" stroke="#20221c" strokeWidth="1" />
            <line x1="0" y1="90" x2="460" y2="90" stroke="#20221c" strokeWidth="1" />

            {/* Cost curve */}
            <path
              d="M 8 78 Q 210 60 452 44"
              fill="none"
              stroke="#77796f"
              strokeWidth="1.75"
              strokeDasharray="4 4"
            />
            {/* Revenue fill + curve */}
            <path
              d="M 8 88 C 120 82 185 68 205 60 C 275 34 360 18 452 10 L 452 90 L 8 90 Z"
              fill="url(#limeArea)"
            />
            <path
              d="M 8 88 C 120 82 185 68 205 60 C 275 34 360 18 452 10"
              fill="none"
              stroke="#c8ff00"
              strokeWidth="2.25"
            />
            {/* Break-even point */}
            <circle
              cx="205"
              cy="60"
              r="5"
              fill="#11120f"
              stroke="#c8ff00"
              strokeWidth="2.5"
            />
          </svg>
          <div className="flex items-center justify-between text-[12px] text-[#77796f]">
            <span>M1</span>
            <span className="text-[#e1e4cf]">M14 Break-even</span>
            <span>M24</span>
          </div>
        </div>
      </div>

      {/* Business Plan & Pitch Deck */}
      <div className="mt-4 rounded-xl border border-[#454839] bg-[#11120f] p-4">
        <div className="flex items-center justify-between text-[14px]">
          <span className="font-medium text-white">Business Plan &amp; Pitch Deck</span>
          <span className="font-mono font-medium text-[#c8ff00]">88% Ready</span>
        </div>
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#20221c]">
          <div className="h-full w-[88%] rounded-full bg-[#c8ff00]" />
        </div>
        <div className="mt-2.5 flex items-center justify-between text-[12px] font-medium text-[#e1e4cf]">
          <span>9 of 10 sections generated</span>
          <span>PDF · DOCX · PPTX</span>
        </div>
      </div>
    </div>
  )
}

export function LandingPage() {
  const { isAuthenticated } = useAuth()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const primaryDestination = isAuthenticated ? '/dashboard' : '/register'

  return (
    <div className="min-h-screen bg-[#f7f8f3] text-[#11120f] flex flex-col">
      {/* Header - Top Navigation (Dark Minimal) */}
      <header className="sticky top-0 z-40 border-b border-[#20221c] bg-[#11120f]">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-4 sm:px-8">
          <Link to="/" className="focus:outline-none">
            <BrandMark lightText />
          </Link>

          <nav
            className="hidden md:flex items-center gap-8 text-[14px] font-medium text-[#e1e4cf]"
            aria-label="Primary navigation"
          >
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#solutions" className="hover:text-white transition-colors">
              Solutions
            </a>
            <a href="#pricing" className="hover:text-white transition-colors">
              Pricing
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            {isAuthenticated ? (
              <Link to="/dashboard">
                <Button size="sm">Open Workspace</Button>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3 py-2 text-[14px] font-medium text-[#e1e4cf] hover:text-white transition-colors"
                >
                  Sign In
                </Link>
                <Link to="/register">
                  <Button size="sm">Get Started</Button>
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden rounded-lg border border-[#454839] bg-[#20221c] p-2 text-white cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#20221c] bg-[#11120f] px-4 py-4 space-y-3">
            <div className="flex flex-col gap-2 text-[14px] font-medium text-[#e1e4cf]">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-white"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-white"
              >
                How It Works
              </a>
              <a
                href="#solutions"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-white"
              >
                Solutions
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-white"
              >
                Pricing
              </a>
            </div>
            <div className="flex flex-col gap-2 pt-2 border-t border-[#20221c]">
              {isAuthenticated ? (
                <Link to="/dashboard" onClick={() => setMobileMenuOpen(false)}>
                  <Button className="w-full">Open Workspace</Button>
                </Link>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="secondary" className="w-full">
                      Sign In
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                    <Button className="w-full">Get Started</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="bg-[#11120f] py-16 sm:py-20 lg:py-24">
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 lg:grid-cols-12 gap-12 items-center px-4 sm:px-8">
            <div className="lg:col-span-6 flex flex-col items-start gap-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#454839] bg-[#20221c] px-4 py-1.5">
                <span className="h-2 w-2 rounded-full bg-[#c8ff00]" />
                <span className="text-[12px] font-medium tracking-[0.1px] text-[#d9ff75]">
                  AI Venture Validation &amp; Planning
                </span>
              </div>

              <div className="space-y-5">
                <h1 className="text-[42px] sm:text-[56px] lg:text-[64px] font-semibold leading-[1.12] tracking-[-1.5px] text-white">
                  Your Next Big Idea Starts Here.
                </h1>
                <p className="max-w-[540px] text-[16px] sm:text-[18px] font-normal leading-[29px] text-[#e1e4cf]">
                  From your first startup idea to a validated business plan, turn your
                  vision into a business with intelligent AI assistance.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <Link to={primaryDestination}>
                  <Button size="lg">
                    <span>Start Building</span>
                    <ArrowRight size={16} />
                  </Button>
                </Link>
                <a href="#features">
                  <Button variant="secondary" size="lg">
                    Explore Features
                  </Button>
                </a>
              </div>

              <div className="w-full border-t border-[#20221c] pt-6 grid grid-cols-3 gap-4 sm:gap-6">
                <div>
                  <p className="font-mono text-[24px] sm:text-[28px] font-semibold leading-[34px] tracking-[-0.4px] text-white">
                    10+
                  </p>
                  <p className="text-[12px] font-medium leading-4 tracking-[0.1px] text-[#e1e4cf]">
                    Venture Modules
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[24px] sm:text-[28px] font-semibold leading-[34px] tracking-[-0.4px] text-white">
                    3 min
                  </p>
                  <p className="text-[12px] font-medium leading-4 tracking-[0.1px] text-[#e1e4cf]">
                    Initial Validation
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[24px] sm:text-[28px] font-semibold leading-[34px] tracking-[-0.4px] text-white">
                    INR
                  </p>
                  <p className="text-[12px] font-medium leading-4 tracking-[0.1px] text-[#e1e4cf]">
                    Financial Modeling
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroWorkspacePreview />
            </div>
          </div>
        </section>

        {/* Problem & Solution Split Section */}
        <section
          id="solutions"
          className="bg-[#f7f8f3] border-b border-[#e5e7df] py-20 lg:py-24"
        >
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 lg:grid-cols-12 gap-12 items-start px-4 sm:px-8">
            <div className="lg:col-span-5 flex flex-col gap-4">
              <p className="text-[12px] font-medium tracking-[0.1px] text-[#454839]">
                Why founders stall
              </p>
              <h2 className="text-[36px] sm:text-[48px] font-semibold leading-[1.16] tracking-[-0.85px] text-[#11120f]">
                Great ideas fail when planning stays fragmented.
              </h2>
              <p className="text-[16px] leading-[27px] text-[#454839]">
                Founders spend weeks stitching together spreadsheets, disconnected
                competitor notes, and static slide templates before testing whether
                the unit economics actually work.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="rounded-xl border border-[#e5e7df] bg-white p-6 flex flex-col gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#eff1e8] text-[#454839]">
                  <XCircle size={20} />
                </div>
                <h3 className="text-[20px] font-medium leading-7 tracking-[-0.15px] text-[#11120f]">
                  Before StartupGen AI
                </h3>
                <p className="text-[14px] leading-[23px] text-[#454839]">
                  Unstructured intuition, generic market guesses, and hours lost
                  formatting financial models and investor decks manually.
                </p>
              </div>

              <div className="rounded-xl border border-[#20221c] bg-[#11120f] p-6 flex flex-col gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#c8ff00] text-[#11120f]">
                  <Zap size={20} />
                </div>
                <h3 className="text-[20px] font-medium leading-7 tracking-[-0.15px] text-white">
                  With StartupGen AI
                </h3>
                <p className="text-[14px] leading-[23px] text-[#e1e4cf]">
                  One connected workspace that validates feasibility, benchmarks
                  competitors, models INR cashflows, and compiles investor-ready
                  exports.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section (Varied Editorial Layouts, All 10 Capabilities) */}
        <section
          id="features"
          className="bg-white border-b border-[#e5e7df] py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1280px] px-4 sm:px-8 flex flex-col gap-12 lg:gap-16">
            <div className="max-w-[672px] flex flex-col gap-3">
              <p className="text-[12px] font-medium tracking-[0.1px] text-[#454839]">
                Platform Capabilities
              </p>
              <h2 className="text-[36px] sm:text-[48px] font-semibold leading-[1.16] tracking-[-0.85px] text-[#11120f]">
                Ten integrated engines from first spark to investor room.
              </h2>
            </div>

            {/* Band 1: Asymmetric 7/5 Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-7 rounded-2xl border border-[#e5e7df] bg-[#f7f8f3] p-8 flex flex-col justify-between gap-6">
                <div className="flex flex-col items-start gap-3">
                  <Badge variant="dark-lime">01 · Validation Core</Badge>
                  <h3 className="text-[28px] sm:text-[32px] font-semibold leading-10 tracking-[-0.4px] text-[#11120f]">
                    AI Idea Analysis &amp; Idea Validation
                  </h3>
                  <p className="text-[16px] leading-[27px] text-[#454839]">
                    Deconstruct your problem statement, USP, and target segments,
                    then receive a weighted Feasibility Score with explicit
                    strengths, risks, and problem-solution fit diagnostics.
                  </p>
                </div>

                <div className="border-t border-[#e5e7df] pt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <p className="font-mono text-[20px] font-medium leading-7 tracking-[-0.15px] text-[#11120f]">
                      91%
                    </p>
                    <p className="text-[12px] font-medium text-[#454839]">
                      Problem Fit
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[20px] font-medium leading-7 tracking-[-0.15px] text-[#11120f]">
                      84/100
                    </p>
                    <p className="text-[12px] font-medium text-[#454839]">
                      Feasibility
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[20px] font-medium leading-7 tracking-[-0.15px] text-[#11120f]">
                      High
                    </p>
                    <p className="text-[12px] font-medium text-[#454839]">
                      Defensibility
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[20px] font-medium leading-7 tracking-[-0.15px] text-[#11120f]">
                      12
                    </p>
                    <p className="text-[12px] font-medium text-[#454839]">
                      Risk Flags
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-[#11120f] p-8 flex flex-col justify-between gap-6">
                <div className="flex flex-col items-start gap-3">
                  <span className="inline-flex items-center rounded-full bg-[#20221c] px-3 py-1 text-[12px] font-medium text-[#c8ff00]">
                    02 · Market Intelligence
                  </span>
                  <h3 className="text-[24px] font-semibold leading-8 tracking-[-0.25px] text-white">
                    Market Research &amp; Competitor Analysis
                  </h3>
                  <p className="text-[14px] leading-[23px] text-[#e1e4cf]">
                    Map industry trends, customer personas, and side-by-side
                    competitor feature tables to uncover underserved market gaps.
                  </p>
                </div>

                <div className="rounded-lg border border-[#454839] bg-[#20221c] p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[12px] font-medium">
                    <span className="text-[#e1e4cf]">Direct Competitors Tracked</span>
                    <span className="font-mono text-[#c8ff00]">6 Benchmarks</span>
                  </div>
                  <div className="flex items-center justify-between text-[12px] font-medium">
                    <span className="text-[#e1e4cf]">Verified Research Citations</span>
                    <span className="font-mono text-white">14 Sources</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Band 2: Interactive Strategy Matrix */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-xl border border-[#e5e7df] bg-[#f7f8f3] p-6 flex flex-col gap-3">
                <LayoutGrid size={20} className="text-[#11120f]" />
                <h3 className="text-[20px] font-medium leading-7 tracking-[-0.15px] text-[#11120f]">
                  SWOT Analysis
                </h3>
                <p className="text-[14px] leading-[23px] text-[#454839]">
                  Structured four-quadrant synthesis of internal strengths,
                  operational weaknesses, external tailwinds, and execution
                  threats.
                </p>
              </div>

              <div className="rounded-xl border border-[#e5e7df] bg-[#f7f8f3] p-6 flex flex-col gap-3">
                <Columns3 size={20} className="text-[#11120f]" />
                <h3 className="text-[20px] font-medium leading-7 tracking-[-0.15px] text-[#11120f]">
                  Business Model Canvas
                </h3>
                <p className="text-[14px] leading-[23px] text-[#454839]">
                  All nine strategic building blocks—from Customer Segments and
                  Channels to Revenue Streams and Cost Structure—mapped in one
                  view.
                </p>
              </div>

              <div className="rounded-xl border border-[#e5e7df] bg-[#f7f8f3] p-6 flex flex-col gap-3">
                <IndianRupee size={20} className="text-[#11120f]" />
                <h3 className="text-[20px] font-medium leading-7 tracking-[-0.15px] text-[#11120f]">
                  Financial Planning
                </h3>
                <p className="text-[14px] leading-[23px] text-[#454839]">
                  Model setup costs, monthly burn, pricing, break-even timelines,
                  and Low/Medium/High scenarios in INR.
                </p>
              </div>
            </div>

            {/* Band 3: Full-Width Editorial Row */}
            <div className="rounded-2xl border border-[#e5e7df] bg-[#eff1e8] p-8 grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="flex flex-col gap-2">
                <h3 className="text-[20px] font-medium leading-7 tracking-[-0.15px] text-[#11120f]">
                  Business Plan Generator
                </h3>
                <p className="text-[14px] leading-[23px] text-[#454839]">
                  Executive-ready document layout with section navigation and
                  one-click PDF and DOCX exports.
                </p>
              </div>

              <div className="md:border-l md:border-[#e5e7df] md:pl-8 flex flex-col gap-2">
                <h3 className="text-[20px] font-medium leading-7 tracking-[-0.15px] text-[#11120f]">
                  AI Mentor
                </h3>
                <p className="text-[14px] leading-[23px] text-[#454839]">
                  Context-aware venture advisor anchored to your project&apos;s
                  financials, competitors, and validation gaps.
                </p>
              </div>

              <div className="md:border-l md:border-[#e5e7df] md:pl-8 flex flex-col gap-2">
                <h3 className="text-[20px] font-medium leading-7 tracking-[-0.15px] text-[#11120f]">
                  Pitch Deck Generator
                </h3>
                <p className="text-[14px] leading-[23px] text-[#454839]">
                  Slide-by-slide investor narrative with speaker notes and clean
                  PPTX export.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works (5-Step Progression) */}
        <section
          id="how-it-works"
          className="bg-[#f7f8f3] border-b border-[#e5e7df] py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1280px] px-4 sm:px-8 flex flex-col gap-12">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <p className="text-[12px] font-medium tracking-[0.1px] text-[#454839]">
                  Workflow
                </p>
                <h2 className="mt-1 text-[36px] sm:text-[48px] font-semibold leading-[1.16] tracking-[-0.85px] text-[#11120f]">
                  How StartupGen AI works
                </h2>
              </div>
              <p className="max-w-[448px] text-[14px] leading-[23px] text-[#454839]">
                Five structured stages take an early concept from raw hypothesis
                to an investor-ready venture package.
              </p>
            </div>

            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
              {WORKFLOW_STEPS.map((step) => (
                <li
                  key={step.num}
                  className={`rounded-xl border p-6 flex flex-col gap-3 ${
                    step.featured
                      ? 'border-[#20221c] bg-[#11120f] text-white'
                      : 'border-[#e5e7df] bg-white text-[#11120f]'
                  }`}
                >
                  <span
                    className={`font-mono text-[14px] font-medium ${
                      step.featured ? 'text-[#c8ff00]' : 'text-[#454839]'
                    }`}
                  >
                    {step.num}
                  </span>
                  <h3 className="text-[16px] font-medium leading-6">
                    {step.title}
                  </h3>
                  <p
                    className={`text-[14px] leading-[23px] ${
                      step.featured ? 'text-[#e1e4cf]' : 'text-[#454839]'
                    }`}
                  >
                    {step.desc}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Pricing Preview */}
        <section
          id="pricing"
          className="bg-white border-b border-[#e5e7df] py-16 lg:py-20"
        >
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 lg:grid-cols-12 gap-8 items-center px-4 sm:px-8">
            <div className="lg:col-span-5 flex flex-col gap-3">
              <p className="text-[12px] font-medium tracking-[0.1px] text-[#454839]">
                Transparent Plans
              </p>
              <h2 className="text-[30px] sm:text-[32px] font-semibold leading-10 tracking-[-0.4px] text-[#11120f]">
                Built for solo founders and venture studios.
              </h2>
              <p className="text-[14px] leading-[23px] text-[#454839]">
                Start validating your first venture free. Upgrade when you need
                unlimited INR scenarios, DOCX/PPTX exports, and continuous AI
                Mentor sessions.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="rounded-xl border border-[#e5e7df] bg-[#f7f8f3] p-6 flex flex-col justify-between gap-6">
                <div className="flex flex-col gap-2">
                  <h3 className="text-[20px] font-medium leading-7 tracking-[-0.15px] text-[#11120f]">
                    Founder Starter
                  </h3>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono text-[28px] font-semibold leading-[34px] tracking-[-0.4px] text-[#11120f]">
                      ₹0
                    </span>
                    <span className="text-[12px] font-medium text-[#454839]">
                      / month
                    </span>
                  </div>
                  <p className="pt-1 text-[14px] leading-[23px] text-[#454839]">
                    1 active startup project, Idea Validation, SWOT, and Business
                    Model Canvas.
                  </p>
                </div>
                <Link to={primaryDestination}>
                  <Button variant="outline" className="w-full">
                    Start Free
                  </Button>
                </Link>
              </div>

              <div className="rounded-xl border border-[#20221c] bg-[#11120f] p-6 flex flex-col justify-between gap-6">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[20px] font-medium leading-7 tracking-[-0.15px] text-white">
                      Venture Pro
                    </h3>
                    <Badge variant="lime" className="px-2.5 py-0.5">
                      Popular
                    </Badge>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono text-[28px] font-semibold leading-[34px] tracking-[-0.4px] text-[#c8ff00]">
                      ₹1,999
                    </span>
                    <span className="text-[12px] font-medium text-[#e1e4cf]">
                      / month
                    </span>
                  </div>
                  <p className="pt-1 text-[14px] leading-[23px] text-[#e1e4cf]">
                    Unlimited ventures, INR Financial Scenarios, AI Mentor,
                    PDF/DOCX/PPTX exports.
                  </p>
                </div>
                <Link to={primaryDestination}>
                  <Button className="w-full">Start 14-Day Trial</Button>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="bg-[#11120f] py-20 lg:py-24 px-4 sm:px-8">
          <div className="mx-auto max-w-[896px] flex flex-col items-center text-center gap-6">
            <h2 className="text-[36px] sm:text-[48px] font-semibold leading-[1.16] tracking-[-0.85px] text-white">
              Stop wondering. Start building.
            </h2>
            <p className="max-w-[576px] text-[16px] leading-[27px] text-[#e1e4cf]">
              Turn your raw startup hypothesis into a validated business plan,
              financial model, and investor pitch deck today.
            </p>
            <Link to={primaryDestination}>
              <Button size="lg">
                <span>Create Free Venture Workspace</span>
                <ArrowRight size={16} />
              </Button>
            </Link>
          </div>
        </section>
      </main>

      {/* Minimal Dark Footer */}
      <footer className="bg-[#11120f] border-t border-[#20221c] py-12">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="flex flex-col gap-3">
            <BrandMark lightText />
            <p className="text-[14px] leading-[23px] text-[#e1e4cf]">
              AI-powered startup idea validation and business planning platform.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-[14px] font-medium text-white">Product</p>
            <a href="#features" className="text-[14px] leading-[23px] text-[#e1e4cf] hover:text-white">
              Idea Validation
            </a>
            <a href="#features" className="text-[14px] leading-[23px] text-[#e1e4cf] hover:text-white">
              Financial Planning
            </a>
            <a href="#features" className="text-[14px] leading-[23px] text-[#e1e4cf] hover:text-white">
              Pitch Deck Generator
            </a>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-[14px] font-medium text-white">Resources</p>
            <a href="#how-it-works" className="text-[14px] leading-[23px] text-[#e1e4cf] hover:text-white">
              How It Works
            </a>
            <a href="#pricing" className="text-[14px] leading-[23px] text-[#e1e4cf] hover:text-white">
              Pricing
            </a>
            <a href="#solutions" className="text-[14px] leading-[23px] text-[#e1e4cf] hover:text-white">
              Methodology
            </a>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-[14px] font-medium text-white">Contact</p>
            <p className="text-[14px] leading-[23px] text-[#e1e4cf]">
              hello@startupgen.ai
            </p>
            <p className="text-[14px] leading-[23px] text-[#e1e4cf]">
              Bengaluru · San Francisco
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
