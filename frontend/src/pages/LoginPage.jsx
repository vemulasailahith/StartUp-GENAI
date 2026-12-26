import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { BrandMark } from '../components/ui/BrandMark'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { useAuth } from '../context/useAuth'

export function LoginPage() {
  const { isAuthenticated, isLoading, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTarget = location.state?.from?.pathname || '/dashboard'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!isLoading && isAuthenticated) {
    return <Navigate to={redirectTarget} replace />
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setError('Please enter both your email and password.')
      return
    }

    setSubmitting(true)
    try {
      await login({ email: trimmedEmail, password })
      navigate(redirectTarget, { replace: true })
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f8f3] flex flex-col">
      <header className="bg-[#11120f] border-b border-[#20221c]">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-4 sm:px-8">
          <Link to="/" className="focus:outline-none">
            <BrandMark lightText />
          </Link>
          <Link
            to="/register"
            className="text-[14px] font-medium text-[#e1e4cf] hover:text-white transition-colors"
          >
            Create account
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[420px] animate-fade-up">
          <div className="mb-6">
            <p className="text-[12px] font-medium tracking-[0.1px] text-[#454839]">
              Founder Access
            </p>
            <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.4px] text-[#11120f]">
              Sign in to your workspace
            </h1>
            <p className="mt-1.5 text-[14px] leading-[22px] text-[#454839]">
              Access your startup projects, financial models, and AI Mentor.
            </p>
          </div>

          <Card surface="white" className="p-6 sm:p-7">
            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
                >
                  {error}
                </div>
              )}

              <Input
                id="login-email"
                label="Email address"
                type="email"
                autoComplete="email"
                placeholder="founder@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <Input
                id="login-password"
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <Button
                type="submit"
                variant="dark"
                size="lg"
                disabled={submitting}
                className="mt-2 w-full"
              >
                <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                {!submitting && <ArrowRight size={16} />}
              </Button>
            </form>
          </Card>

          <p className="mt-5 text-center text-[13px] text-[#454839]">
            New to StartupGen AI?{' '}
            <Link
              to="/register"
              className="font-medium text-[#11120f] underline underline-offset-4 hover:text-[#454839]"
            >
              Create a free workspace
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
