import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { IdeasController } from './ideas.controller';
import type { IdeasService } from './ideas.service';

const USER = { id: 7, role: 'USER' as const };

describe('IdeasController', () => {
  const result = { idea: { id: 1 }, scoreEvent: null };

  function setup() {
    const service = {
      create: jest.fn().mockResolvedValue(result),
      changeStatus: jest.fn().mockResolvedValue(result),
      listMine: jest.fn().mockResolvedValue([]),
    };
    return {
      service,
      controller: new IdeasController(service as unknown as IdeasService),
    };
  }

  it('deve proteger todas as rotas com JwtAuthGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, IdeasController)).toEqual([
      JwtAuthGuard,
    ]);
  });

  it('deve usar o usuário do token como autor quando recebe POST', async () => {
    // Arrange
    const { service, controller } = setup();

    // Act
    const response = await controller.create(
      { title: 'Título', description: 'Descrição da ideia' },
      USER,
    );

    // Assert
    expect(service.create).toHaveBeenCalledWith({
      authorId: 7,
      title: 'Título',
      description: 'Descrição da ideia',
    });
    expect(response).toBe(result);
  });

  it('deve delegar a transição com o id da rota e o usuário autenticado quando recebe PATCH', async () => {
    const { service, controller } = setup();

    await controller.changeStatus(42, { status: 'REJECTED' }, USER);

    expect(service.changeStatus).toHaveBeenCalledWith(
      { ideaId: 42, status: 'REJECTED' },
      USER,
    );
  });

  it('deve repassar a justificativa do body quando o PATCH a informa', async () => {
    const { service, controller } = setup();
    const admin = { id: 31, role: 'ADMIN' as const };

    await controller.changeStatus(
      42,
      {
        status: 'APPROVED_FOR_EVALUATION',
        justification: 'Aprovada pelo comitê de inovação.',
      },
      admin,
    );

    expect(service.changeStatus).toHaveBeenCalledWith(
      {
        ideaId: 42,
        status: 'APPROVED_FOR_EVALUATION',
        justification: 'Aprovada pelo comitê de inovação.',
      },
      admin,
    );
  });

  it('deve listar as ideias do usuário do token quando recebe GET mine', async () => {
    const { service, controller } = setup();

    await expect(controller.listMine(USER)).resolves.toEqual([]);

    expect(service.listMine).toHaveBeenCalledWith(USER);
  });
});
