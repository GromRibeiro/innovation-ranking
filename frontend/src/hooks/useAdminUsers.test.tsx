import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { AdminUsersParams } from '../services/adminApi'
import { adminUsersItems, apiErrorBody, buildPage } from '../test/fixtures'
import { ADMIN_USERS_URL } from '../test/handlers'
import { createQueryWrapper, loginAs } from '../test/render'
import { server } from '../test/server'
import { useAdminUsers } from './useAdminUsers'

describe('useAdminUsers', () => {
  it('deve retornar a página de usuários quando a API responde com sucesso', async () => {
    loginAs('ADMIN')

    const { result } = renderHook(() => useAdminUsers({ page: 1 }), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.items).toEqual(adminUsersItems)
  })

  it('deve retornar página vazia quando a busca não encontra ninguém', async () => {
    loginAs('ADMIN')
    server.use(http.get(ADMIN_USERS_URL, () => HttpResponse.json(buildPage([]))))

    const { result } = renderHook(() => useAdminUsers({ search: 'zzz' }), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.total).toBe(0)
  })

  it('deve expor FORBIDDEN_ROLE quando o token é de um USER (403)', async () => {
    loginAs('USER')
    server.use(
      http.get(ADMIN_USERS_URL, () =>
        HttpResponse.json(apiErrorBody(403, 'FORBIDDEN_ROLE', 'Acesso restrito a administradores.'), {
          status: 403,
        }),
      ),
    )

    const { result } = renderHook(() => useAdminUsers({}), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.code).toBe('FORBIDDEN_ROLE')
  })

  it('deve manter a página anterior como placeholder quando a busca muda', async () => {
    loginAs('ADMIN')
    server.use(
      http.get(ADMIN_USERS_URL, ({ request }) => {
        const search = new URL(request.url).searchParams.get('search')
        return HttpResponse.json(buildPage(search ? adminUsersItems.slice(1, 2) : adminUsersItems))
      }),
    )
    const { result, rerender } = renderHook((params: AdminUsersParams) => useAdminUsers(params), {
      wrapper: createQueryWrapper(),
      initialProps: {},
    })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    rerender({ search: 'ana' })

    expect(result.current.isPlaceholderData).toBe(true)
    await waitFor(() => expect(result.current.data?.items).toHaveLength(1))
  })
})
