import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { BrandMark } from '../components/BrandMark'
import { ErrorBanner } from '../components/UiPrimitives'
import { useAuth } from '../context/AuthContext'
import { api, ApiError } from '../lib/api'

const DEMO_FALLBACK_EMAIL = 'demo@startupgen.ai'
const DEMO_FALLBACK_PASS = 'DemoPass123!'

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, login, demoLogin, register } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)
  const [demoEnabled, setDemoEnabled] = useState(true)
  const [demoEmail, setDemoEmail] = useState(DEMO_FALLBACK_EMAIL)
  const [copiedField, setCopiedField] = useState<'email' | 'password' | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    api
      .demoInfo()
      .then((info) => {
        if (!alive) return
        setDemoEnabled(info.enabled)
        if (info.email) setDemoEmail(info.email)
      })
      .catch(() => {
        // Keep fallback info visible if backend is starting up.
      })
    return () => {
      alive = false
    }
  }, [])

  if (user) {
    return <Navigate to="/dashboard" replace />
  }

  const isRegister = mode === 'register'
  const highlightDemo = searchParams.get('demo') === '1'

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (isRegister && fullName.trim().length < 1) {
      setError('Please enter your full name.')
      return
    }
    if (isRegister && password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    setSubmitting(true)
    try {
      if (isRegister) {
        await register({ email: email.trim(), password, full_name: fullName.trim() })
      } else {
        await login({ email: email.trim(), password })
      }
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Authentication failed. Please try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDemoLogin() {
    setError(null)
    setDemoLoading(true)
    try {
      await demoLogin()
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Demo sign-in failed. Ensure the backend is running.'
      )
    } finally {
      setDemoLoading(false)
    }
  }

  async function copyValue(field: 'email' | 'password', value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedField(field)
      window.setTimeout(() => setCopiedField(null), 1500)
    } catch {
      // Ignore clipboard errors.
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] bg-white">
      {/* Left Obsidian Editorial Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-obsidian-glow text-white p-12 border-r border-white/10">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandMark size={32} inverted />
            <span className="font-display font-bold tracking-[0.14em] text-sm uppercase">
              StartupGen
            </span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9AA1B2] hover:text-white transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to site
          </Link>
        </div>

        <div className="max-w-lg space-y-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/10 px-3 py-1 text-[11px] font-medium text-[#C6F432]">
            <Sparkles className="w-3.5 h-3.5" /> AI Venture Validation Workspace
          </span>
          <h1 className="font-display text-4xl font-bold leading-[1.12] tracking-tight">
            {isRegister
              ? 'Turn your next idea into a validated venture plan.'
              : 'Welcome back to your founder command center.'}
          </h1>
          <p className="text-sm text-[#B4BAC9] leading-relaxed">
            Everything stays linked inside one workspace—idea analysis, SWOT, Tavily-grounded
            research, 9-block Business Model Canvas, exact financial modeling, and a 12-section
            business plan.
          </p>

          <ul className="space-y-3 pt-2">
            {[
              'Pre-seeded demo workspace ready for instant testing',
              'Deterministic Python Decimal break-even & scenario engine',
              'Argon2id + HS256 JWT authentication with MongoDB Atlas',
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5 text-xs text-[#D6DAE4]">
                <CheckCircle2 className="w-4 h-4 text-[#C6F432] shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-[11px] text-[#6F7687]">
          © 2026 StartupGen AI · FastAPI &amp; React Workspace
        </p>
      </div>

      {/* Right Auth Column */}
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16 bg-[#F9FAFB] lg:bg-white">
        <div className="w-full max-w-[420px] mx-auto space-y-6">
          <div className="lg:hidden flex items-center justify-between mb-2">
            <Link to="/" className="flex items-center gap-2">
              <BrandMark size={28} />
              <span className="font-display font-bold tracking-[0.12em] text-xs uppercase">
                StartupGen
              </span>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#525866]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Home
            </Link>
          </div>

          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1117]">
              {isRegister ? 'Create your account' : 'Sign in'}
            </h2>
            <p className="mt-1.5 text-sm text-[#525866]">
              {isRegister ? (
                <>
                  Already have an account?{' '}
                  <Link
                    to="/login"
                    className="font-semibold text-[#0F1117] underline underline-offset-4"
                  >
                    Sign in
                  </Link>
                </>
              ) : (
                <>
                  Don&apos;t have an account?{' '}
                  <Link
                    to="/register"
                    className="font-semibold text-[#0F1117] underline underline-offset-4"
                  >
                    Create one free
                  </Link>
                </>
              )}
            </p>
          </div>

          {/* One-Click Demo Account Card */}
          {demoEnabled && (
            <div
              className={`rounded-2xl border p-4 space-y-3 transition ${
                highlightDemo
                  ? 'bg-[#F0F9D4]/70 border-[#C6F432] ring-2 ring-[#C6F432]/40'
                  : 'bg-[#F6F7F9] border-[#E6E8EF]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#0F1117] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#3F6A08]" />
                    Pre-existing Demo Account
                  </p>
                  <p className="text-[11px] text-[#525866]">
                    Includes 2 sample projects &amp; saved reports
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDemoLogin}
                  disabled={demoLoading || submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C0D12] px-3.5 py-2 text-[11px] font-semibold text-[#C6F432] hover:bg-[#1E2130] disabled:opacity-60 transition cursor-pointer shrink-0"
                >
                  {demoLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{demoLoading ? 'Signing in...' : 'Try Demo'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => copyValue('email', demoEmail)}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white border border-[#E6E8EF] px-2.5 py-1.5 text-left hover:border-[#0C0D12]/30 cursor-pointer"
                  title="Copy demo email"
                >
                  <span className="truncate font-mono text-[#0F1117]">{demoEmail}</span>
                  {copiedField === 'email' ? (
                    <Check className="w-3 h-3 text-[#16A34A] shrink-0" />
                  ) : (
                    <Copy className="w-3 h-3 text-[#868C98] shrink-0" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => copyValue('password', DEMO_FALLBACK_PASS)}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white border border-[#E6E8EF] px-2.5 py-1.5 text-left hover:border-[#0C0D12]/30 cursor-pointer"
                  title="Copy demo password"
                >
                  <span className="truncate font-mono text-[#0F1117]">{DEMO_FALLBACK_PASS}</span>
                  {copiedField === 'password' ? (
                    <Check className="w-3 h-3 text-[#16A34A] shrink-0" />
                  ) : (
                    <Copy className="w-3 h-3 text-[#868C98] shrink-0" />
                  )}
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <ErrorBanner message={error} />}

            {isRegister && (
              <div>
                <label className="block text-xs font-semibold text-[#3B404C] mb-1.5">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-xl border border-[#E6E8EF] bg-[#F6F7F9] px-3.5 py-2.5 text-sm text-[#0F1117] focus:outline-none focus:border-[#0C0D12] focus:bg-white transition"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#3B404C] mb-1.5">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="founder@startup.ai"
                className="w-full rounded-xl border border-[#E6E8EF] bg-[#F6F7F9] px-3.5 py-2.5 text-sm text-[#0F1117] focus:outline-none focus:border-[#0C0D12] focus:bg-white transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3B404C] mb-1.5">
                Password{' '}
                {isRegister && <span className="font-normal text-[#868C98]">(min 8 chars)</span>}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={isRegister ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#E6E8EF] bg-[#F6F7F9] pl-3.5 pr-10 py-2.5 text-sm text-[#0F1117] focus:outline-none focus:border-[#0C0D12] focus:bg-white transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#868C98] hover:text-[#0F1117] cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || demoLoading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0C0D12] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1E2130] disabled:opacity-60 transition cursor-pointer shadow-card"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isRegister ? 'Create Account' : 'Sign In'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
