export const DEV_DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'

function isLoopbackHostname(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost')) return true
  if (host === '0.0.0.0' || host === '::' || host === '::1') return true
  if (/^127(?:\.\d{1,3}){3}$/.test(host)) return true
  if (host === '0:0:0:0:0:0:0:1' || host === '::ffff:127.0.0.1') return true
  return false
}

export function resolveApiBaseUrl(rawUrl, { isProd = false } = {}) {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : ''

  if (!trimmed) {
    if (isProd) {
      throw new Error(
        'VITE_API_BASE_URL is required for production builds (e.g. https://your-backend-domain.example).'
      )
    }
    return DEV_DEFAULT_API_BASE_URL
  }

  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(
      `Invalid VITE_API_BASE_URL "${trimmed}". Provide a full URL such as https://your-backend-domain.example.`
    )
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `Invalid VITE_API_BASE_URL protocol "${parsed.protocol}". Use http:// or https://.`
    )
  }

  if (isProd) {
    if (isLoopbackHostname(parsed.hostname)) {
      throw new Error(
        `VITE_API_BASE_URL cannot point to localhost or a loopback address ("${parsed.hostname}") in production.`
      )
    }
    if (parsed.protocol !== 'https:') {
      throw new Error(
        `VITE_API_BASE_URL must use https:// in production (got "${parsed.protocol}").`
      )
    }
  }

  return trimmed.replace(/\/+$/, '')
}
