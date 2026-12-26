import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { BrandMark } from '../components/ui/BrandMark'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { useAuth } from '../context/useAuth'

export function RegisterPage() {
  const { isAuthenticated, isLoading, register } = useAuth()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    const trimmedName = fullName.trim()
    const trimmedEmail = email.trim()

    if (!trimmedName) {
      setError('Please enter your full name.')
      return
    }
    if (!trimmedEmail) {
      setError('Please enter a valid email address.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await register({
        full_name: trimmedName,
        email: trimmedEmail,
        password,
      })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err.message || 'Unable to create your account. Please try again.')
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
            to="/login"
            className="text-[14px] font-medium text-[#e1e4cf] hover:text-white transition-colors"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[440px] animate-fade-up">
          <div className="mb-6">
            <p className="text-[12px] font-medium tracking-[0.1px] text-[#454839]">
              New Venture Workspace
            </p>
            <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.4px] text-[#11120f]">
              Create your StartupGen AI account
            </h1>
            <p className="mt-1.5 text-[14px] leading-[22px] text-[#454839]">
              Validate startup ideas, model INR finances, and generate investor
              deliverables.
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
                id="register-name"
                label="Full name"
                type="text"
                autoComplete="name"
                placeholder="Aarav Mehta"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />

              <Input
                id="register-email"
                label="Work email"
                type="email"
                autoComplete="email"
                placeholder="founder@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <Input
                id="register-password"
                label="Password"
                type="password"
                autoComplete="new-password"
                placeholder="Minimum 8 characters"
                hint="Use at least 8 characters."
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <Input
                id="register-confirm-password"
                label="Confirm password"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />

              <Button
                type="submit"
                size="lg"
                disabled={submitting}
                className="mt-2 w-full"
              >
                <span>{submitting ? 'Creating workspace...' : 'Create Free Workspace'}</span>
                {!submitting && <ArrowRight size={16} />}
              </Button>
            </form>
          </Card>

          <p className="mt-5 text-center text-[13px] text-[#454839]">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-medium text-[#11120f] underline underline-offset-4 hover:text-[#454839]"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
