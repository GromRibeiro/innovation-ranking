import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { myIdeasFixture } from '../test/fixtures'
import { IDEAS_URL, IDEA_STATUS_URL } from '../test/handlers'
import { server } from '../test/server'
import { changeIdeaStatus, createIdea, getMyIdeas } from './ideasApi'

describe('ideasApi', () => {
  it('deve listar as ideias do usuário quando chama GET /ideas/mine', async () => {
    await expect(getMyIdeas()).resolves.toEqual(myIdeasFixture)
  })

  it('deve enviar título e descrição sem espaços nas pontas e sem authorId quando cria a ideia', async () => {
    let body: unknown
    server.use(
      http.post(IDEAS_URL, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ idea: {}, scoreEvent: null }, { status: 201 })
      }),
    )

    await createIdea({ title: '  Chatbot  ', description: '  Assistente interno para dúvidas.  ' })

    expect(body).toEqual({ title: 'Chatbot', description: 'Assistente interno para dúvidas.' })
  })

  it('deve enviar o novo status via PATCH quando altera o status da ideia', async () => {
    let received: { id: string; body: unknown } | undefined
    server.use(
      http.patch(IDEA_STATUS_URL, async ({ request, params }) => {
        received = { id: String(params.id), body: await request.json() }
        return HttpResponse.json({ idea: {}, scoreEvent: null })
      }),
    )

    await changeIdeaStatus(151, 'IMPLEMENTED')

    expect(received).toEqual({ id: '151', body: { status: 'IMPLEMENTED' } })
  })

  it('deve enviar a justificativa sem espaços nas pontas quando ela é informada', async () => {
    let body: unknown
    server.use(
      http.patch(IDEA_STATUS_URL, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ idea: {}, scoreEvent: null })
      }),
    )

    await changeIdeaStatus(151, 'IMPLEMENTED', '  Implantada em produção pelo time.  ')

    expect(body).toEqual({ status: 'IMPLEMENTED', justification: 'Implantada em produção pelo time.' })
  })

  it('deve trazer allowedTransitions em cada ideia quando lista GET /ideas/mine', async () => {
    const ideas = await getMyIdeas()

    expect(ideas.map((idea) => idea.allowedTransitions)).toEqual([
      ['APPROVED_FOR_EVALUATION', 'REJECTED'],
      ['IMPLEMENTED', 'REJECTED'],
      [],
      [],
    ])
  })
})
