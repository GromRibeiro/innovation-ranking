import { describe, expect, it } from 'vitest'
import { loginUsersFixture } from '../test/fixtures'
import { ApiError } from './api'
import { getLoginUsers, login } from './authApi'

describe('authApi', () => {
  it('deve listar os usuários do seletor quando chama GET /auth/users', async () => {
    await expect(getLoginUsers()).resolves.toEqual(loginUsersFixture)
  })

  it('deve retornar token e usuário quando o login é de um id existente', async () => {
    const response = await login(31)

    expect(response).toMatchObject({ tokenType: 'Bearer', expiresIn: 3600, user: { id: 31, role: 'ADMIN' } })
  })

  it('deve lançar INVALID_CREDENTIALS quando o id não existe', async () => {
    const error = await login(999).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' })
  })
})
