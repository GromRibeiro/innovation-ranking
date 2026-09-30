import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '../test/render'
import { invalidateScoreQueries } from './invalidation'
import { adminKeys, historyKeys, rankingKeys } from './queryKeys'

describe('invalidateScoreQueries', () => {
  it('deve invalidar o extrato só do usuário quando o id é informado', async () => {
    const client = createTestQueryClient()
    const invalidate = vi.spyOn(client, 'invalidateQueries')

    await invalidateScoreQueries(client, 5)

    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      rankingKeys.all,
      historyKeys.user(5),
      adminKeys.users(),
      adminKeys.audit(),
    ])
  })

  it('deve invalidar todos os extratos quando o id não é informado', async () => {
    const client = createTestQueryClient()
    const invalidate = vi.spyOn(client, 'invalidateQueries')

    await invalidateScoreQueries(client)

    expect(invalidate).toHaveBeenCalledWith({ queryKey: historyKeys.all })
  })
})
