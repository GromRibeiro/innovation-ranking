import { endSession, getAccessToken } from '../auth/sessionStore'

/**
 * Cliente HTTP tipado da API do innovation-ranking.
 * A base vem de `VITE_API_URL` (padrão '/api'); nenhuma URL é fixa no código.
 */

export type RankingPeriodType = 'month' | 'year'

export interface RankingParams {
  period: RankingPeriodType
  year?: number
  month?: number
  limit?: number
}

export interface RankingItem {
  rank: number
  userId: number
  name: string
  department: string
  points: number
}

export interface RankingResponse {
  period: RankingPeriodType
  year: number
  month: number | null
  range: { start: string; end: string }
  generatedAt: string
  limit: number
  totalParticipants: number
  items: RankingItem[]
}

export interface MonthKey {
  year: number
  month: number
}

export interface RankingPeriods {
  current: MonthKey
  years: { year: number; months: number[] }[]
}

/** Corpo padrão de erro da API (ver docs/examples/errors.md). */
export interface ApiErrorBody {
  statusCode: number
  error: string
  code: string
  message: string
  details?: unknown
  path: string
  timestamp: string
}

export const NETWORK_ERROR_CODE = 'NETWORK_ERROR'
export const UNKNOWN_ERROR_CODE = 'UNKNOWN_ERROR'

/** Página padrão das listagens paginadas da API. */
export interface Page<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export class ApiError extends Error {
  readonly statusCode: number
  readonly code: string
  readonly details?: unknown

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.code = code
    this.details = details
  }

  /** Erros 4xx não mudam ao repetir a requisição. */
  get isClientError(): boolean {
    return this.statusCode >= 400 && this.statusCode < 500
  }
}

export function getApiBaseUrl(): string {
  return import.meta.env.VITE_API_URL ?? '/api'
}

export type QueryValue = string | number | undefined | null

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  const url = new URL(`${base}${path}`, window.location.origin)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }
  return url.toString()
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null) return false
  const body = value as Record<string, unknown>
  return typeof body.code === 'string' && typeof body.message === 'string'
}

async function toApiError(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => null)
  if (isApiErrorBody(body)) {
    return new ApiError(response.status, body.code, body.message, body.details)
  }
  return new ApiError(
    response.status,
    UNKNOWN_ERROR_CODE,
    `Erro inesperado ao acessar a API (status ${response.status}).`,
  )
}

/** 401 que não significa "sessão inválida" (ex.: login com usuário inexistente). */
const NON_SESSION_401_CODES = new Set(['INVALID_CREDENTIALS'])

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: Record<string, QueryValue>
  body?: unknown
  signal?: AbortSignal
}

/**
 * Requisição tipada. Envia `Authorization: Bearer` quando há sessão; se a API
 * responder 401 a uma requisição autenticada (token expirado/inválido), a
 * sessão é encerrada com motivo `expired` e as rotas protegidas redirecionam
 * para o login.
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = getAccessToken()
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let response: Response
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (error) {
    // Cancelamento (ex.: TanStack Query trocando de filtro) não é erro de rede.
    if (options.signal?.aborted) throw error
    throw new ApiError(0, NETWORK_ERROR_CODE, 'Não foi possível conectar ao servidor.')
  }
  if (!response.ok) {
    const error = await toApiError(response)
    if (error.statusCode === 401 && token && !NON_SESSION_401_CODES.has(error.code)) {
      endSession('expired')
    }
    throw error
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export function getRanking(params: RankingParams, signal?: AbortSignal): Promise<RankingResponse> {
  return request<RankingResponse>('/ranking', {
    query: { period: params.period, year: params.year, month: params.month, limit: params.limit },
    signal,
  })
}

export function getRankingPeriods(signal?: AbortSignal): Promise<RankingPeriods> {
  return request<RankingPeriods>('/ranking/periods', { signal })
}
