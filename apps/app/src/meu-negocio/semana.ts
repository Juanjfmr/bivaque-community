import type { HorarioSemanal } from "@bivaque/contracts/horario"

/** Os dias como o editor os mostra: horas em "HH:MM", como o campo de hora entrega. */
export type FaixaEmEdicao = Readonly<{ abre: string; fecha: string }>
export type SemanaEmEdicao = Readonly<Record<string, readonly FaixaEmEdicao[]>>

/** Segunda primeiro; o número é o do servidor (0 é domingo). */
export const DIAS_DA_SEMANA = [
  ["1", "Segunda"],
  ["2", "Terça"],
  ["3", "Quarta"],
  ["4", "Quinta"],
  ["5", "Sexta"],
  ["6", "Sábado"],
  ["0", "Domingo"],
] as const

const emTexto = (minutos: number) =>
  `${String(Math.floor(minutos / 60) % 24).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`

export function daSemana(semana: HorarioSemanal | null): SemanaEmEdicao {
  return Object.fromEntries(
    Object.entries(semana ?? {}).map(([dia, faixas]) => [
      dia,
      (faixas ?? []).map(([abre, fecha]) => ({ abre: emTexto(abre), fecha: emTexto(fecha) })),
    ]),
  )
}

function emMinutos(hora: string): number | null {
  const partes = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hora)
  return partes ? Number(partes[1]) * 60 + Number(partes[2]) : null
}

/** "00:00" como hora de fechar é o fim do dia. */
function faixaEmMinutos({ abre, fecha }: FaixaEmEdicao): [number, number] | null {
  const inicio = emMinutos(abre)
  const lido = emMinutos(fecha)
  if (inicio === null || lido === null) return null
  const fim = lido === 0 ? 24 * 60 : lido
  return inicio === fim ? null : [inicio, fim]
}

export function erroDaSemana(semana: SemanaEmEdicao): string | null {
  const dia = DIAS_DA_SEMANA.find(([id]) =>
    (semana[id] ?? []).some((faixa) => faixaEmMinutos(faixa) === null),
  )
  return dia ? `${dia[1]}: informe a hora de abrir e a de fechar, diferentes.` : null
}

/** Só chame depois de `erroDaSemana` devolver `null`. Nenhum dia aberto é `null`. */
export function paraSemana(semana: SemanaEmEdicao): HorarioSemanal | null {
  const dias = Object.entries(semana).flatMap(([dia, faixas]) => {
    const lidas = faixas.flatMap((faixa) => {
      const lida = faixaEmMinutos(faixa)
      return lida ? [lida] : []
    })
    return lidas.length > 0 ? [[Number(dia), lidas] as const] : []
  })
  return dias.length === 0 ? null : Object.fromEntries(dias)
}
