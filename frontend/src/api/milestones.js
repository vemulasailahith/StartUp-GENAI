import { apiRequest } from './client'

export const milestonesApi = {
  listByProject(projectId, { status = '' } = {}) {
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    const qs = params.toString()

    return apiRequest(
      `/api/v1/milestones/${encodeURIComponent(projectId)}${qs ? `?${qs}` : ''}`,
      {
        method: 'GET',
        auth: true,
      }
    )
  },

  create(projectId, payload) {
    return apiRequest(`/api/v1/milestones/${encodeURIComponent(projectId)}`, {
      method: 'POST',
      body: payload,
      auth: true,
    })
  },

  update(milestoneId, payload) {
    return apiRequest(`/api/v1/milestones/${encodeURIComponent(milestoneId)}`, {
      method: 'PATCH',
      body: payload,
      auth: true,
    })
  },

  remove(milestoneId) {
    return apiRequest(`/api/v1/milestones/${encodeURIComponent(milestoneId)}`, {
      method: 'DELETE',
      auth: true,
    })
  },
}
