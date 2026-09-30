import { Navigate, useLocation } from 'react-router-dom'
import { readFromState, resolvePostLoginRoute } from '../auth/redirect'
import { LoginForm } from '../components/auth/LoginForm'
import { EmptyState } from '../components/feedback/EmptyState'
import { ErrorState } from '../components/feedback/ErrorState'
import { ListSkeleton } from '../components/feedback/ListSkeleton'
import { useAuth } from '../hooks/useAuth'
import { useLogin } from '../hooks/useLogin'
import { useLoginUsers } from '../hooks/useLoginUsers'
import { getErrorMessage } from '../lib/errorMessages'

export const SESSION_EXPIRED_MESSAGE = 'Sua sessão expirou. Entre novamente para continuar.'

/**
 * Login de DEMONSTRAÇÃO: escolhe um usuário do seed, sem senha. Depois do
 * login volta para a rota de origem (se permitida) ou para a inicial do papel.
 */
export function LoginPage() {
  const { user, endReason } = useAuth()
  const location = useLocation()
  const usersQuery = useLoginUsers()
  const loginMutation = useLogin()

  if (user) {
    return <Navigate to={resolvePostLoginRoute(readFromState(location.state), user.role)} replace />
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">Entrar</h1>
        <p className="mt-1 text-ink-muted">Escolha um usuário para acessar suas ideias ou a administração.</p>
      </div>

      {endReason === 'expired' && (
        <p role="status" className="rounded-md border-l-4 border-primary bg-primary-soft px-4 py-3 text-sm text-ink">
          {SESSION_EXPIRED_MESSAGE}
        </p>
      )}

      <p
        role="note"
        className="rounded-md border-l-4 border-warning bg-warning-soft px-4 py-3 text-sm text-ink"
      >
        <strong>Login de demonstração, sem senha.</strong> Qualquer usuário da lista pode ser escolhido para
        simular o acesso de colaboradores e administradores. Não use este modelo em produção.
      </p>

      {usersQuery.isPending && <ListSkeleton label="Carregando usuários" rows={2} rowClassName="h-11" />}

      {usersQuery.isError && (
        <ErrorState
          title="Não foi possível carregar os usuários"
          message={getErrorMessage(usersQuery.error)}
          onRetry={() => void usersQuery.refetch()}
          isRetrying={usersQuery.isFetching}
        />
      )}

      {usersQuery.isSuccess && usersQuery.data.length === 0 && (
        <EmptyState
          title="Nenhum usuário cadastrado"
          description="Rode o seed do banco (npm run db:seed no backend) para criar os usuários de demonstração."
        />
      )}

      {usersQuery.isSuccess && usersQuery.data.length > 0 && (
        <LoginForm
          users={usersQuery.data}
          onSubmit={(userId) => loginMutation.mutate(userId)}
          isSubmitting={loginMutation.isPending}
          errorMessage={loginMutation.isError ? getErrorMessage(loginMutation.error) : null}
        />
      )}
    </div>
  )
}
