import { useMutation } from '@tanstack/react-query'
import type { ApiError } from '../services/api'
import { login, type LoginResponse } from '../services/authApi'
import { useAuth } from './useAuth'

/** Login mock por id: em caso de sucesso, inicia a sessão. */
export function useLogin() {
  const { signIn } = useAuth()
  return useMutation<LoginResponse, ApiError, number>({
    mutationFn: (userId) => login(userId),
    onSuccess: (response) => signIn(response),
  })
}
