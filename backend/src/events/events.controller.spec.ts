import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import type { RecordEventOutcome } from './events.types';
import { EventsController } from './events.controller';
import type { EventsService } from './events.service';

describe('EventsController', () => {
  const event = {
    id: 1,
    userId: 7,
    ideaId: 42,
    eventType: 'IDEA_SUBMITTED' as const,
    points: 10,
    occurredAt: new Date('2026-09-10T10:00:00.000Z'),
    createdAt: new Date('2026-09-10T10:00:00.000Z'),
  };

  function setup(outcome: RecordEventOutcome) {
    const service = { register: jest.fn().mockResolvedValue(outcome) };
    const res = { status: jest.fn() };
    const controller = new EventsController(
      service as unknown as EventsService,
    );
    return { service, res, controller };
  }

  it('deve responder 201 quando o evento é gravado', async () => {
    // Arrange
    const { res, controller } = setup({ created: true, event });

    // Act
    const body = await controller.create(
      { ideaId: 42, eventType: 'IDEA_SUBMITTED' },
      res as unknown as Response,
    );

    // Assert
    expect(res.status).toHaveBeenCalledWith(HttpStatus.CREATED);
    expect(body).toEqual({ created: true, event });
  });

  it('deve responder 200 com o evento existente quando o evento é repetido', async () => {
    const { res, controller } = setup({ created: false, event });

    const body = await controller.create(
      { ideaId: 42, eventType: 'IDEA_SUBMITTED' },
      res as unknown as Response,
    );

    expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(body.created).toBe(false);
  });

  it('deve repassar ideia, tipo e data ao service quando recebe o body', async () => {
    const { service, res, controller } = setup({ created: true, event });
    const occurredAt = new Date('2026-09-01T00:00:00.000Z');

    await controller.create(
      { ideaId: 42, eventType: 'IDEA_APPROVED', occurredAt },
      res as unknown as Response,
    );

    expect(service.register).toHaveBeenCalledWith({
      ideaId: 42,
      eventType: 'IDEA_APPROVED',
      occurredAt,
    });
  });
});
