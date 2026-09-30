/**
 * Classes da "tabela responsiva": um único DOM que é tabela a partir de `md`
 * e vira cartões empilhados abaixo disso (cada célula mostra o próprio rótulo).
 * Evita duplicar a marcação e nunca gera overflow horizontal da página.
 */
export const rt = {
  wrapper: 'md:overflow-x-auto md:rounded-lg md:border md:border-line',
  table: 'block w-full text-left text-sm md:table',
  thead: 'hidden bg-surface-muted text-ink-muted md:table-header-group',
  th: 'px-4 py-3 font-semibold',
  tbody: 'block space-y-2 md:table-row-group md:space-y-0',
  tr: 'block rounded-lg border border-line bg-surface p-3 md:table-row md:rounded-none md:border-0 md:border-t md:p-0',
  td: 'block py-0.5 break-words md:table-cell md:px-4 md:py-3 md:align-top',
  cellLabel: 'font-medium text-ink-muted md:hidden',
}
