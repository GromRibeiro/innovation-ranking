import { describe, expect, it } from 'vitest'
import { buildIdea, buildPendingIdea } from '../test/fixtures'
import { getPendingClassificationIds } from './ideas'

describe('getPendingClassificationIds', () => {
  it('deve retornar os ids pendentes em ordem crescente quando há ideias PENDING', () => {
    const ideas = [buildPendingIdea({ id: 210 }), buildIdea({ id: 148 }), buildPendingIdea({ id: 200 })]

    expect(getPendingClassificationIds(ideas)).toEqual([200, 210])
  })

  it('deve retornar lista vazia quando todas as ideias estão concluídas ou falharam', () => {
    const ideas = [buildIdea(), buildIdea({ id: 147, aiStatus: 'FAILED', category: null })]

    expect(getPendingClassificationIds(ideas)).toEqual([])
  })
})
