import { BadRequestException } from '@nestjs/common';
import { ParseIdPipe } from './parse-id.pipe';

describe('ParseIdPipe', () => {
  const pipe = new ParseIdPipe();

  it('deve converter para número quando o id é um inteiro positivo', () => {
    expect(pipe.transform('42')).toBe(42);
  });

  it('deve aceitar o maior int4 quando o id é 2147483647', () => {
    expect(pipe.transform('2147483647')).toBe(2_147_483_647);
  });

  it.each([
    'abc',
    '0',
    '-1',
    '1.5',
    '',
    ' 1',
    '2147483648',
    '99999999999999999999',
  ])('deve lançar 400 INVALID_ID quando o id é %p', (value) => {
    const act = () => pipe.transform(value);

    expect(act).toThrow(BadRequestException);
    expect(act).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({ code: 'INVALID_ID' }),
      }),
    );
  });
});
