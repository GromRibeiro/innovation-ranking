/**
 * Sessão do login MOCK (ver docs/examples/auth.md).
 *
 * O token fica em `sessionStorage` para sobreviver a um F5 na mesma aba e sumir
 * ao fechá-la. Risco conhecido: qualquer script executado na página (XSS) lê o
 * `sessionStorage`. Aceitável só para esta demonstração; em produção o ideal é
 * um cookie `HttpOnly; Secure; SameSite` emitido pelo backend (SSO/OIDC), com
 * refresh token rotativo. Todo acesso ao storage fica em try/catch porque ele
 * pode estar indisponível (modo privado, cota, política do navegador): nesse
 * caso a sessão vale apenas em memória.
 */

export type UserRole = 'USER' | 'ADMIN'

export interface SessionUser {
  id: number
  name: string
  role: UserRole
}

export interface Session {
  accessToken: string
  user: SessionUser
  /** Epoch em ms a partir do qual o token não vale mais. */
  expiresAt: number
}

/** Motivo do fim da sessão, exibido na tela de login. */
export type SessionEndReason = 'expired' | 'logout'

export const SESSION_STORAGE_KEY = 'innovation-ranking.session'

type Listener = () => void

let current: Session | null | undefined
let endReason: SessionEndReason | null = null
const listeners = new Set<Listener>()

function isSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  const user = candidate.user as Record<string, unknown> | undefined
  return (
    typeof candidate.accessToken === 'string' &&
    candidate.accessToken.length > 0 &&
    typeof candidate.expiresAt === 'number' &&
    typeof user === 'object' &&
    user !== null &&
    typeof user.id === 'number' &&
    typeof user.name === 'string' &&
    (user.role === 'USER' || user.role === 'ADMIN')
  )
}

function readStored(): Session | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isSession(parsed) || parsed.expiresAt <= Date.now()) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function writeStored(session: Session | null): void {
  try {
    if (session) window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
    else window.sessionStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Storage indisponível: a sessão continua apenas em memória.
  }
}

function emit(): void {
  listeners.forEach((listener) => listener())
}

/** Sessão atual (lida do storage na primeira chamada). Expirada → null. */
export function getSession(): Session | null {
  if (current === undefined) current = readStored()
  if (current && current.expiresAt <= Date.now()) {
    current = null
    endReason = 'expired'
    writeStored(null)
  }
  return current
}

export function getAccessToken(): string | null {
  return getSession()?.accessToken ?? null
}

export function getSessionEndReason(): SessionEndReason | null {
  return endReason
}

/** Inicia a sessão a partir da resposta do login (`expiresIn` em segundos). */
export function startSession(accessToken: string, user: SessionUser, expiresInSeconds: number): Session {
  const session: Session = { accessToken, user, expiresAt: Date.now() + expiresInSeconds * 1000 }
  current = session
  endReason = null
  writeStored(session)
  emit()
  return session
}

/** Encerra a sessão. `expired` é usado quando a API responde 401. */
export function endSession(reason: SessionEndReason): void {
  if (getSession() === null) return
  current = null
  endReason = reason
  writeStored(null)
  emit()
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Apenas para testes: volta ao estado inicial (relê o storage na próxima leitura). */
export function resetSessionStore(): void {
  current = undefined
  endReason = null
  listeners.clear()
}
