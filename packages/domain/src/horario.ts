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

/** Está aberto neste instante, no fuso da cidade do negócio? */
export function abertoAgora(horario: HorarioSemanal, agora: Date, fuso: string): boolean {
  const [dia, minuto] = diaEMinuto(agora, fuso)
  const deHoje = (horario[dia] ?? []).some(
    ([abre, fecha]) => minuto >= abre && (fecha > abre ? minuto < fecha : true),
  )
  const deOntem = (horario[(dia + 6) % 7] ?? []).some(
    ([abre, fecha]) => fecha < abre && minuto < fecha,
  )
  return deHoje || deOntem
}

const MINUTOS_NO_DIA = 24 * 60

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
