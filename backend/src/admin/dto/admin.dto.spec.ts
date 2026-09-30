import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AdjustScoreDto,
  AdminUsersQueryDto,
  AuditLogsQueryDto,
  RevertEventDto,
  UpdateScoringRuleDto,
} from './admin.dto';

async function check<T extends object>(
  cls: new () => T,
  body: Record<string, unknown>,
) {
  const dto = plainToInstance(cls, body);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, fields: errors.map((e) => e.property) };
}

const JUSTIFICATION = 'Correção de pontos duplicados';

describe('AdjustScoreDto', () => {
  it.each([-25, 30, -10_000, 10_000])(
    'deve ser válido quando points é %p e há justificativa',
    async (points) => {
      expect(
        (await check(AdjustScoreDto, { points, justification: JUSTIFICATION }))
          .fields,
      ).toEqual([]);
    },
  );

  it('deve rejeitar justification quando está ausente', async () => {
    expect((await check(AdjustScoreDto, { points: 10 })).fields).toEqual([
      'justification',
    ]);
  });

  it('deve rejeitar justification quando tem menos de 10 caracteres após trim', async () => {
    const { fields } = await check(AdjustScoreDto, {
      points: 10,
      justification: '   curta     ',
    });

    expect(fields).toEqual(['justification']);
  });

  it('deve remover espaços das pontas quando a justificativa é válida', async () => {
    const { dto } = await check(AdjustScoreDto, {
      points: 10,
      justification: `   ${JUSTIFICATION}   `,
    });

    expect(dto.justification).toBe(JUSTIFICATION);
  });

  it('deve rejeitar justification quando não é texto', async () => {
    const { fields } = await check(AdjustScoreDto, {
      points: 10,
      justification: 1234567890123,
    });

    expect(fields).toEqual(['justification']);
  });

  it.each([0, 1.5, '10', 10_001, -10_001, null])(
    'deve rejeitar points quando o valor é %p',
    async (points) => {
      expect(
        (await check(AdjustScoreDto, { points, justification: JUSTIFICATION }))
          .fields,
      ).toEqual(['points']);
    },
  );

  it('deve rejeitar actorId no body quando o cliente tenta definir o autor', async () => {
    const { fields } = await check(AdjustScoreDto, {
      points: 10,
      justification: JUSTIFICATION,
      actorId: 1,
    });

    expect(fields).toEqual(['actorId']);
  });
});

describe('mensagens da justificativa', () => {
  async function messages(justification: unknown) {
    const errors = await validate(
      plainToInstance(RevertEventDto, { justification }),
    );
    return errors.flatMap((e) => Object.values(e.constraints ?? {}));
  }

  it.each([
    [undefined, 'justification é obrigatória (mínimo 10 caracteres).'],
    [null, 'justification é obrigatória (mínimo 10 caracteres).'],
    [42, 'justification deve ser um texto.'],
    ['   curta  ', 'justification deve ter no mínimo 10 caracteres.'],
    ['a'.repeat(1001), 'justification deve ter no máximo 1000 caracteres.'],
  ])(
    'deve devolver uma única mensagem específica quando a justificativa é %p',
    async (justification, expected) => {
      expect(await messages(justification)).toEqual([expected]);
    },
  );
});

describe('RevertEventDto', () => {
  it('deve ser válido quando há justificativa suficiente', async () => {
    expect(
      (await check(RevertEventDto, { justification: JUSTIFICATION })).fields,
    ).toEqual([]);
  });

  it('deve rejeitar quando a justificativa é curta', async () => {
    expect(
      (await check(RevertEventDto, { justification: '123456789' })).fields,
    ).toEqual(['justification']);
  });

  it('deve rejeitar quando a justificativa passa de 1000 caracteres', async () => {
    expect(
      (await check(RevertEventDto, { justification: 'a'.repeat(1001) })).fields,
    ).toEqual(['justification']);
  });
});

describe('UpdateScoringRuleDto', () => {
  it('deve aceitar peso zero quando há justificativa', async () => {
    expect(
      (
        await check(UpdateScoringRuleDto, {
          points: 0,
          justification: JUSTIFICATION,
        })
      ).fields,
    ).toEqual([]);
  });

  it.each([-1, 10_001, 2.5])(
    'deve rejeitar points quando o valor é %p',
    async (points) => {
      expect(
        (
          await check(UpdateScoringRuleDto, {
            points,
            justification: JUSTIFICATION,
          })
        ).fields,
      ).toEqual(['points']);
    },
  );

  it('deve rejeitar quando falta justificativa', async () => {
    expect((await check(UpdateScoringRuleDto, { points: 60 })).fields).toEqual([
      'justification',
    ]);
  });
});

describe('AuditLogsQueryDto', () => {
  it('deve converter filtros da query string quando são válidos', async () => {
    const { dto, fields } = await check(AuditLogsQueryDto, {
      action: 'SCORE_REVERSAL',
      targetType: 'USER',
      targetId: '5',
      from: '2026-09-01T00:00:00.000Z',
      page: '2',
    });

    expect(fields).toEqual([]);
    expect(dto.targetId).toBe(5);
    expect(dto.from).toEqual(new Date('2026-09-01T00:00:00.000Z'));
    expect(dto.page).toBe(2);
  });

  it.each([
    [{ action: 'DELETE' }, 'action'],
    [{ targetType: 'EMAIL' }, 'targetType'],
    [{ targetId: '0' }, 'targetId'],
    [{ from: 'ontem' }, 'from'],
    [{ to: 'amanhã' }, 'to'],
    [{ pageSize: '500' }, 'pageSize'],
  ])('deve rejeitar %p no campo %s', async (query, field) => {
    expect((await check(AuditLogsQueryDto, query)).fields).toEqual([field]);
  });
});

describe('AdminUsersQueryDto', () => {
  it('deve aceitar busca e paginação quando os valores são válidos', async () => {
    const { dto, fields } = await check(AdminUsersQueryDto, {
      search: 'débora',
      page: '2',
      pageSize: '10',
    });

    expect(fields).toEqual([]);
    expect(dto).toMatchObject({ search: 'débora', page: 2, pageSize: 10 });
  });

  it('deve aceitar a consulta quando nenhum parâmetro é informado', async () => {
    expect((await check(AdminUsersQueryDto, {})).fields).toEqual([]);
  });

  it('deve rejeitar search quando tem mais de 100 caracteres', async () => {
    const { fields } = await check(AdminUsersQueryDto, {
      search: 'a'.repeat(101),
    });

    expect(fields).toEqual(['search']);
  });

  it('deve rejeitar search quando o parâmetro é repetido (array)', async () => {
    const { fields } = await check(AdminUsersQueryDto, { search: ['a', 'b'] });

    expect(fields).toEqual(['search']);
  });

  it('deve rejeitar pageSize quando passa de 100', async () => {
    const { fields } = await check(AdminUsersQueryDto, { pageSize: '101' });

    expect(fields).toEqual(['pageSize']);
  });
});
