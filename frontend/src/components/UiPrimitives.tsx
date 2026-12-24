import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Sparkles,
} from 'lucide-react'
import {
  useMemo,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { cn } from '../lib/cn'
import { getStatusMeta } from '../lib/format'
import { ProgressRing } from './Charts'

/* -------------------------------------------------------------------------- */
/*  Buttons                                                                   */
/* -------------------------------------------------------------------------- */

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'on-dark' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer'

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-white hover:bg-ink-3',
  accent: 'bg-lime text-ink hover:bg-lime-hover',
  secondary: 'bg-surface border border-line text-ink hover:bg-canvas',
  ghost: 'text-ink-soft hover:bg-canvas hover:text-ink',
  'on-dark': 'bg-white/10 text-white hover:bg-white/20',
  danger: 'bg-danger text-white hover:bg-[#b42318]',
}

const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: 'px-3.5 py-1.5 text-xs',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-7 py-3.5 text-sm',
}

export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string
): string {
  return cn(BUTTON_BASE, BUTTON_VARIANT[variant], BUTTON_SIZE[size], className)
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  children,
  className,
  disabled,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  icon?: ReactNode
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={buttonClass(variant, size, className)}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : icon}
      {children}
    </button>
  )
}

export function IconButton({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'secondary' | 'ghost' | 'danger' | 'purple'
  size?: 'sm' | 'md'
}) {
  const variants = {
    secondary: 'bg-surface border border-line text-ink-soft hover:bg-canvas hover:text-ink',
    ghost: 'text-ink-soft hover:bg-canvas hover:text-ink',
    danger: 'bg-surface border border-line text-ink-soft hover:bg-danger-soft hover:text-danger',
    purple: 'bg-surface border border-line text-ink-soft hover:bg-purple-soft hover:text-purple',
  }
  const sizes = {
    sm: 'w-8 h-8',
    md: 'w-9 h-9',
  }
  return (
    <button
      type={type}
      className={cn(
        'rounded-full flex items-center justify-center transition cursor-pointer shrink-0',
        variants[variant],
        sizes[size],
        className
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/* -------------------------------------------------------------------------- */
/*  Badges                                                                    */
/* -------------------------------------------------------------------------- */

export type Tone = 'neutral' | 'muted' | 'lime' | 'mint' | 'purple' | 'amber' | 'rose'

const BADGE_TONE: Record<Tone | 'dark' | 'outline', string> = {
  neutral: 'bg-canvas text-ink-soft border border-line',
  muted: 'bg-[#eef0f4] text-ink-muted',
  lime: 'bg-lime-soft text-lime-deep',
  mint: 'bg-mint text-mint-deep',
  purple: 'bg-purple-soft text-purple',
  amber: 'bg-amber-soft text-amber-deep',
  rose: 'bg-rose-soft text-rose-deep',
  dark: 'bg-lime text-ink',
  outline: 'bg-white/10 text-white border border-white/15',
}

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: Tone | 'dark' | 'outline'
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap',
        BADGE_TONE[tone],
        className
      )}
    >
      {children}
    </span>
  )
}

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const meta = getStatusMeta(status)
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap',
        meta.bg,
        meta.text
      )}
    >
      {label ?? meta.label}
    </span>
  )
}

/* -------------------------------------------------------------------------- */
/*  Surfaces                                                                  */
/* -------------------------------------------------------------------------- */

export function Card({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('rounded-3xl bg-surface border border-line shadow-card', className)}>
      {children}
    </section>
  )
}

const INFO_TONE: Record<Tone, string> = {
  neutral: 'bg-surface border-line',
  muted: 'bg-canvas border-line',
  lime: 'bg-lime-soft/70 border-line',
  mint: 'bg-mint/70 border-line',
  purple: 'bg-purple-soft/70 border-line',
  amber: 'bg-amber-soft/70 border-line',
  rose: 'bg-rose-soft/70 border-line',
}

export function InfoCard({
  title,
  items,
  tone = 'neutral',
  icon,
  className,
  emptyLabel = 'None listed.',
}: {
  title: string
  items: string[]
  tone?: Tone
  icon?: ReactNode
  className?: string
  emptyLabel?: string
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border p-5 shadow-card',
        INFO_TONE[tone],
        className
      )}
    >
      <div className="flex items-center gap-2 mb-3">
        {icon && <span className="text-ink-soft shrink-0">{icon}</span>}
        <h4 className="text-sm font-semibold text-ink">{title}</h4>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-ink-muted">{emptyLabel}</p>
      ) : (
        <ul className="space-y-2 text-xs text-ink-soft leading-relaxed list-disc pl-4">
          {items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Feedback                                                                  */
/* -------------------------------------------------------------------------- */

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-2xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-[#b42318]">
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
        <p className="break-words">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-full bg-surface border border-danger/20 px-3 py-1 text-xs font-semibold text-[#b42318] hover:bg-[#fee4e2] cursor-pointer"
        >
          Retry
        </button>
      )}
    </div>
  )
}

export function LoadingCard({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 rounded-3xl border border-line bg-surface p-10 text-sm text-ink-soft shadow-card">
      <Loader2 className="w-4 h-4 animate-spin text-purple" />
      <span>{label}</span>
    </div>
  )
}

export function EmptyModuleState({
  title,
  description,
  actionLabel,
  loading,
  onAction,
  icon,
}: {
  title: string
  description: string
  actionLabel: string
  loading?: boolean
  onAction: () => void
  icon?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-14 shadow-card">
      <div className="w-12 h-12 rounded-2xl bg-lime-soft text-lime-deep flex items-center justify-center mb-4">
        {icon ?? <Sparkles className="w-5 h-5" />}
      </div>
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-ink-soft leading-relaxed">{description}</p>
      <Button
        onClick={onAction}
        loading={loading}
        variant="primary"
        className="mt-6"
        icon={<Sparkles className="w-4 h-4 text-lime" />}
      >
        {loading ? 'Generating...' : actionLabel}
      </Button>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Report hero (shared across every AI module)                               */
/* -------------------------------------------------------------------------- */

export function ReportHero({
  icon,
  eyebrow,
  title,
  description,
  meta,
  score,
  actions,
  footer,
}: {
  icon?: ReactNode
  eyebrow: string
  title: string
  description?: string
  meta?: string
  score?: { value: number; label: string }
  actions?: ReactNode
  footer?: ReactNode
}) {
  return (
    <section className="rounded-3xl bg-ink text-white p-6 sm:p-7 shadow-card">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
        <div className="max-w-3xl min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-lime">
              {icon}
              {eyebrow}
            </span>
            {meta && <span className="text-[11px] text-white/45">{meta}</span>}
          </div>
          <h3 className="font-display text-lg sm:text-xl font-semibold tracking-tight">
            {title}
          </h3>
          {description && (
            <p className="text-sm text-white/70 leading-relaxed whitespace-pre-line">
              {description}
            </p>
          )}
          {footer}
        </div>

        {(score || actions) && (
          <div className="flex flex-col items-stretch sm:items-end gap-3 shrink-0">
            {score && (
              <div className="rounded-2xl bg-white/[0.06] border border-white/10 px-5 py-4 flex items-center gap-4">
                <ProgressRing
                  percent={score.value}
                  size={56}
                  strokeWidth={6}
                  color="#c8f928"
                  track="rgba(255,255,255,0.14)"
                />
                <div>
                  <p className="text-xl font-bold text-lime leading-none">{score.value}/100</p>
                  <p className="mt-1.5 text-[10px] uppercase tracking-wider text-white/50">
                    {score.label}
                  </p>
                </div>
              </div>
            )}
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
        )}
      </div>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/*  Form controls                                                             */
/* -------------------------------------------------------------------------- */

export const inputClass =
  'w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink focus:bg-surface transition'

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string
  hint?: string
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cn('block', className)}>
      <span className="flex items-center justify-between gap-2 text-xs font-medium text-ink-soft mb-1.5">
        <span>{label}</span>
        {hint && <span className="text-ink-muted font-normal">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputClass, className)} {...rest} />
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputClass, 'resize-y', className)} {...rest} />
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(inputClass, 'cursor-pointer', className)} {...rest}>
      {children}
    </select>
  )
}

/* -------------------------------------------------------------------------- */
/*  Calendar                                                                  */
/* -------------------------------------------------------------------------- */

export function MiniCalendar() {
  const [cursor, setCursor] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const today = new Date()

  const { label, cells } = useMemo(() => {
    const year = cursor.getFullYear()
    const month = cursor.getMonth()
    const label = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(cursor)
    const firstDow = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const prevMonthDays = new Date(year, month, 0).getDate()

    const list: Array<{ day: number; inMonth: boolean; isToday: boolean }> = []
    for (let i = firstDow - 1; i >= 0; i--) {
      list.push({ day: prevMonthDays - i, inMonth: false, isToday: false })
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const isToday =
        year === today.getFullYear() && month === today.getMonth() && d === today.getDate()
      list.push({ day: d, inMonth: true, isToday })
    }
    const remainder = (7 - (list.length % 7)) % 7
    for (let d = 1; d <= remainder; d++) {
      list.push({ day: d, inMonth: false, isToday: false })
    }
    return { label, cells: list }
  }, [cursor, today])

  return (
    <div className="rounded-3xl bg-surface border border-line p-5 shadow-card">
      <div className="flex items-center justify-between mb-4">
        <IconButton
          variant="ghost"
          size="sm"
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
          aria-label="Previous month"
        >
          <ChevronLeft className="w-4 h-4" />
        </IconButton>
        <span className="text-sm font-semibold text-ink">{label}</span>
        <IconButton
          variant="ghost"
          size="sm"
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          aria-label="Next month"
        >
          <ChevronRight className="w-4 h-4" />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center mb-1.5">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <span key={`${d}-${i}`} className="text-[10px] font-semibold text-ink-muted">
            {d}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {cells.map((c, idx) => (
          <div key={idx} className="flex items-center justify-center h-7">
            <span
              className={cn(
                'inline-flex items-center justify-center w-7 h-7 rounded-full text-[11px] font-medium',
                c.isToday
                  ? 'bg-lime text-ink font-bold shadow-sm'
                  : c.inMonth
                    ? 'text-ink'
                    : 'text-line-strong'
              )}
            >
              {c.day}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
