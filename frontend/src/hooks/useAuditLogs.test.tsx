import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiErrorBody, auditLogsItems, buildPage } from '../test/fixtures'
import { AUDIT_LOGS_URL } from '../test/handlers'
import { createQueryWrapper, loginAs } from '../test/render'
import { server } from '../test/server'
import { useAuditLogs } from './useAuditLogs'

describe('useAuditLogs', () => {
  it('deve retornar os registros quando a API responde com sucesso', async () => {
    loginAs('ADMIN')

    const { result } = renderHook(() => useAuditLogs({ page: 1 }), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.items).toEqual(auditLogsItems)
  })

  it('deve repassar ação e página na query quando há filtros', async () => {
    loginAs('ADMIN')
    let search = ''
    server.use(
      http.get(AUDIT_LOGS_URL, ({ request }) => {
        search = new URL(request.url).search
        return HttpResponse.json(buildPage([]))
      }),
    )

    const { result } = renderHook(() => useAuditLogs({ action: 'SCORE_ADJUSTMENT', page: 2, pageSize: 20 }), {
      wrapper: createQueryWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(search).toBe('?action=SCORE_ADJUSTMENT&page=2&pageSize=20')
    expect(result.current.data?.items).toEqual([])
  })

  it('deve expor INVALID_DATE_RANGE quando o período é inválido (400)', async () => {
    loginAs('ADMIN')
    server.use(
      http.get(AUDIT_LOGS_URL, () =>
        HttpResponse.json(apiErrorBody(400, 'INVALID_DATE_RANGE', 'Intervalo inválido.'), { status: 400 }),
      ),
    )

    const { result } = renderHook(() => useAuditLogs({}), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.code).toBe('INVALID_DATE_RANGE')
  })
})
