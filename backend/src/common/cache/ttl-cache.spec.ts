import { TtlCache } from './ttl-cache';

describe('TtlCache', () => {
  let now: number;
  const clock = () => now;

  beforeEach(() => {
    now = 1_000;
  });

  it('deve reutilizar o valor quando a chave é pedida dentro do TTL', async () => {
    const cache = new TtlCache<number>(100, clock);
    const factory = jest.fn().mockResolvedValue(1);

    await cache.getOrCreate('k', factory);
    now += 99;
    const second = await cache.getOrCreate('k', factory);

    expect(second).toBe(1);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('deve gerar de novo quando o TTL expirou', async () => {
    const cache = new TtlCache<number>(100, clock);
    const factory = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);

    await cache.getOrCreate('k', factory);
    now += 100;
    const second = await cache.getOrCreate('k', factory);

    expect(second).toBe(2);
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('deve compartilhar a mesma geração quando há pedidos simultâneos', async () => {
    const cache = new TtlCache<number>(100, clock);
    const factory = jest.fn().mockResolvedValue(7);

    const [a, b] = await Promise.all([
      cache.getOrCreate('k', factory),
      cache.getOrCreate('k', factory),
    ]);

    expect([a, b]).toEqual([7, 7]);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('deve separar os valores quando as chaves são diferentes', async () => {
    const cache = new TtlCache<string>(100, clock);

    const a = await cache.getOrCreate('a', () => Promise.resolve('A'));
    const b = await cache.getOrCreate('b', () => Promise.resolve('B'));

    expect([a, b]).toEqual(['A', 'B']);
    expect(cache.size).toBe(2);
  });

  it('deve não guardar a rejeição quando a geração falha', async () => {
    const cache = new TtlCache<number>(100, clock);
    const factory = jest
      .fn()
      .mockRejectedValueOnce(new Error('falhou'))
      .mockResolvedValueOnce(3);

    await expect(cache.getOrCreate('k', factory)).rejects.toThrow('falhou');
    const retry = await cache.getOrCreate('k', factory);

    expect(retry).toBe(3);
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('deve não usar cache quando o TTL é zero', async () => {
    const cache = new TtlCache<number>(0, clock);
    const factory = jest.fn().mockResolvedValue(1);

    await cache.getOrCreate('k', factory);
    await cache.getOrCreate('k', factory);

    expect(factory).toHaveBeenCalledTimes(2);
    expect(cache.size).toBe(0);
  });

  it('deve remover a entrada mais antiga quando atinge o limite de entradas', async () => {
    const cache = new TtlCache<string>(100, clock, 2);
    const factoryA = jest.fn().mockResolvedValue('A');

    await cache.getOrCreate('a', factoryA);
    await cache.getOrCreate('b', () => Promise.resolve('B'));
    await cache.getOrCreate('c', () => Promise.resolve('C'));
    await cache.getOrCreate('a', factoryA);

    expect(factoryA).toHaveBeenCalledTimes(2);
    expect(cache.size).toBe(2);
  });

  it('deve esvaziar o cache quando clear é chamado', async () => {
    const cache = new TtlCache<number>(100, clock);
    await cache.getOrCreate('k', () => Promise.resolve(1));

    cache.clear();

    expect(cache.size).toBe(0);
  });
});
