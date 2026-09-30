import {
  DEFAULT_JWT_EXPIRES_IN_SECONDS,
  isPlaceholderSecret,
  resolveJwtConfig,
} from './jwt.config';

const STRONG_SECRET = 'a'.repeat(16) + 'b'.repeat(16) + 'c'.repeat(8);

describe('resolveJwtConfig', () => {
  it('deve usar o segredo do ambiente sem aviso quando JWT_SECRET é forte', () => {
    // Arrange
    const warn = jest.fn();

    // Act
    const config = resolveJwtConfig(
      { nodeEnv: 'production', secret: STRONG_SECRET },
      warn,
    );

    // Assert
    expect(config).toEqual({
      secret: STRONG_SECRET,
      expiresInSeconds: DEFAULT_JWT_EXPIRES_IN_SECONDS,
      ephemeralSecret: false,
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it('deve falhar no boot quando está em produção sem JWT_SECRET', () => {
    expect(() =>
      resolveJwtConfig({ nodeEnv: 'production', secret: '  ' }, jest.fn()),
    ).toThrow('JWT_SECRET não definida');
  });

  it('deve gerar segredo aleatório e avisar quando está em desenvolvimento sem JWT_SECRET', () => {
    // Arrange
    const warn = jest.fn();

    // Act
    const first = resolveJwtConfig({ nodeEnv: 'development' }, warn);
    const second = resolveJwtConfig({}, warn);

    // Assert
    expect(first.ephemeralSecret).toBe(true);
    expect(first.secret).toMatch(/^[0-9a-f]{64}$/);
    expect(second.secret).not.toBe(first.secret);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it.each(['change-me', 'troque-este-segredo', 'curto'])(
    'deve aceitar com aviso quando o segredo é fraco (%p)',
    (secret) => {
      const warn = jest.fn();

      const config = resolveJwtConfig({ secret }, warn);

      expect(config.secret).toBe(secret);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('fraca'));
    },
  );

  it.each([
    'troque-este-segredo-por-32-bytes-aleatorios',
    'troque-por-um-valor-bem-longo-e-aleatorio-000000',
    'change-me-please-this-is-a-long-placeholder-value',
    'CHANGE-ME-TOO-long-enough-to-pass-the-length-check',
  ])(
    'deve avisar como placeholder sem falhar em produção quando o segredo é valor de exemplo longo (%p)',
    (secret) => {
      // Arrange
      const warn = jest.fn();

      // Act
      const config = resolveJwtConfig({ nodeEnv: 'production', secret }, warn);

      // Assert
      expect(config.secret).toBe(secret);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('valor de exemplo'),
      );
    },
  );

  it('deve omitir o valor do segredo da mensagem quando avisa sobre placeholder', () => {
    // Arrange
    const warn = jest.fn();
    const secret = 'troque-este-segredo-por-32-bytes-aleatorios';

    // Act
    resolveJwtConfig({ secret }, warn);

    // Assert
    const [message] = warn.mock.calls[0] as [string];
    expect(message).not.toContain(secret);
  });

  it('deve avisar só pelo tamanho quando o segredo é curto e não é placeholder', () => {
    const warn = jest.fn();

    resolveJwtConfig({ secret: 'curto-mas-nao-exemplo' }, warn);

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('menos de 32 caracteres'),
    );
  });

  it.each([
    ['troque-qualquer-coisa', true],
    ['  Change-Me  ', true],
    ['changeme123', true],
    [STRONG_SECRET, false],
    ['meu-troque-no-meio-nao-conta-xxxxxxxxxxxx', false],
  ])(
    'deve classificar %p como placeholder = %p quando avalia o segredo',
    (secret, expected) => {
      expect(isPlaceholderSecret(secret)).toBe(expected);
    },
  );

  it('deve usar a validade configurada quando JWT_EXPIRES_IN_SECONDS é válida', () => {
    const config = resolveJwtConfig(
      { secret: STRONG_SECRET, expiresInSeconds: ' 900 ' },
      jest.fn(),
    );

    expect(config.expiresInSeconds).toBe(900);
  });

  it.each(['abc', '59', '604801', '1.5', '-60'])(
    'deve falhar quando JWT_EXPIRES_IN_SECONDS é inválida (%p)',
    (expiresInSeconds) => {
      expect(() =>
        resolveJwtConfig({ secret: STRONG_SECRET, expiresInSeconds }, jest.fn()),
      ).toThrow('JWT_EXPIRES_IN_SECONDS inválida');
    },
  );
});
