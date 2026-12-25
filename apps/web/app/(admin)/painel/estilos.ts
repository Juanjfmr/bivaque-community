// Classes repetidas do painel, todas sobre os tokens já usados por ele.
export const PAGINA = "mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10"
export const CARTAO = "rounded-xl border border-border bg-surface p-4"
export const LINK =
  "inline-flex min-h-11 items-center text-sm underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--semantic-focus)]"
export const CAMPO =
  "min-h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--semantic-focus)]"
const BASE =
  "inline-flex min-h-12 w-full items-center justify-center rounded-lg border px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--semantic-focus)] disabled:opacity-60 sm:w-auto"
export const BOTAO = `${BASE} border-border bg-surface text-foreground`
export const BOTAO_PRINCIPAL = `${BASE} border-accent bg-accent text-accent-foreground`
export const BOTAO_PERIGO = `${BASE} border-[var(--danger)] bg-surface text-[var(--danger)]`
