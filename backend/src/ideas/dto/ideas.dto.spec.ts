import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ChangeIdeaStatusDto } from './change-idea-status.dto';
import { CreateIdeaDto } from './create-idea.dto';

async function validateBody<T extends object>(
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

const VALID_IDEA = {
  title: 'Chatbot de onboarding',
  description: 'Assistente interno para novos colaboradores.',
};

describe('CreateIdeaDto', () => {
  it('deve ser válido quando todos os campos estão corretos', async () => {
    const { fields } = await validateBody(CreateIdeaDto, VALID_IDEA);

    expect(fields).toEqual([]);
  });

  it('deve remover espaços das pontas quando title e description têm espaços', async () => {
    const { dto } = await validateBody(CreateIdeaDto, {
      ...VALID_IDEA,
      title: '   Chatbot   ',
      description: '  Descrição com espaços  ',
    });

    expect(dto.title).toBe('Chatbot');
    expect(dto.description).toBe('Descrição com espaços');
  });

  it('deve rejeitar title quando tem menos de 3 caracteres após trim', async () => {
    const { fields } = await validateBody(CreateIdeaDto, {
      ...VALID_IDEA,
      title: '  ab  ',
    });

    expect(fields).toEqual(['title']);
  });

  it('deve rejeitar description quando tem menos de 10 caracteres', async () => {
    const { fields } = await validateBody(CreateIdeaDto, {
      ...VALID_IDEA,
      description: 'curta',
    });

    expect(fields).toEqual(['description']);
  });

  it('deve rejeitar title quando não é texto', async () => {
    const { fields } = await validateBody(CreateIdeaDto, {
      ...VALID_IDEA,
      title: 123,
    });

    expect(fields).toEqual(['title']);
  });

  it('deve rejeitar authorId no body quando o cliente tenta escolher o autor', async () => {
    const { fields } = await validateBody(CreateIdeaDto, {
      ...VALID_IDEA,
      authorId: 7,
    });

    expect(fields).toEqual(['authorId']);
  });

  it('deve rejeitar campo extra quando o body tenta definir status', async () => {
    const { fields } = await validateBody(CreateIdeaDto, {
      ...VALID_IDEA,
      status: 'IMPLEMENTED',
    });

    expect(fields).toEqual(['status']);
  });
});

describe('ChangeIdeaStatusDto', () => {
  it.each(['SUBMITTED', 'APPROVED_FOR_EVALUATION', 'IMPLEMENTED', 'REJECTED'])(
    'deve aceitar o formato quando o status é %s',
    async (status) => {
      const { fields } = await validateBody(ChangeIdeaStatusDto, { status });

      expect(fields).toEqual([]);
    },
  );

  it('deve rejeitar status quando o valor não pertence ao enum', async () => {
    const { fields } = await validateBody(ChangeIdeaStatusDto, {
      status: 'DONE',
    });

    expect(fields).toEqual(['status']);
  });

  it('deve rejeitar status quando ausente', async () => {
    const { fields } = await validateBody(ChangeIdeaStatusDto, {});

    expect(fields).toEqual(['status']);
  });

  it('deve aceitar o body sem justification quando ela não é enviada', async () => {
    const { dto, fields } = await validateBody(ChangeIdeaStatusDto, {
      status: 'APPROVED_FOR_EVALUATION',
    });

    expect(fields).toEqual([]);
    expect(dto.justification).toBeUndefined();
  });

  it('deve aceitar e remover espaços das pontas quando justification tem 10+ caracteres', async () => {
    const { dto, fields } = await validateBody(ChangeIdeaStatusDto, {
      status: 'APPROVED_FOR_EVALUATION',
      justification: '   Aprovada pelo comitê.   ',
    });

    expect(fields).toEqual([]);
    expect(dto.justification).toBe('Aprovada pelo comitê.');
  });

  it.each([['curta'], ['   123456789   '], [''], [123]])(
    'deve rejeitar justification quando é inválida (%p)',
    async (justification) => {
      const { fields } = await validateBody(ChangeIdeaStatusDto, {
        status: 'APPROVED_FOR_EVALUATION',
        justification,
      });

      expect(fields).toEqual(['justification']);
    },
  );
});
