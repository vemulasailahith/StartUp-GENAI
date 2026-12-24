import type { ProjectStatus } from '../types/api'

export function formatMoney(amount: number, currency = 'INR'): string {
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: currency || 'INR',
      maximumFractionDigits: Math.abs(amount) >= 1000 ? 0 : 2,
    }).format(amount)
  } catch {
    return `${currency} ${amount.toLocaleString()}`
  }
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

export function formatRelative(value: string | null | undefined): string {
  if (!value) return 'Just now'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const diffMs = Date.now() - date.getTime()
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 30) return `${days}d ago`
  return formatDate(value)
}

export const STATUS_META: Record<
  string,
  { label: string; bg: string; text: string; progress: number }
> = {
  draft: { label: 'Draft', bg: 'bg-canvas', text: 'text-ink-soft', progress: 15 },
  analyzing: { label: 'Analyzing', bg: 'bg-purple-soft', text: 'text-purple', progress: 42 },
  validated: { label: 'Validated', bg: 'bg-lime-soft', text: 'text-lime-deep', progress: 68 },
  in_progress: { label: 'In progress', bg: 'bg-amber-soft', text: 'text-amber-deep', progress: 78 },
  completed: { label: 'Completed', bg: 'bg-mint', text: 'text-mint-deep', progress: 100 },
  archived: { label: 'Archived', bg: 'bg-[#eef0f4]', text: 'text-ink-muted', progress: 100 },
}

export const ALL_PROJECT_STATUSES: ProjectStatus[] = [
  'draft',
  'analyzing',
  'validated',
  'in_progress',
  'completed',
  'archived',
]

export function getStatusMeta(status: string) {
  return (
    STATUS_META[status] ?? {
      label: status.replace(/_/g, ' '),
      bg: 'bg-canvas',
      text: 'text-ink-soft',
      progress: 20,
    }
  )
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'SG'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}
