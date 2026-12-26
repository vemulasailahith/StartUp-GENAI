import { apiRequest, downloadFile } from './client'

export const businessPlanApi = {
  getBusinessPlan(projectId) {
    return apiRequest(`/api/v1/business-plan/${encodeURIComponent(projectId)}`, {
      method: 'GET',
      auth: true,
    })
  },

  generateBusinessPlan(projectId, forceRefresh = false) {
    const query = forceRefresh ? '?force_refresh=true' : '?force_refresh=false'
    return apiRequest(
      `/api/v1/business-plan/${encodeURIComponent(projectId)}${query}`,
      {
        method: 'POST',
        auth: true,
      }
    )
  },

  exportBusinessPlan(projectId, format = 'pdf', projectTitle = 'startup') {
    const safeBase = projectTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'startup'
    return downloadFile(
      `/api/v1/business-plan/${encodeURIComponent(projectId)}/export?format=${encodeURIComponent(format)}`,
      `${safeBase}_business_plan.${format}`
    )
  },
}
