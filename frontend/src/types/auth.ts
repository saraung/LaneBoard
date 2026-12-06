export interface User {
  id: number
  email: string
  full_name: string
  is_active: boolean
  created_at: string
}

export interface TokenPairResponse {
  access_token: string
  refresh_token: string
  token_type: string
}

export interface LoginResponse extends TokenPairResponse {
  user: User
}

export interface HealthResponse {
  status: string
  database: string
}
