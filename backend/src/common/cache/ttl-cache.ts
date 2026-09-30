/**
 * Cache em memória com TTL que guarda a PROMESSA do valor: requisições
 * simultâneas para a mesma chave compartilham uma única geração. Rejeições não
 * ficam em cache. Tamanho limitado (remove a entrada mais antiga).
 * Local ao processo: cada instância da API tem o seu.
 */
export class TtlCache<T> {
  private readonly entries = new Map<
    string,
    { expiresAt: number; value: Promise<T> }
  >();

  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number,
    private readonly maxEntries = 500,
  ) {}

  getOrCreate(key: string, factory: () => Promise<T>): Promise<T> {
    if (this.ttlMs <= 0) return factory();
    const current = this.entries.get(key);
    if (current && current.expiresAt > this.now()) return current.value;

    this.entries.delete(key);
    if (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next();
      if (!oldest.done) this.entries.delete(oldest.value);
    }
    const value = factory();
    const entry = { expiresAt: this.now() + this.ttlMs, value };
    this.entries.set(key, entry);
    value.catch(() => {
      if (this.entries.get(key) === entry) this.entries.delete(key);
    });
    return value;
  }

  get size(): number {
    return this.entries.size;
  }

  clear(): void {
    this.entries.clear();
  }
}
