export type TicketType = 'Task' | 'Bug' | 'Story'
export type TicketPriority = 'Low' | 'Medium' | 'High'
export type TicketStatus = 'To Do' | 'In Progress' | 'In Review' | 'Done'

export type TicketSortField =
  | 'ticket_number'
  | 'title'
  | 'status'
  | 'priority'
  | 'due_date'
  | 'created_at'
  | 'updated_at'

export type SortDirection = 'asc' | 'desc'

export interface Subtask {
  id: number
  ticket_id: number
  title: string
  is_done: boolean
  created_at: string
}

export interface TicketUserSummary {
  id: number
  full_name: string
  email: string
}

export interface Ticket {
  id: number
  project_id: number
  ticket_number: number
  key: string
  title: string
  description: string
  type: TicketType
  priority: TicketPriority
  status: TicketStatus
  assignee_id: number | null
  reporter_id: number
  assignee: TicketUserSummary | null
  reporter: TicketUserSummary | null
  labels: string[]
  due_date: string | null
  version: number
  created_at: string
  updated_at: string
  subtasks: Subtask[]
}

export interface PaginatedTicketsResponse {
  items: Ticket[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export interface TicketListParams {
  status?: TicketStatus | ''
  assignee_id?: number | ''
  priority?: TicketPriority | ''
  type?: TicketType | ''
  label?: string
  due_date_from?: string
  due_date_to?: string
  q?: string
  sort_by?: TicketSortField
  sort_dir?: SortDirection
  page?: number
  page_size?: number
}

export interface CreateTicketPayload {
  title: string
  description: string
  type: TicketType
  priority: TicketPriority
  assignee_id: number | null
  labels: string[]
  due_date: string | null
}

export interface UpdateTicketPayload {
  version: number
  title?: string
  description?: string
  type?: TicketType
  priority?: TicketPriority
  status?: TicketStatus
  assignee_id?: number | null
  labels?: string[]
  due_date?: string | null
}

export interface TicketComment {
  id: number
  ticket_id: number
  author_id: number
  author: TicketUserSummary
  body: string
  created_at: string
  updated_at: string
}

export interface ActivityLog {
  id: number
  ticket_id: number
  actor_id: number
  actor: TicketUserSummary
  field_name: string
  old_value: string | null
  new_value: string | null
  created_at: string
}
