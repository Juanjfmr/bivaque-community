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
