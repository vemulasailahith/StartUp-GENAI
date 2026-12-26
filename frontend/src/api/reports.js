import { apiRequest, downloadFile } from './client'

export const reportsApi = {
  listByProject(projectId, { page = 1, limit = 10, reportType = '' } = {}) {
    const params = new URLSearchParams()
    params.set('page', String(page))
    params.set('limit', String(limit))
    if (reportType) params.set('report_type', reportType)

    return apiRequest(
      `/api/v1/reports/project/${encodeURIComponent(projectId)}?${params.toString()}`,
      {
        method: 'GET',
        auth: true,
      }
    )
  },

  getById(reportId) {
    return apiRequest(`/api/v1/reports/${encodeURIComponent(reportId)}`, {
      method: 'GET',
      auth: true,
    })
  },

  remove(reportId) {
    return apiRequest(`/api/v1/reports/${encodeURIComponent(reportId)}`, {
      method: 'DELETE',
      auth: true,
    })
  },

  download(reportId, format, projectTitle = 'startup', reportType = 'report') {
    const safeTitle = (projectTitle || 'startup')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    const suffix = reportType === 'pitch_deck' ? 'pitch-deck' : 'business-plan'
    return downloadFile(
      `/api/v1/reports/${encodeURIComponent(reportId)}/download?format=${encodeURIComponent(format)}`,
      `${safeTitle || 'startup'}-${suffix}.${format}`
    )
  },
}
