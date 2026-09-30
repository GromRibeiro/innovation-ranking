import { resolveIdeasConfig } from './ideas.config';

describe('resolveIdeasConfig', () => {
  it.each([undefined, '', '   '])(
    'deve desligar a auto-avaliação sem aviso quando IDEA_SELF_REVIEW é %p',
    (selfReview) => {
      // Arrange
      const warn = jest.fn();

      // Act
      const config = resolveIdeasConfig({ selfReview }, warn);

      // Assert
      expect(config).toEqual({ selfReview: false });
      expect(warn).not.toHaveBeenCalled();
    },
  );

  it.each(['true', 'TRUE', ' True ', '1', 'yes', 'on'])(
    'deve ligar a auto-avaliação quando IDEA_SELF_REVIEW é %p',
    (selfReview) => {
      const config = resolveIdeasConfig({ selfReview }, jest.fn());

      expect(config.selfReview).toBe(true);
    },
  );

  it.each(['false', 'FALSE', '0', 'no', 'off'])(
    'deve desligar a auto-avaliação quando IDEA_SELF_REVIEW é %p',
    (selfReview) => {
      const config = resolveIdeasConfig({ selfReview }, jest.fn());

      expect(config.selfReview).toBe(false);
    },
  );

  it('deve avisar e usar false quando IDEA_SELF_REVIEW é inválida', () => {
    // Arrange
    const warn = jest.fn();

    // Act
    const config = resolveIdeasConfig({ selfReview: 'talvez' }, warn);

    // Assert
    expect(config.selfReview).toBe(false);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('IDEA_SELF_REVIEW inválida'),
    );
  });
});
