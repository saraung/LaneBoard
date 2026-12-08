import type {
  HealthResponse,
  LoginResponse,
  TokenPairResponse,
  User,
} from '../types/auth'
import type {
  AddProjectMemberPayload,
  CreateProjectPayload,
  Project,
  ProjectMember,
  ProjectRole,
  UpdateProjectPayload,
} from '../types/projects'
import type {
  ActivityLog,
  CreateTicketPayload,
  PaginatedTicketsResponse,
  Subtask,
  Ticket,
  TicketComment,
  TicketListParams,
  UpdateTicketPayload,
} from '../types/tickets'

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:8000'
).replace(/\/+$/, '')

const ACCESS_TOKEN_KEY = 'laneboard_access_token'
const REFRESH_TOKEN_KEY = 'laneboard_refresh_token'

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

type RequestOptions = RequestInit & {
  skipAuth?: boolean
}

let onSessionExpired: (() => void) | null = null
let refreshInFlight: Promise<boolean> | null = null

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler
}

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_TOKEN_KEY)
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY)
}

export function setTokens(accessToken: string, refreshToken: string): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
}

async function parseErrorDetail(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown }
    if (typeof body.detail === 'string') {
      return body.detail
    }
    if (Array.isArray(body.detail) && body.detail.length > 0) {
      const first = body.detail[0] as { msg?: string }
      if (typeof first?.msg === 'string') {
        return first.msg
      }
    }
  } catch {
    // Response body is not JSON; fall back to status text.
  }
  return response.statusText || `Request failed with status ${response.status}`
}

async function performRefresh(): Promise<boolean> {
  const refreshToken = getRefreshToken()
  if (!refreshToken) {
    clearTokens()
    return false
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })

    if (!response.ok) {
      clearTokens()
      return false
    }

    const data = (await response.json()) as TokenPairResponse
    setTokens(data.access_token, data.refresh_token)
    return true
  } catch {
    return false
  }
}

async function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = performRefresh().finally(() => {
      refreshInFlight = null
    })
  }
  return refreshInFlight
}

async function executeRequest(
  path: string,
  options: RequestOptions,
): Promise<Response> {
  const headers = new Headers(options.headers)
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json')
  }

  if (!options.skipAuth) {
    const token = getAccessToken()
    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
    }
  }

  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    })
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server. Make sure the backend is running.',
    )
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  let response = await executeRequest(path, options)

  if (response.status === 401 && !options.skipAuth) {
    const refreshed = await refreshSession()
    if (refreshed) {
      response = await executeRequest(path, options)
    } else {
      clearTokens()
      onSessionExpired?.()
    }
  }

  if (!response.ok) {
    const detail = await parseErrorDetail(response)
    throw new ApiError(response.status, detail)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

export const authApi = {
  async login(email: string, password: string): Promise<LoginResponse> {
    const data = await apiRequest<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuth: true,
    })
    setTokens(data.access_token, data.refresh_token)
    return data
  },

  me(): Promise<User> {
    return apiRequest<User>('/api/auth/me')
  },

  async logout(): Promise<void> {
    const refreshToken = getRefreshToken()
    try {
      await apiRequest<{ detail: string }>('/api/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: refreshToken }),
        skipAuth: true,
      })
    } finally {
      clearTokens()
    }
  },
}

export const healthApi = {
  check(): Promise<HealthResponse> {
    return apiRequest<HealthResponse>('/health', { skipAuth: true })
  },
}

export const projectsApi = {
  list(): Promise<Project[]> {
    return apiRequest<Project[]>('/api/projects')
  },

  create(payload: CreateProjectPayload): Promise<Project> {
    return apiRequest<Project>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  get(projectId: number): Promise<Project> {
    return apiRequest<Project>(`/api/projects/${projectId}`)
  },

  update(projectId: number, payload: UpdateProjectPayload): Promise<Project> {
    return apiRequest<Project>(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  },

  listMembers(projectId: number): Promise<ProjectMember[]> {
    return apiRequest<ProjectMember[]>(`/api/projects/${projectId}/members`)
  },

  addMember(
    projectId: number,
    payload: AddProjectMemberPayload,
  ): Promise<ProjectMember> {
    return apiRequest<ProjectMember>(`/api/projects/${projectId}/members`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateMemberRole(
    projectId: number,
    userId: number,
    role: ProjectRole,
  ): Promise<ProjectMember> {
    return apiRequest<ProjectMember>(
      `/api/projects/${projectId}/members/${userId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      },
    )
  },

  removeMember(projectId: number, userId: number): Promise<void> {
    return apiRequest<void>(`/api/projects/${projectId}/members/${userId}`, {
      method: 'DELETE',
    })
  },
}

export const ticketsApi = {
  list(
    projectId: number,
    params: TicketListParams = {},
  ): Promise<PaginatedTicketsResponse> {
    const query = new URLSearchParams()
    if (params.status) query.set('status', params.status)
    if (params.assignee_id !== undefined && params.assignee_id !== '') {
      query.set('assignee_id', String(params.assignee_id))
    }
    if (params.priority) query.set('priority', params.priority)
    if (params.type) query.set('type', params.type)
    if (params.label?.trim()) query.set('label', params.label.trim())
    if (params.due_date_from) query.set('due_date_from', params.due_date_from)
    if (params.due_date_to) query.set('due_date_to', params.due_date_to)
    if (params.q?.trim()) query.set('q', params.q.trim())
    if (params.sort_by) query.set('sort_by', params.sort_by)
    if (params.sort_dir) query.set('sort_dir', params.sort_dir)
    if (params.page) query.set('page', String(params.page))
    if (params.page_size) query.set('page_size', String(params.page_size))

    const suffix = query.toString()
    return apiRequest<PaginatedTicketsResponse>(
      `/api/projects/${projectId}/tickets${suffix ? `?${suffix}` : ''}`,
    )
  },

  create(projectId: number, payload: CreateTicketPayload): Promise<Ticket> {
    return apiRequest<Ticket>(`/api/projects/${projectId}/tickets`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  get(projectId: number, ticketId: number): Promise<Ticket> {
    return apiRequest<Ticket>(`/api/projects/${projectId}/tickets/${ticketId}`)
  },

  getByKey(projectId: number, ticketKey: string): Promise<Ticket> {
    return apiRequest<Ticket>(
      `/api/projects/${projectId}/tickets/by-key/${encodeURIComponent(ticketKey)}`,
    )
  },

  update(
    projectId: number,
    ticketId: number,
    payload: UpdateTicketPayload,
  ): Promise<Ticket> {
    return apiRequest<Ticket>(
      `/api/projects/${projectId}/tickets/${ticketId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    )
  },

  remove(projectId: number, ticketId: number): Promise<void> {
    return apiRequest<void>(`/api/projects/${projectId}/tickets/${ticketId}`, {
      method: 'DELETE',
    })
  },

  createSubtask(
    projectId: number,
    ticketId: number,
    title: string,
  ): Promise<Subtask> {
    return apiRequest<Subtask>(
      `/api/projects/${projectId}/tickets/${ticketId}/subtasks`,
      {
        method: 'POST',
        body: JSON.stringify({ title }),
      },
    )
  },

  updateSubtask(
    projectId: number,
    ticketId: number,
    subtaskId: number,
    payload: { title?: string; is_done?: boolean },
  ): Promise<Subtask> {
    return apiRequest<Subtask>(
      `/api/projects/${projectId}/tickets/${ticketId}/subtasks/${subtaskId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    )
  },

  deleteSubtask(
    projectId: number,
    ticketId: number,
    subtaskId: number,
  ): Promise<void> {
    return apiRequest<void>(
      `/api/projects/${projectId}/tickets/${ticketId}/subtasks/${subtaskId}`,
      {
        method: 'DELETE',
      },
    )
  },

  listComments(projectId: number, ticketId: number): Promise<TicketComment[]> {
    return apiRequest<TicketComment[]>(
      `/api/projects/${projectId}/tickets/${ticketId}/comments`,
    )
  },

  createComment(
    projectId: number,
    ticketId: number,
    body: string,
  ): Promise<TicketComment> {
    return apiRequest<TicketComment>(
      `/api/projects/${projectId}/tickets/${ticketId}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      },
    )
  },

  updateComment(
    projectId: number,
    ticketId: number,
    commentId: number,
    body: string,
  ): Promise<TicketComment> {
    return apiRequest<TicketComment>(
      `/api/projects/${projectId}/tickets/${ticketId}/comments/${commentId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ body }),
      },
    )
  },

  deleteComment(
    projectId: number,
    ticketId: number,
    commentId: number,
  ): Promise<void> {
    return apiRequest<void>(
      `/api/projects/${projectId}/tickets/${ticketId}/comments/${commentId}`,
      {
        method: 'DELETE',
      },
    )
  },

  listActivity(projectId: number, ticketId: number): Promise<ActivityLog[]> {
    return apiRequest<ActivityLog[]>(
      `/api/projects/${projectId}/tickets/${ticketId}/activity`,
    )
  },
}
