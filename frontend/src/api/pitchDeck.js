import { apiRequest, downloadFile } from './client'

export const pitchDeckApi = {
  getPitchDeck(projectId) {
    return apiRequest(`/api/v1/pitch-deck/${encodeURIComponent(projectId)}`, {
      method: 'GET',
      auth: true,
    })
  },

  generatePitchDeck(projectId, forceRefresh = false) {
    const query = forceRefresh ? '?force_refresh=true' : '?force_refresh=false'
    return apiRequest(
      `/api/v1/pitch-deck/${encodeURIComponent(projectId)}${query}`,
      {
        method: 'POST',
        auth: true,
      }
    )
  },

  exportPitchDeck(projectId, projectTitle = 'startup') {
    const safeBase = projectTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'startup'
    return downloadFile(
      `/api/v1/pitch-deck/${encodeURIComponent(projectId)}/export?format=pptx`,
      `${safeBase}_pitch_deck.pptx`
    )
  },
}
