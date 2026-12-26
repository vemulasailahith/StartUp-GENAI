import { apiRequest } from './client'

export const PROJECT_STATUSES = [
  'draft',
  'analyzing',
  'validated',
  'in_progress',
  'completed',
  'archived',
]

export const PROJECT_SORT_FIELDS = [
  { value: 'updated_at', label: 'Last Updated' },
  { value: 'created_at', label: 'Date Created' },
  { value: 'title', label: 'Project Name' },
  { value: 'initial_budget', label: 'Initial Budget' },
]

export const projectsApi = {
  list({
    status = '',
    industry = '',
    page = 1,
    limit = 9,
    sortBy = 'updated_at',
    sortOrder = 'desc',
  } = {}) {
    const params = new URLSearchParams()
    params.set('page', String(page))
    params.set('limit', String(limit))
    params.set('sort_by', sortBy)
    params.set('sort_order', sortOrder)
    if (status) params.set('status', status)
    if (industry.trim()) params.set('industry', industry.trim())

    return apiRequest(`/api/v1/projects?${params.toString()}`, {
      method: 'GET',
      auth: true,
    })
  },

  getById(projectId) {
    return apiRequest(`/api/v1/projects/${encodeURIComponent(projectId)}`, {
      method: 'GET',
      auth: true,
    })
  },

  create(payload) {
    return apiRequest('/api/v1/projects', {
      method: 'POST',
      body: payload,
      auth: true,
    })
  },

  update(projectId, payload) {
    return apiRequest(`/api/v1/projects/${encodeURIComponent(projectId)}`, {
      method: 'PATCH',
      body: payload,
      auth: true,
    })
  },

  remove(projectId) {
    return apiRequest(`/api/v1/projects/${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
      auth: true,
    })
  },
}
