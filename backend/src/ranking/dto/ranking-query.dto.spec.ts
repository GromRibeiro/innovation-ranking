import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RankingPeriodQueryDto, RankingQueryDto } from './ranking-query.dto';

async function parse(query: Record<string, string>) {
  const dto = plainToInstance(RankingQueryDto, query);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, fields: errors.map((e) => e.property) };
}

describe('RankingQueryDto', () => {
  it('deve converter os números da query string quando os valores são válidos', async () => {
    const { dto, fields } = await parse({
      period: 'month',
      year: '2026',
      month: '8',
      limit: '10',
    });

    expect(fields).toEqual([]);
    expect(dto).toMatchObject({ period: 'month', year: 2026, month: 8, limit: 10 });
  });

  it('deve aceitar query vazia quando todos os filtros são opcionais', async () => {
    expect((await parse({})).fields).toEqual([]);
  });

  it.each([
    [{ period: 'week' }, 'period'],
    [{ year: '1999' }, 'year'],
    [{ year: 'abc' }, 'year'],
    [{ month: '0' }, 'month'],
    [{ month: '13' }, 'month'],
    [{ month: '1.5' }, 'month'],
    [{ limit: '0' }, 'limit'],
    [{ limit: '101' }, 'limit'],
    [{ email: 'x@y.com' }, 'email'],
  ])('deve rejeitar a query %p no campo %s', async (query, field) => {
    expect((await parse(query)).fields).toEqual([field]);
  });
});

describe('RankingPeriodQueryDto', () => {
  async function parsePeriod(query: Record<string, string>) {
    const dto = plainToInstance(RankingPeriodQueryDto, query);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    return { dto, fields: errors.map((e) => e.property) };
  }

  it('deve converter período, ano e mês quando os valores são válidos', async () => {
    const { dto, fields } = await parsePeriod({
      period: 'month',
      year: '2026',
      month: '9',
    });

    expect(fields).toEqual([]);
    expect(dto).toMatchObject({ period: 'month', year: 2026, month: 9 });
  });

  it.each([
    [{ period: 'day' }, 'period'],
    [{ year: '2101' }, 'year'],
    [{ month: '13' }, 'month'],
    [{ limit: '10' }, 'limit'],
  ])('deve rejeitar a query %p no campo %s', async (query, field) => {
    expect((await parsePeriod(query)).fields).toEqual([field]);
  });
});
