/** Classes compartilhadas (somente tokens do @theme). */

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

const buttonBase = `inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold ${focusRing} disabled:cursor-not-allowed disabled:opacity-60`

export const buttonPrimary = `${buttonBase} bg-primary text-surface hover:bg-primary-dark disabled:hover:bg-primary`

export const buttonSecondary = `${buttonBase} border border-line bg-surface text-ink hover:bg-primary-soft disabled:hover:bg-surface`

export const buttonDanger = `${buttonBase} bg-danger text-surface hover:opacity-90`

export const inputBase = `block min-h-11 w-full rounded-md border bg-surface px-3 text-ink ${focusRing} disabled:opacity-60`

export const inputClass = `${inputBase} border-line aria-[invalid=true]:border-danger`

export const labelClass = 'block text-sm font-medium text-ink'

export const cardClass = 'rounded-lg border border-line bg-surface p-4'

export const linkClass = `rounded-sm font-semibold text-primary underline-offset-2 hover:underline ${focusRing}`
