export type TicketType = 'Task' | 'Bug' | 'Story'
export type TicketPriority = 'Low' | 'Medium' | 'High'
export type TicketStatus = 'To Do' | 'In Progress' | 'In Review' | 'Done'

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
