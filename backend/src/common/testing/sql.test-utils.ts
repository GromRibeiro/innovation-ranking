/**
 * SQL de uma chamada `$queryRaw` mockada, em uma linha, com fragmentos
 * Prisma.sql/Prisma.raw aninhados expandidos e os parâmetros como `?`.
 */
export function sqlOf(mock: jest.Mock, call = 0): string {
  const [strings, ...values] = mock.mock.calls[call] as [
    TemplateStringsArray,
    ...unknown[],
  ];
  const parts = strings.map(
    (s, i) => s + (i < values.length ? render(values[i]) : ''),
  );
  return parts.join('').replace(/\s+/g, ' ');
}

/** Parâmetros (valores não-SQL) de uma chamada `$queryRaw`, incluindo os aninhados. */
export function sqlParams(mock: jest.Mock, call = 0): unknown[] {
  const [, ...values] = mock.mock.calls[call] as [unknown, ...unknown[]];
  return values.flatMap(paramsOf);
}

function isSql(value: unknown): value is { sql: string; values: unknown[] } {
  return typeof value === 'object' && value !== null && 'sql' in value;
}

function render(value: unknown): string {
  return isSql(value) ? value.sql : '?';
}

function paramsOf(value: unknown): unknown[] {
  return isSql(value) ? value.values : [value];
}
