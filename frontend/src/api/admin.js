import { apiRequest } from './client'

export const ADMIN_DAY_WINDOWS = [
  { value: 7, label: 'Last 7 days' },
  { value: 30, label: 'Last 30 days' },
  { value: 90, label: 'Last 90 days' },
  { value: 365, label: 'Last 365 days' },
]

export const ADMIN_RECENT_LIMITS = [5, 10, 20]

export const adminApi = {
  getDashboard({ recentLimit = 10, days = 30 } = {}) {
    const params = new URLSearchParams()
    params.set('recent_limit', String(recentLimit))
    params.set('days', String(days))

    return apiRequest(`/api/v1/admin/dashboard?${params.toString()}`, {
      method: 'GET',
      auth: true,
    })
  },
}
