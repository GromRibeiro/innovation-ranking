import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from './login.dto';

async function invalidFields(body: Record<string, unknown>) {
  const errors = await validate(plainToInstance(LoginDto, body), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.map((e) => e.property);
}

describe('LoginDto', () => {
  it('deve ser válido quando userId é inteiro positivo', async () => {
    expect(await invalidFields({ userId: 31 })).toEqual([]);
  });

  it.each([0, -1, '5', 1.5, null])(
    'deve rejeitar userId quando o valor é %p',
    async (userId) => {
      expect(await invalidFields({ userId })).toEqual(['userId']);
    },
  );

  it('deve rejeitar campos extras quando o body tenta enviar senha ou papel', async () => {
    expect(
      await invalidFields({ userId: 5, role: 'ADMIN', password: 'x' }),
    ).toEqual(['role', 'password']);
  });
});
