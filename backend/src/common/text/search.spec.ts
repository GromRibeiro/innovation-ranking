import { Prisma } from '../../generated/prisma/client';
import {
  ACCENTED_CHARS,
  PLAIN_CHARS,
  containsPattern,
  escapeLikePattern,
  normalizeSearchTerm,
  unaccentedLower,
} from './search';

describe('search utils', () => {
  describe('normalizeSearchTerm', () => {
    it('deve remover acentos e converter para minúsculas quando o termo tem acentuação', () => {
      expect(normalizeSearchTerm('DÉBORA Conceição')).toBe('debora conceicao');
    });

    it('deve colapsar e aparar espaços quando o termo tem espaços extras', () => {
      expect(normalizeSearchTerm('  ana   teixeira ')).toBe('ana teixeira');
    });
  });

  describe('escapeLikePattern', () => {
    it('deve escapar %, _ e barra invertida quando o termo contém curingas do LIKE', () => {
      expect(escapeLikePattern('50%_a\\b')).toBe('50\\%\\_a\\\\b');
    });
  });

  describe('containsPattern', () => {
    it('deve devolver %termo% normalizado e escapado quando há termo', () => {
      expect(containsPattern(' Jõao_ ')).toBe('%joao\\_%');
    });

    it.each([undefined, '', '   '])(
      'deve devolver null quando o termo é vazio (%p)',
      (search) => {
        expect(containsPattern(search)).toBeNull();
      },
    );
  });

  it('deve mapear cada letra acentuada para a letra sem acento na mesma posição', () => {
    // Arrange / Act
    const mapped = Array.from(ACCENTED_CHARS, (c) => normalizeSearchTerm(c));

    // Assert
    expect(mapped.join('')).toBe(PLAIN_CHARS);
  });

  it('deve gerar translate(lower(coluna)) parametrizado quando monta a expressão SQL', () => {
    const sql = unaccentedLower(Prisma.raw('u."name"'));

    expect(sql.sql).toBe('translate(lower(u."name"), ?, ?)');
    expect(sql.values).toEqual([ACCENTED_CHARS, PLAIN_CHARS]);
  });
});
