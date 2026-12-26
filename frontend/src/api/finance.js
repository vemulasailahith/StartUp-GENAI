import { apiRequest } from './client'

export const financeApi = {
  getFinancialPlan(projectId) {
    return apiRequest(`/api/v1/finance/${encodeURIComponent(projectId)}`, {
      method: 'GET',
      auth: true,
    })
  },

  calculateFinancialPlan(projectId, payload) {
    return apiRequest(`/api/v1/finance/${encodeURIComponent(projectId)}`, {
      method: 'POST',
      body: payload,
      auth: true,
    })
  },
}
