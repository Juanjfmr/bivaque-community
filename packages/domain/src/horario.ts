// Horário de funcionamento informado pelo dono. Minutos desde 00:00; o dia 0 é domingo.
// Um dia pode ter mais de uma faixa (intervalo de almoço). Fechar antes de abrir quer dizer
// que a faixa atravessa a meia-noite.
export type Faixa = readonly [abre: number, fecha: number]
export type HorarioSemanal = Readonly<Partial<Record<number, readonly Faixa[]>>>

const DIAS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

function diaEMinuto(agora: Date, fuso: string): readonly [number, number] {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: fuso,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(agora)
  const de = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((parte) => parte.type === tipo)?.value ?? ""
  return [DIAS.indexOf(de("weekday")), Number(de("hour")) * 60 + Number(de("minute"))]
}

const MINUTOS_NO_DIA = 24 * 60
const NOMES_DOS_DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"]

/** "8h", "13h30" e, no fim do dia, "24h". */
export function horaCurta(minutos: number): string {
  const resto = minutos % 60
  return `${Math.floor(minutos / 60)}h${resto === 0 ? "" : String(resto).padStart(2, "0")}`
}

const emOrdem = (faixas: readonly Faixa[] | undefined) =>
  [...(faixas ?? [])].sort((a, b) => a[0] - b[0])

/** "8h às 12h e 13h às 18h", ou "24 horas". */
export function faixasPorExtenso(faixas: readonly Faixa[]): string {
  if (faixas.some(([abre, fecha]) => abre === 0 && fecha === MINUTOS_NO_DIA)) return "24 horas"
  return emOrdem(faixas)
    .map(([abre, fecha]) => `${horaCurta(abre)} às ${horaCurta(fecha)}`)
    .join(" e ")
}

/** Os códigos do filtro Quando, na ordem em que a tela os mostra. */
export const QUANDO_ATENDE = ["aberto", "hoje", "noite", "amanha"] as const
export type QuandoAtende = (typeof QUANDO_ATENDE)[number]

export type SituacaoDoHorario = Readonly<{
  quando: readonly QuandoAtende[]
  /** Aberto, fechando (45 minutos ou menos) ou fechado. */
  tom: "ok" | "fim" | "fe"
  /** O que vem depois de "Aberto", "Fecha" ou "Fechado". */
  detalhe: string
  /** As horas de amanhã, para quem filtrou por amanhã. */
  amanha: string | null
}>

const FALTA_POUCO = 45
const AINDA_DA_TEMPO = 30

/** O fim da faixa contado do início do dia dela: atravessar a meia-noite passa de 24 horas. */
const fimDaFaixa = ([abre, fecha]: Faixa) => (fecha > abre ? fecha : fecha + MINUTOS_NO_DIA)

/** Quantos minutos faltam para fechar, ou `null` se está fechado. */
export function minutosAteFechar(
  horario: HorarioSemanal,
  agora: Date,
  fuso: string,
): number | null {
  const [dia, minuto] = diaEMinuto(agora, fuso)
  const restam = [
    ...(horario[dia] ?? [])
      .filter(([abre]) => minuto >= abre)
      .map((faixa) => fimDaFaixa(faixa) - minuto),
    ...(horario[(dia + 6) % 7] ?? []).map((faixa) => fimDaFaixa(faixa) - MINUTOS_NO_DIA - minuto),
  ].filter((falta) => falta > 0)
  return restam.length === 0 ? null : Math.max(...restam)
}

function quandoAbre(horario: HorarioSemanal, dia: number, minuto: number): string {
  for (let passo = 0; passo <= 7; passo++) {
    const alvo = (dia + passo) % 7
    const proxima = emOrdem(horario[alvo]).find(([abre]) => passo > 0 || abre > minuto)
    if (proxima === undefined) continue
    const nome = passo === 0 ? "hoje" : passo === 1 ? "amanhã" : (NOMES_DOS_DIAS[alvo] ?? "")
    return `abre ${nome} às ${horaCurta(proxima[0])}`
  }
  return ""
}

/**
 * O horário lido neste instante, no fuso da cidade. "Ainda hoje" vale até as 17h e "Hoje à
 * noite", das 12h às 18h: fora disso o código não sai e a opção some. A pausa do dono vale mais.
 */
export function situacaoDoHorario(
  horario: HorarioSemanal,
  agora: Date,
  fuso: string,
  pausa: Readonly<{ hoje: boolean; voltaEm: string | null }> | null = null,
): SituacaoDoHorario {
  const [dia, minuto] = diaEMinuto(agora, fuso)
  const falta = minutosAteFechar(horario, agora, fuso)
  const fimDeHoje = Math.max(-1, ...(horario[dia] ?? []).map(fimDaFaixa))
  const daTempo = fimDeHoje - minuto >= AINDA_DA_TEMPO
  const deAmanha = horario[(dia + 1) % 7] ?? []
  /* AAAA-MM-DD na cidade; o Brasil não tem mais horário de verão */
  const amanha = new Date(agora.getTime() + 24 * 3_600_000).toLocaleDateString("en-CA", {
    timeZone: fuso,
  })
  const voltouAmanha = (pausa?.voltaEm ?? null) === null || (pausa?.voltaEm ?? "") <= amanha
  const vale: Record<QuandoAtende, boolean> = {
    aberto: pausa === null && falta !== null,
    hoje: pausa === null && minuto < 17 * 60 && daTempo,
    noite:
      pausa === null && minuto >= 12 * 60 && minuto < 18 * 60 && daTempo && fimDeHoje >= 20 * 60,
    amanha: deAmanha.length > 0 && voltouAmanha,
  }
  const comum = {
    quando: QUANDO_ATENDE.filter((codigo) => vale[codigo]),
    amanha: deAmanha.length > 0 ? faixasPorExtenso(deAmanha) : null,
  }
  if (falta === null) return { ...comum, tom: "fe", detalhe: quandoAbre(horario, dia, minuto) }
  const dia24 = (horario[dia] ?? []).some(([a, f]) => a === 0 && f === MINUTOS_NO_DIA)
  if (dia24) return { ...comum, tom: "ok", detalhe: "24 horas" }
  if (falta <= FALTA_POUCO) {
    return { ...comum, tom: "fim", detalhe: `em ${Math.max(5, Math.round(falta / 5) * 5)} min` }
  }
  const fim = minuto + falta
  return {
    ...comum,
    tom: "ok",
    detalhe: `até ${horaCurta(fim > MINUTOS_NO_DIA ? fim - MINUTOS_NO_DIA : fim)}`,
  }
}

/**
 * Lê um horário semanal vindo de fora. `null` é "não informado" (ausente, nulo ou sem dia
 * nenhum); `undefined` é inválido. Cada dia aberto tem de uma a três faixas.
 */
export function lerHorarioSemanal(valor: unknown): HorarioSemanal | null | undefined {
  if (valor === null || valor === undefined) return null
  if (typeof valor !== "object" || Array.isArray(valor)) return undefined
  const minuto = (n: unknown): n is number =>
    typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= MINUTOS_NO_DIA
  const semana: Record<number, Faixa[]> = {}
  for (const [dia, faixas] of Object.entries(valor)) {
    if (!/^[0-6]$/.test(dia) || !Array.isArray(faixas)) return undefined
    if (faixas.length < 1 || faixas.length > 3) return undefined
    const lidas: Faixa[] = []
    for (const faixa of faixas) {
      if (!Array.isArray(faixa) || faixa.length !== 2) return undefined
      const [abre, fecha] = faixa
      if (!minuto(abre) || !minuto(fecha) || abre === MINUTOS_NO_DIA || fecha === 0)
        return undefined
      if (abre === fecha) return undefined
      lidas.push([abre, fecha])
    }
    semana[Number(dia)] = lidas
  }
  return Object.keys(semana).length === 0 ? null : semana
}

const FUSOS_POR_UF: Readonly<Record<string, string>> = {
  AC: "America/Rio_Branco",
  AM: "America/Manaus",
  RO: "America/Porto_Velho",
  RR: "America/Boa_Vista",
  MT: "America/Cuiaba",
  MS: "America/Campo_Grande",
}

/** O mesmo recorte de `private.provider_today` no banco: o resto segue Brasília. */
export function fusoDaUf(uf: string | null | undefined): string {
  return FUSOS_POR_UF[uf ?? ""] ?? "America/Sao_Paulo"
}

/**
 * Se já há horários suficientes para filtrar por eles: pelo menos um em cada quatro negócios
 * informou os dias. Abaixo disso, "Aberto agora" mostraria uma lista quase vazia.
 */
export function horarioJaServe(informaram: number, total: number): boolean {
  return informaram > 0 && informaram * 4 >= total
}
