import { apiRequest } from './client'

export const canvasApi = {
  getCanvas(projectId) {
    return apiRequest(`/api/v1/canvas/${encodeURIComponent(projectId)}`, {
      method: 'GET',
      auth: true,
    })
  },

  generateCanvas(projectId, forceRefresh = false) {
    const query = forceRefresh ? '?force_refresh=true' : '?force_refresh=false'
    return apiRequest(
      `/api/v1/canvas/${encodeURIComponent(projectId)}${query}`,
      {
        method: 'POST',
        auth: true,
      }
    )
  },
}
