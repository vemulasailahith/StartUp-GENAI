import { apiRequest } from './client'

export const MIN_COMPARISON_PROJECTS = 2
export const MAX_COMPARISON_PROJECTS = 5

export const comparisonsApi = {
  list({ page = 1, limit = 10 } = {}) {
    const params = new URLSearchParams()
    params.set('page', String(page))
    params.set('limit', String(limit))

    return apiRequest(`/api/v1/comparisons?${params.toString()}`, {
      method: 'GET',
      auth: true,
    })
  },

  getById(reportId) {
    return apiRequest(`/api/v1/comparisons/${encodeURIComponent(reportId)}`, {
      method: 'GET',
      auth: true,
    })
  },

  compare({
    projectIds,
    includeExternalCompetitors = true,
    forceRefreshResearch = false,
    forceRefreshComparison = false,
  }) {
    return apiRequest('/api/v1/comparisons', {
      method: 'POST',
      body: {
        project_ids: projectIds,
        include_external_competitors: includeExternalCompetitors,
        force_refresh_research: forceRefreshResearch,
        force_refresh_comparison: forceRefreshComparison,
      },
      auth: true,
    })
  },
}
