import type { SessionUser, UserRole } from '../auth/sessionStore'
import { request } from './api'

/** Item do seletor do login mock (`GET /auth/users`, sem e-mail). */
export interface LoginUserOption {
  id: number
  name: string
  department: string
  role: UserRole
}

export interface LoginResponse {
  accessToken: string
  tokenType: 'Bearer'
  expiresIn: number
  user: SessionUser
}

export function getLoginUsers(signal?: AbortSignal): Promise<LoginUserOption[]> {
  return request<LoginUserOption[]>('/auth/users', { signal })
}

export function login(userId: number): Promise<LoginResponse> {
  return request<LoginResponse>('/auth/login', { method: 'POST', body: { userId } })
}
