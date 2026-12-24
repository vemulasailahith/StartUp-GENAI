import { ArrowLeft, Loader2, Sparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { BrandMark } from '../components/BrandMark'
import { ErrorBanner } from '../components/UiPrimitives'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, login, register } = useAuth()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (user) {
    return <Navigate to="/dashboard" replace />
  }

  const isRegister = mode === 'register'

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

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex flex-col justify-center p-4 sm:p-6">
      <div className="mx-auto w-full max-w-4xl">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-[#5A6070] hover:text-[#111318] mb-5 transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back to home
        </Link>

        <div className="grid grid-cols-1 md:grid-cols-[1.05fr_1fr] rounded-[32px] bg-white border border-[#E6E8EE] overflow-hidden shadow-float">
          {/* Dark + Lime Visual Panel */}
          <div className="bg-[#151621] text-white p-8 sm:p-10 flex flex-col justify-between gap-10">
            <div>
              <div className="flex items-center gap-2.5">
                <BrandMark size={34} />
                <span className="font-display font-bold tracking-[0.16em] text-sm uppercase">
                  StartupGen
                </span>
              </div>
              <h1 className="mt-8 font-display text-3xl sm:text-4xl font-semibold leading-tight tracking-tight">
                {isRegister ? 'Launch your next venture with clarity.' : 'Welcome back, founder.'}
              </h1>
              <p className="mt-3 text-sm text-[#B4BAC9] leading-relaxed">
                Analyze ideas, validate fit, run Tavily-grounded market research, model deterministic
                unit economics, and export a 12-section business plan.
              </p>
            </div>

            <div className="rounded-2xl bg-[#C8F928] text-[#151621] p-5">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Connected to FastAPI
              </div>
              <p className="text-sm font-semibold leading-snug">
                JWT authentication with Argon2id hashing and MongoDB Atlas persistence.
              </p>
            </div>
          </div>

          {/* Auth Form Panel */}
          <div className="p-8 sm:p-10 flex flex-col justify-center">
            <h2 className="text-2xl font-semibold text-[#111318]">
              {isRegister ? 'Create your account' : 'Sign in to workspace'}
            </h2>
            <p className="mt-1.5 text-sm text-[#5A6070]">
              {isRegister ? (
                <>
                  Already have an account?{' '}
                  <Link to="/login" className="font-semibold text-[#111318] underline underline-offset-2">
                    Sign in
                  </Link>
                </>
              ) : (
                <>
                  New to StartupGen AI?{' '}
                  <Link to="/register" className="font-semibold text-[#111318] underline underline-offset-2">
                    Create account
                  </Link>
                </>
              )}
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {error && <ErrorBanner message={error} />}

              {isRegister && (
                <div>
                  <label className="block text-xs font-medium text-[#5A6070] mb-1.5">
                    Full name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Taylor Morgan"
                    className="w-full rounded-xl border border-[#E6E8EE] bg-[#F8F9FB] px-4 py-3 text-sm text-[#111318] focus:outline-none focus:border-[#151621] focus:bg-white transition"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#5A6070] mb-1.5">
                  Email address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="founder@startup.ai"
                  className="w-full rounded-xl border border-[#E6E8EE] bg-[#F8F9FB] px-4 py-3 text-sm text-[#111318] focus:outline-none focus:border-[#151621] focus:bg-white transition"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5A6070] mb-1.5">
                  Password {isRegister && <span className="text-[#8A90A2]">(min 8 chars)</span>}
                </label>
                <input
                  type="password"
                  required
                  minLength={isRegister ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#E6E8EE] bg-[#F8F9FB] px-4 py-3 text-sm text-[#111318] focus:outline-none focus:border-[#151621] focus:bg-white transition"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-[#151621] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#232536] disabled:opacity-60 transition cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isRegister ? 'Create Account' : 'Sign In'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
