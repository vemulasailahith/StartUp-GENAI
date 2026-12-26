import { apiRequest } from './client'

export const analysisApi = {
  getIdeaAnalysis(projectId) {
    return apiRequest(`/api/v1/analysis/${encodeURIComponent(projectId)}`, {
      method: 'GET',
      auth: true,
    })
  },

  generateIdeaAnalysis(projectId) {
    return apiRequest(`/api/v1/analysis/${encodeURIComponent(projectId)}`, {
      method: 'POST',
      auth: true,
    })
  },

  getIdeaValidation(projectId) {
    return apiRequest(
      `/api/v1/analysis/${encodeURIComponent(projectId)}/validate`,
      {
        method: 'GET',
        auth: true,
      }
    )
  },

  generateIdeaValidation(projectId, forceRefresh = false) {
    const query = forceRefresh ? '?force_refresh=true' : '?force_refresh=false'
    return apiRequest(
      `/api/v1/analysis/${encodeURIComponent(projectId)}/validate${query}`,
      {
        method: 'POST',
        auth: true,
      }
    )
  },

  getMarketResearch(projectId) {
    return apiRequest(
      `/api/v1/analysis/${encodeURIComponent(projectId)}/research`,
      {
        method: 'GET',
        auth: true,
      }
    )
  },

  generateMarketResearch(projectId, forceRefresh = false) {
    const query = forceRefresh ? '?force_refresh=true' : '?force_refresh=false'
    return apiRequest(
      `/api/v1/analysis/${encodeURIComponent(projectId)}/research${query}`,
      {
        method: 'POST',
        auth: true,
      }
    )
  },

  getCompetitorAnalysis(projectId) {
    return apiRequest(
      `/api/v1/analysis/${encodeURIComponent(projectId)}/competitors`,
      {
        method: 'GET',
        auth: true,
      }
    )
  },

  generateCompetitorAnalysis(projectId, forceRefresh = false) {
    const query = forceRefresh ? '?force_refresh=true' : '?force_refresh=false'
    return apiRequest(
      `/api/v1/analysis/${encodeURIComponent(projectId)}/competitors${query}`,
      {
        method: 'POST',
        auth: true,
      }
    )
  },

  getSwotAnalysis(projectId) {
    return apiRequest(
      `/api/v1/analysis/${encodeURIComponent(projectId)}/swot`,
      {
        method: 'GET',
        auth: true,
      }
    )
  },

  generateSwotAnalysis(projectId, forceRefresh = false) {
    const query = forceRefresh ? '?force_refresh=true' : '?force_refresh=false'
    return apiRequest(
      `/api/v1/analysis/${encodeURIComponent(projectId)}/swot${query}`,
      {
        method: 'POST',
        auth: true,
      }
    )
  },
}
