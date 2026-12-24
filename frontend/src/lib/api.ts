import type {
  AdminDashboardResponse,
  BusinessModelCanvasResponse,
  BusinessPlanResponse,
  CompetitorAnalysisResponse,
  DemoInfoResponse,
  FinancialPlanRequest,
  FinancialPlanResponse,
  HealthResponse,
  IdeaAnalysisResponse,
  IdeaValidationResponse,
  LoginRequest,
  MarketResearchResponse,
  ProjectCreateRequest,
  ProjectListResponse,
  ProjectResponse,
  ProjectSortField,
  ProjectStatus,
  ProjectUpdateRequest,
  ReadinessResponse,
  RegisterRequest,
  SortOrder,
  SwotAnalysisResponse,
  TokenResponse,
  UserDashboardResponse,
  UserPublicResponse,
} from '../types/api'

export const TOKEN_STORAGE_KEY = 'startupgen_access_token'
export const UNAUTHORIZED_EVENT = 'startupgen:unauthorized'
export const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

export function backendUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${API_BASE}${normalized}`
}

let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

export class ApiError extends Error {
  status: number
  detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {
    // Ignore storage failures.
  }
}

async function parseErrorDetail(res: Response): Promise<string> {
  try {
    const data = await res.json()
    if (typeof data?.detail === 'string') return data.detail
    if (Array.isArray(data?.detail)) {
      return data.detail
        .map((item: { loc?: string[]; msg?: string }) => {
          const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : ''
          return field ? `${field}: ${item.msg ?? 'invalid'}` : item.msg ?? 'Invalid input'
        })
        .join('; ')
    }
  } catch {
    // Ignore non-JSON error bodies.
  }
  return res.statusText || `Request failed (${res.status})`
}

async function request<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = true, headers, ...rest } = options
  const merged = new Headers(headers)
  if (!merged.has('Content-Type') && rest.body !== undefined) {
    merged.set('Content-Type', 'application/json')
  }
  if (auth) {
    const token = getStoredToken()
    if (token) merged.set('Authorization', `Bearer ${token}`)
  }

  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, { ...rest, headers: merged })
  } catch {
    const target = API_BASE || 'the Vite dev proxy (http://127.0.0.1:8000)'
    throw new ApiError(
      0,
      `Cannot reach the FastAPI backend via ${target}. Ensure the backend is running.`
    )
  }

  if (!res.ok) {
    if (res.status === 401 && auth) {
      setStoredToken(null)
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
      unauthorizedHandler?.()
    }
    const detail = await parseErrorDetail(res)
    throw new ApiError(res.status, detail)
  }

  if (res.status === 204) {
    return undefined as T
  }
  return (await res.json()) as T
}

export const api = {
  // Health
  health: () => request<HealthResponse>('/health', { auth: false }),
  ready: () => request<ReadinessResponse>('/ready', { auth: false }),

  // Auth
  register: (payload: RegisterRequest) =>
    request<UserPublicResponse>('/api/v1/auth/register', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(payload),
    }),
  login: (payload: LoginRequest) =>
    request<TokenResponse>('/api/v1/auth/login', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(payload),
    }),
  me: () => request<UserPublicResponse>('/api/v1/auth/me', { auth: true }),
  demoInfo: () => request<DemoInfoResponse>('/api/v1/auth/demo-info', { auth: false }),
  demoLogin: () =>
    request<TokenResponse>('/api/v1/auth/demo-login', {
      method: 'POST',
      auth: false,
    }),

  // Dashboard
  dashboard: (recentLimit = 8) =>
    request<UserDashboardResponse>(`/api/v1/dashboard?recent_limit=${recentLimit}`),
  adminDashboard: (days = 30, recentLimit = 10) =>
    request<AdminDashboardResponse>(
      `/api/v1/admin/dashboard?days=${days}&recent_limit=${recentLimit}`
    ),

  // Projects
  listProjects: (params?: {
    status?: ProjectStatus | ''
    industry?: string
    page?: number
    limit?: number
    sort_by?: ProjectSortField
    sort_order?: SortOrder
  }) => {
    const q = new URLSearchParams()
    if (params?.status) q.set('status', params.status)
    if (params?.industry?.trim()) q.set('industry', params.industry.trim())
    q.set('page', String(params?.page ?? 1))
    q.set('limit', String(params?.limit ?? 12))
    q.set('sort_by', params?.sort_by ?? 'updated_at')
    q.set('sort_order', params?.sort_order ?? 'desc')
    return request<ProjectListResponse>(`/api/v1/projects?${q.toString()}`)
  },
  getProject: (projectId: string) =>
    request<ProjectResponse>(`/api/v1/projects/${projectId}`),
  createProject: (payload: ProjectCreateRequest) =>
    request<ProjectResponse>('/api/v1/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProject: (projectId: string, payload: ProjectUpdateRequest) =>
    request<ProjectResponse>(`/api/v1/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteProject: (projectId: string) =>
    request<void>(`/api/v1/projects/${projectId}`, { method: 'DELETE' }),

  // Analysis modules
  getIdeaAnalysis: (projectId: string) =>
    request<IdeaAnalysisResponse>(`/api/v1/analysis/${projectId}`),
  runIdeaAnalysis: (projectId: string) =>
    request<IdeaAnalysisResponse>(`/api/v1/analysis/${projectId}`, { method: 'POST' }),

  getValidation: (projectId: string) =>
    request<IdeaValidationResponse>(`/api/v1/analysis/${projectId}/validate`),
  runValidation: (projectId: string, forceRefresh = false) =>
    request<IdeaValidationResponse>(
      `/api/v1/analysis/${projectId}/validate?force_refresh=${forceRefresh}`,
      { method: 'POST' }
    ),

  getSwot: (projectId: string) =>
    request<SwotAnalysisResponse>(`/api/v1/analysis/${projectId}/swot`),
  runSwot: (projectId: string, forceRefresh = false) =>
    request<SwotAnalysisResponse>(
      `/api/v1/analysis/${projectId}/swot?force_refresh=${forceRefresh}`,
      { method: 'POST' }
    ),

  getResearch: (projectId: string) =>
    request<MarketResearchResponse>(`/api/v1/analysis/${projectId}/research`),
  runResearch: (projectId: string, forceRefresh = false) =>
    request<MarketResearchResponse>(
      `/api/v1/analysis/${projectId}/research?force_refresh=${forceRefresh}`,
      { method: 'POST' }
    ),

  getCompetitors: (projectId: string) =>
    request<CompetitorAnalysisResponse>(`/api/v1/analysis/${projectId}/competitors`),
  runCompetitors: (projectId: string, forceRefresh = false) =>
    request<CompetitorAnalysisResponse>(
      `/api/v1/analysis/${projectId}/competitors?force_refresh=${forceRefresh}`,
      { method: 'POST' }
    ),

  // Business Model Canvas
  getCanvas: (projectId: string) =>
    request<BusinessModelCanvasResponse>(`/api/v1/canvas/${projectId}`),
  runCanvas: (projectId: string, forceRefresh = false) =>
    request<BusinessModelCanvasResponse>(
      `/api/v1/canvas/${projectId}?force_refresh=${forceRefresh}`,
      { method: 'POST' }
    ),

  // Financial Planning
  getFinance: (projectId: string) =>
    request<FinancialPlanResponse>(`/api/v1/finance/${projectId}`),
  runFinance: (projectId: string, payload: FinancialPlanRequest) =>
    request<FinancialPlanResponse>(`/api/v1/finance/${projectId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Business Plan
  getBusinessPlan: (projectId: string) =>
    request<BusinessPlanResponse>(`/api/v1/business-plan/${projectId}`),
  runBusinessPlan: (projectId: string, forceRefresh = false) =>
    request<BusinessPlanResponse>(
      `/api/v1/business-plan/${projectId}?force_refresh=${forceRefresh}`,
      { method: 'POST' }
    ),
}
