import { faixasPorExtenso, type HorarioSemanal } from "@bivaque/contracts/horario"

/** Minutos desde 00:00; fechar antes de abrir é fechar no dia seguinte. */
export type FaixaEmEdicao = readonly [abre: number, fecha: number]
/** Um grupo de dias com o mesmo horário: é assim que o dono pensa a semana. */
export type Turno = Readonly<{ dias: readonly number[]; faixas: readonly FaixaEmEdicao[] }>

const FIM_DO_DIA = 24 * 60
export const TURNOS_MAX = 4
export const DIA_INTEIRO: FaixaEmEdicao = [0, FIM_DO_DIA]
const PADRAO: FaixaEmEdicao = [8 * 60, 18 * 60]

/** Segunda primeiro; o número é o do servidor (0 é domingo). */
export const DIAS_DA_SEMANA = [
  [1, "Seg", "Segunda"],
  [2, "Ter", "Terça"],
  [3, "Qua", "Quarta"],
  [4, "Qui", "Quinta"],
  [5, "Sex", "Sexta"],
  [6, "Sáb", "Sábado"],
  [0, "Dom", "Domingo"],
] as const

export const ehDiaInteiro = ({ faixas }: Turno) =>
  faixas.length === 1 && faixas[0]?.[0] === 0 && faixas[0][1] === FIM_DO_DIA

/**
 * Os dias com as mesmas horas viram um turno. Página em branco começa de segunda a sexta, das 8h
 * às 18h; quem já escreveu o horário à mão começa sem dia marcado, para não publicar o que não disse.
 */
export function turnosDaSemana(semana: HorarioSemanal | null, temTexto: boolean): readonly Turno[] {
  const turnos: { dias: number[]; faixas: readonly FaixaEmEdicao[] }[] = []
  for (const [dia] of DIAS_DA_SEMANA) {
    const faixas = semana?.[dia]
    if (faixas === undefined) continue
    const igual = turnos.find((turno) => turno.faixas.join(";") === faixas.join(";"))
    if (igual === undefined) turnos.push({ dias: [dia], faixas })
    else igual.dias.push(dia)
  }
  return turnos.length > 0 ? turnos : [{ dias: temTexto ? [] : [1, 2, 3, 4, 5], faixas: [PADRAO] }]
}

/** Um dia só fica em um horário: marcado aqui, sai do outro. */
export function marcarDia(turnos: readonly Turno[], qual: number, dia: number): readonly Turno[] {
  return turnos.map((turno, indice) => ({
    ...turno,
    dias:
      indice === qual && !turno.dias.includes(dia)
        ? [...turno.dias, dia]
        : turno.dias.filter((atual) => atual !== dia),
  }))
}

export function alternarDiaInteiro(turno: Turno): Turno {
  return { ...turno, faixas: [ehDiaInteiro(turno) ? PADRAO : DIA_INTEIRO] }
}

export function alternarPausa(turno: Turno): Turno {
  const [abre, fecha] = turno.faixas[0] ?? PADRAO
  if (turno.faixas.length > 1) {
    return { ...turno, faixas: [[abre, turno.faixas.at(-1)?.[1] ?? fecha]] }
  }
  const cabeOAlmoco = abre < 12 * 60 && (fecha > 13 * 60 || fecha < abre)
  const depois: FaixaEmEdicao = cabeOAlmoco
    ? [13 * 60, fecha]
    : [Math.min(23 * 60, fecha + 60), Math.min(FIM_DO_DIA, fecha + 4 * 60)]
  return { ...turno, faixas: [[abre, cabeOAlmoco ? 12 * 60 : fecha], depois] }
}

export const diasLivres = (turnos: readonly Turno[]) =>
  DIAS_DA_SEMANA.map(([dia]) => dia).filter(
    (dia) => !turnos.some((turno) => turno.dias.includes(dia)),
  )

export function maisUmTurno(turnos: readonly Turno[]): readonly Turno[] {
  const livres = diasLivres(turnos)
  const dia = livres.includes(6) ? 6 : livres[0]
  return dia === undefined ? turnos : [...turnos, { dias: [dia], faixas: [[8 * 60, 12 * 60]] }]
}

/** Só a última faixa pode passar da meia-noite; as outras seguem uma depois da outra. */
export function erroDoTurno({ faixas }: Turno): string | null {
  const certo = faixas.every(([abre, fecha], indice) => {
    const anterior = faixas[indice - 1]
    const ultima = indice === faixas.length - 1
    return (
      abre !== fecha && (fecha > abre || ultima) && (anterior === undefined || abre > anterior[1])
    )
  })
  return certo ? null : "Confira as horas: cada uma precisa ser depois da anterior."
}

export function erroDosTurnos(turnos: readonly Turno[]): string | null {
  if (turnos.length > 1 && turnos.some((turno) => turno.dias.length === 0)) {
    return "Marque pelo menos um dia em cada horário."
  }
  for (const turno of turnos) {
    const erro = turno.dias.length === 0 ? null : erroDoTurno(turno)
    if (erro !== null) return erro
  }
  return null
}

/** Só chame depois de `erroDosTurnos` devolver `null`. Nenhum dia aberto é `null`. */
export function paraSemana(turnos: readonly Turno[]): HorarioSemanal | null {
  const dias = turnos.flatMap(({ dias, faixas }) => dias.map((dia) => [dia, faixas] as const))
  return dias.length === 0 ? null : Object.fromEntries(dias)
}

/** "Seg a sex", "Sáb e dom", "Seg, qua e sex". */
function nomesDosDias(dias: readonly number[]): string {
  const posicoes = DIAS_DA_SEMANA.flatMap(([dia], indice) => (dias.includes(dia) ? [indice] : []))
  if (posicoes.length === 7) return "Todos os dias"
  const nome = (posicao: number | undefined) =>
    (DIAS_DA_SEMANA[posicao ?? 0]?.[1] ?? "").toLowerCase()
  const primeira = posicoes[0] ?? 0
  const seguidos = posicoes.every((posicao, indice) => posicao === primeira + indice)
  const texto =
    posicoes.length > 2 && seguidos
      ? `${nome(primeira)} a ${nome(posicoes.at(-1))}`
      : posicoes.length === 1
        ? nome(primeira)
        : `${posicoes.slice(0, -1).map(nome).join(", ")} e ${nome(posicoes.at(-1))}`
  return texto
}

/** O texto que a página mostra quando o dono não escreve outro. Vazio sem dia marcado. */
export function textoDosTurnos(turnos: readonly Turno[]): string {
  const texto = turnos
    .filter((turno) => turno.dias.length > 0)
    .map(({ dias, faixas }) => `${nomesDosDias(dias)}, ${faixasPorExtenso(faixas)}`)
    .join("; ")
  return (texto.charAt(0).toUpperCase() + texto.slice(1)).slice(0, 240)
}
