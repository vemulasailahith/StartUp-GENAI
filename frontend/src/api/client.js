import { resolveApiBaseUrl } from './apiUrl'

const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL, {
  isProd: import.meta.env.PROD,
})

const TOKEN_STORAGE_KEY = 'startupgen_access_token'

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY)
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token)
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
  }
}

export class ApiError extends Error {
  constructor(message, status, detail = null, retryAfter = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
    this.retryAfter = retryAfter
  }
}

function formatErrorMessage(status, data) {
  if (typeof data?.detail === 'string') {
    return data.detail
  }
  if (Array.isArray(data?.detail) && data.detail.length > 0) {
    return data.detail
      .map((item) => item?.msg || 'Invalid input')
      .join('. ')
  }
  if (status === 429) {
    return 'Too many requests. Please wait a moment and try again.'
  }
  if (status === 503) {
    return 'Service is temporarily unavailable. Please try again shortly.'
  }
  return `Request failed with status ${status}`
}

export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body,
    headers = {},
    auth = true,
  } = options

  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  }

  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json'
  }

  if (auth) {
    const token = getStoredToken()
    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`
    }
  }

  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(
      'Unable to reach the StartupGen AI backend server.',
      0,
      null
    )
  }

  const contentType = response.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')
  const payload = isJson ? await response.json().catch(() => null) : null

  if (!response.ok) {
    const retryAfter = response.headers.get('retry-after')
    throw new ApiError(
      formatErrorMessage(response.status, payload),
      response.status,
      payload?.detail ?? null,
      retryAfter
    )
  }

  return payload
}

export async function downloadFile(path, fallbackFilename) {
  const headers = {}
  const token = getStoredToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'GET',
      headers,
    })
  } catch {
    throw new ApiError(
      'Unable to reach the StartupGen AI backend server.',
      0,
      null
    )
  }

  if (!response.ok) {
    const contentType = response.headers.get('content-type') || ''
    const payload = contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : null
    throw new ApiError(
      formatErrorMessage(response.status, payload),
      response.status,
      payload?.detail ?? null,
      response.headers.get('retry-after')
    )
  }

  const disposition = response.headers.get('content-disposition') || ''
  const match = disposition.match(/filename="?([^";]+)"?/i)
  const filename = match?.[1] || fallbackFilename

  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return filename
}

export const authApi = {
  register(payload) {
    return apiRequest('/api/v1/auth/register', {
      method: 'POST',
      body: payload,
      auth: false,
    })
  },
  login(payload) {
    return apiRequest('/api/v1/auth/login', {
      method: 'POST',
      body: payload,
      auth: false,
    })
  },
  me() {
    return apiRequest('/api/v1/auth/me', {
      method: 'GET',
      auth: true,
    })
  },
}

export const dashboardApi = {
  getSummary(recentLimit = 5) {
    return apiRequest(`/api/v1/dashboard?recent_limit=${recentLimit}`, {
      method: 'GET',
      auth: true,
    })
  },
}
