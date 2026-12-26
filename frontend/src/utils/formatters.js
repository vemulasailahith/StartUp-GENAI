export function formatDateTime(value) {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed)
}

export function formatStatusLabel(status) {
  if (!status || typeof status !== 'string') return 'Unknown'
  return status
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function getStatusBadgeVariant(status) {
  switch (status) {
    case 'validated':
    case 'completed':
      return 'lime'
    case 'analyzing':
    case 'in_progress':
      return 'dark-lime'
    default:
      return 'neutral'
  }
}

export function formatCurrency(amount, currency = 'INR') {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return '—'
  const code = typeof currency === 'string' && currency.length === 3 ? currency : 'INR'
  try {
    return new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0,
    }).format(amount)
  } catch {
    return `${code} ${amount.toLocaleString()}`
  }
}

