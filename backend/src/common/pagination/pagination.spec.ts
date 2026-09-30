import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { buildPage, resolvePageRequest } from './pagination';
import { PaginationQueryDto } from './pagination-query.dto';

describe('resolvePageRequest', () => {
  it('deve usar página 1 e 20 itens quando nada é informado', () => {
    expect(resolvePageRequest({})).toEqual({ page: 1, pageSize: 20, skip: 0 });
  });

  it('deve calcular o skip a partir da página e do tamanho quando informados', () => {
    expect(resolvePageRequest({ page: 3, pageSize: 25 })).toEqual({
      page: 3,
      pageSize: 25,
      skip: 50,
    });
  });
});

describe('buildPage', () => {
  it('deve arredondar o total de páginas para cima quando o último bloco é parcial', () => {
    expect(buildPage(['a'], 41, { page: 3, pageSize: 20 })).toEqual({
      items: ['a'],
      page: 3,
      pageSize: 20,
      total: 41,
      totalPages: 3,
    });
  });

  it('deve devolver zero páginas quando não há itens', () => {
    expect(buildPage([], 0, { page: 1, pageSize: 20 }).totalPages).toBe(0);
  });
});

describe('PaginationQueryDto', () => {
  async function fields(query: Record<string, string>) {
    const errors = await validate(plainToInstance(PaginationQueryDto, query));
    return errors.map((e) => e.property);
  }

  it('deve converter page e pageSize quando são inteiros válidos', async () => {
    const dto = plainToInstance(PaginationQueryDto, { page: '2', pageSize: '50' });

    expect(await validate(dto)).toEqual([]);
    expect(dto).toMatchObject({ page: 2, pageSize: 50 });
  });

  it.each([
    [{ page: '0' }, 'page'],
    [{ page: 'x' }, 'page'],
    [{ pageSize: '101' }, 'pageSize'],
    [{ pageSize: '0' }, 'pageSize'],
  ])('deve rejeitar %p no campo %s', async (query, field) => {
    expect(await fields(query)).toEqual([field]);
  });
});
