import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateEventDto } from './create-event.dto';

async function errorsFor(body: Record<string, unknown>) {
  const dto = plainToInstance(CreateEventDto, body);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, fields: errors.map((e) => e.property) };
}

describe('CreateEventDto', () => {
  it('deve ser válido quando ideaId e eventType automático são informados', async () => {
    const { fields } = await errorsFor({
      ideaId: 1,
      eventType: 'IDEA_SUBMITTED',
    });

    expect(fields).toEqual([]);
  });

  it('deve converter occurredAt ISO em Date quando a data é válida', async () => {
    const { dto, fields } = await errorsFor({
      ideaId: 1,
      eventType: 'IDEA_APPROVED',
      occurredAt: '2026-09-01T10:00:00.000Z',
    });

    expect(fields).toEqual([]);
    expect(dto.occurredAt).toEqual(new Date('2026-09-01T10:00:00.000Z'));
  });

  it.each(['MANUAL_ADJUSTMENT', 'REVERSAL', 'OTHER'])(
    'deve rejeitar eventType quando o valor é %s',
    async (eventType) => {
      const { fields } = await errorsFor({ ideaId: 1, eventType });

      expect(fields).toEqual(['eventType']);
    },
  );

  it.each([0, -1, 1.5, '1', 2_147_483_648])(
    'deve rejeitar ideaId quando o valor é %p',
    async (ideaId) => {
      const { fields } = await errorsFor({
        ideaId,
        eventType: 'IDEA_SUBMITTED',
      });

      expect(fields).toEqual(['ideaId']);
    },
  );

  it('deve rejeitar occurredAt quando a data é inválida', async () => {
    const { fields } = await errorsFor({
      ideaId: 1,
      eventType: 'IDEA_SUBMITTED',
      occurredAt: 'ontem',
    });

    expect(fields).toEqual(['occurredAt']);
  });

  it('deve rejeitar campos extras quando o body tem propriedade desconhecida', async () => {
    const { fields } = await errorsFor({
      ideaId: 1,
      eventType: 'IDEA_SUBMITTED',
      points: 999,
    });

    expect(fields).toEqual(['points']);
  });
});
