import { apiRequest } from './client'

export const MAX_MENTOR_MESSAGE_LENGTH = 4000
export const MAX_CONVERSATION_MESSAGES = 100

export const MENTOR_TOPICS = [
  { value: 'general', label: 'General Strategy' },
  { value: 'business_model', label: 'Business Model' },
  { value: 'roadmap', label: 'Roadmap & Milestones' },
  { value: 'funding', label: 'Funding & Finance' },
  { value: 'terminology', label: 'Startup Terminology' },
]

export const mentorApi = {
  listConversations({ projectId = '', page = 1, limit = 20 } = {}) {
    const params = new URLSearchParams()
    params.set('page', String(page))
    params.set('limit', String(limit))
    if (projectId) params.set('project_id', projectId)

    return apiRequest(`/api/v1/mentor/conversations?${params.toString()}`, {
      method: 'GET',
      auth: true,
    })
  },

  getConversation(conversationId) {
    return apiRequest(
      `/api/v1/mentor/conversations/${encodeURIComponent(conversationId)}`,
      {
        method: 'GET',
        auth: true,
      }
    )
  },

  createConversation(payload) {
    return apiRequest('/api/v1/mentor/conversations', {
      method: 'POST',
      body: payload,
      auth: true,
    })
  },

  sendMessage(conversationId, payload) {
    return apiRequest(
      `/api/v1/mentor/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        method: 'POST',
        body: payload,
        auth: true,
      }
    )
  },

  deleteConversation(conversationId) {
    return apiRequest(
      `/api/v1/mentor/conversations/${encodeURIComponent(conversationId)}`,
      {
        method: 'DELETE',
        auth: true,
      }
    )
  },
}
