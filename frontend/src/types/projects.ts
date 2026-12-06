export type ProjectRole = 'admin' | 'member' | 'viewer'

export interface Project {
  id: number
  name: string
  key: string
  description: string
  created_at: string
  my_role: ProjectRole
  member_count: number
}

export interface ProjectMember {
  id: number
  project_id: number
  user_id: number
  email: string
  full_name: string
  role: ProjectRole
  created_at: string
}

export interface CreateProjectPayload {
  name: string
  key: string
  description: string
}

export interface UpdateProjectPayload {
  name?: string
  key?: string
  description?: string
}

export interface AddProjectMemberPayload {
  email?: string
  user_id?: number
  role: ProjectRole
}
