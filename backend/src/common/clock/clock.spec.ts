import { SystemClock } from './clock';

describe('SystemClock', () => {
  afterEach(() => jest.useRealTimers());

  it('deve devolver o instante atual quando now é chamado', () => {
    // Arrange
    jest.useFakeTimers({ now: new Date('2026-09-29T12:00:00.000Z') });

    // Act
    const now = new SystemClock().now();

    // Assert
    expect(now.toISOString()).toBe('2026-09-29T12:00:00.000Z');
  });
});
