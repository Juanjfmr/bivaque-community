// Prazo do desapego: quando o último dia passa, o anúncio sai da lista e o dono responde "Já
// vendeu?". A situação no banco não muda (ADR-20260909, D2: nenhuma situação é inferida); o que
// existe aqui é o filtro de leitura e a conta de renovar. Lógica pura, sem I/O.

/** O dia do Bivaque vira à meia-noite de Manaus (UTC-4, sem horário de verão). */
const FUSO = "America/Manaus"
const MEIA_NOITE_EM_UTC = "T04:00:00.000Z"

/** Anúncio sem data vale 30 dias a partir do dia em que foi criado. */
export const DIAS_SEM_DATA = 30
export const DIAS_DA_RENOVACAO = 15
/** Faltando menos que isto, "ainda tenho" já renova. */
const DIAS_PERTO_DO_FIM = 3

export type LinhaComPrazo = Readonly<{
  kind: string
  created_at: string
  available_until: string | null
  moving_month: string | null
}>

function diaDe(instante: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instante)
}

export function hojeDoPrazo(agora: Date = new Date()): string {
  return diaDe(agora)
}

export function somarDias(dia: string, dias: number): string {
  const data = new Date(`${dia}T00:00:00.000Z`)
  data.setUTCDate(data.getUTCDate() + dias)
  return data.toISOString().slice(0, 10)
}

/**
 * O último dia do anúncio na lista. Imóvel não tem prazo; o desapego de Mudança sem data segue o
 * mês previsto, que já tem a própria janela.
 */
export function naListaAte(linha: LinhaComPrazo): string | null {
  if (linha.kind !== "item") return null
  if (linha.available_until !== null) return linha.available_until
  if (linha.moving_month !== null) return null
  return somarDias(diaDe(new Date(linha.created_at)), DIAS_SEM_DATA)
}

export function prazoTerminou(linha: LinhaComPrazo, agora: Date = new Date()): boolean {
  const ate = naListaAte(linha)
  return ate !== null && ate < hojeDoPrazo(agora)
}

/** O último dia depois de o dono dizer que ainda tem o item; `null` quando a data não muda. */
export function prazoRenovado(linha: LinhaComPrazo, agora: Date = new Date()): string | null {
  const ate = naListaAte(linha)
  const hoje = hojeDoPrazo(agora)
  if (ate === null || ate >= somarDias(hoje, DIAS_PERTO_DO_FIM)) return null
  return somarDias(hoje, DIAS_DA_RENOVACAO)
}

/** Início do primeiro dia de criação que ainda vale para quem não tem data. */
function corteSemData(hoje: string): string {
  return `${somarDias(hoje, -DIAS_SEM_DATA)}${MEIA_NOITE_EM_UTC}`
}

/** Critério `or` do PostgREST: o que ainda está na lista. Espelha `naListaAte`. */
export function filtroNaLista(agora: Date = new Date()): string {
  const hoje = hojeDoPrazo(agora)
  return (
    `kind.eq.property,available_until.gte.${hoje},` +
    `and(available_until.is.null,moving_month.not.is.null),` +
    `and(available_until.is.null,created_at.gte."${corteSemData(hoje)}")`
  )
}

/** Critério `or` do PostgREST: o desapego cujo prazo já terminou. */
export function filtroPrazoTerminou(agora: Date = new Date()): string {
  const hoje = hojeDoPrazo(agora)
  return (
    `available_until.lt.${hoje},` +
    `and(available_until.is.null,moving_month.is.null,created_at.lt."${corteSemData(hoje)}")`
  )
}
