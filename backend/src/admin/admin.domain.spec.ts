import { InvalidRequestError } from '../common/errors/domain-errors';
import {
  assertValidRange,
  requireJustification,
  reversalOccurredAt,
} from './admin.domain';

describe('requireJustification', () => {
  it('deve devolver o texto sem espaços nas pontas quando tem 10 caracteres ou mais', () => {
    expect(requireJustification('  1234567890  ')).toBe('1234567890');
  });

  it.each([undefined, null, '', '         ', '123456789', ' 12345678 '])(
    'deve lançar INVALID_JUSTIFICATION quando a justificativa é %p',
    (text) => {
      expect(() => requireJustification(text)).toThrow(InvalidRequestError);
    },
  );

  it('deve lançar INVALID_JUSTIFICATION quando passa de 1000 caracteres', () => {
    expect(() => requireJustification('a'.repeat(1001))).toThrow(
      expect.objectContaining({ code: 'INVALID_JUSTIFICATION' }),
    );
  });
});

describe('reversalOccurredAt', () => {
  const original = new Date('2026-08-30T13:44:00.000Z');

  it('deve usar agora quando o evento original é anterior', () => {
    const now = new Date('2026-09-29T12:00:00.000Z');

    expect(reversalOccurredAt(now, original)).toBe(now);
  });

  it('deve usar a data do original quando agora é anterior a ela (relógio atrasado)', () => {
    const now = new Date('2026-08-01T00:00:00.000Z');

    expect(reversalOccurredAt(now, original)).toBe(original);
  });
});

describe('assertValidRange', () => {
  it.each([
    [undefined, undefined],
    [new Date('2026-09-01'), undefined],
    [undefined, new Date('2026-09-01')],
    [new Date('2026-09-01'), new Date('2026-09-02')],
  ])('não deve lançar quando o intervalo é %p → %p', (from, to) => {
    expect(assertValidRange(from, to)).toBeUndefined();
  });

  it('deve lançar INVALID_DATE_RANGE quando from é posterior a to', () => {
    expect(() =>
      assertValidRange(new Date('2026-09-02'), new Date('2026-09-01')),
    ).toThrow(expect.objectContaining({ code: 'INVALID_DATE_RANGE' }));
  });
});
