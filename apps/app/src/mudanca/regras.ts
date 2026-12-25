import { MES_DA_MUDANCA, PASSO_DA_MUDANCA } from "@bivaque/contracts/mudanca"
import type { EstadoDaMudanca } from "@/lib/dados/mudanca"
import { contar } from "@/src/ds/textos"
import { FASES, NOMES_MES, PASSOS, type PassoDaMudanca, TEXTOS_DA_MUDANCA } from "./conteudo"

export function tituloDaMudanca(cidade: string): string {
  const nome = cidade.trim()
  return nome === "" ? TEXTOS_DA_MUDANCA.tituloPadrao : `Mudança para ${nome}`
}

export function passoPorId(id: string): PassoDaMudanca | undefined {
  return PASSOS.find((passo) => passo.id === id)
}

/** Os passos que continuam na lista (os dispensados ficam de fora), em ordem de dias. */
export function passosAtivos(dispensados: readonly string[]): readonly PassoDaMudanca[] {
  return PASSOS.filter((passo) => !dispensados.includes(passo.id)).sort((a, b) => a.dias - b.dias)
}

export function passosDaFase(
  passos: readonly PassoDaMudanca[],
  indiceDaFase: number,
): readonly PassoDaMudanca[] {
  const fase = FASES[indiceDaFase]
  return fase === undefined ? [] : passos.filter((passo) => fase.pertence(passo.dias))
}

export type SituacaoDoPasso = "feito" | "dispensado" | "a-fazer"

export function situacaoDoPasso(estado: EstadoDaMudanca, id: string): SituacaoDoPasso {
  if (estado.feitos.includes(id)) return "feito"
  if (estado.dispensados.includes(id)) return "dispensado"
  return "a-fazer"
}

function sem(lista: readonly string[], item: string): string[] {
  return lista.filter((valor) => valor !== item)
}

/** Aplica uma operação de passo ao estado local, com as mesmas regras do banco. */
export function aplicarPasso(
  estado: EstadoDaMudanca,
  passo: string,
  novo: "feito" | "a-fazer" | "dispensado",
): EstadoDaMudanca {
  if (!PASSO_DA_MUDANCA.test(passo)) return estado
  if (novo === "feito") {
    if (estado.feitos.includes(passo) && !estado.dispensados.includes(passo)) return estado
    return {
      mes: estado.mes,
      feitos: estado.feitos.includes(passo) ? [...estado.feitos] : [...estado.feitos, passo],
      dispensados: sem(estado.dispensados, passo),
    }
  }
  if (novo === "dispensado") {
    if (estado.dispensados.includes(passo) && !estado.feitos.includes(passo)) return estado
    return {
      mes: estado.mes,
      feitos: sem(estado.feitos, passo),
      dispensados: estado.dispensados.includes(passo)
        ? [...estado.dispensados]
        : [...estado.dispensados, passo],
    }
  }
  if (!estado.feitos.includes(passo) && !estado.dispensados.includes(passo)) return estado
  return {
    mes: estado.mes,
    feitos: sem(estado.feitos, passo),
    dispensados: sem(estado.dispensados, passo),
  }
}

/** Volta só o passo que falhou ao que era antes, sem desfazer outras marcas em voo. */
export function restaurarPasso(
  atual: EstadoDaMudanca,
  passo: string,
  antes: Readonly<{ feito: boolean; dispensado: boolean }>,
): EstadoDaMudanca {
  const feitos = sem(atual.feitos, passo)
  const dispensados = sem(atual.dispensados, passo)
  if (antes.feito) feitos.push(passo)
  if (antes.dispensado) dispensados.push(passo)
  return { mes: atual.mes, feitos, dispensados }
}

/**
 * Quantos dias faltam para o mês da chegada; `0` no próprio mês (ainda não
 * chegou), negativo nos meses anteriores; `null` sem mês.
 */
export function diasParaMudanca(mes: string | null, hoje: Date = new Date()): number | null {
  if (mes === null || !MES_DA_MUDANCA.test(mes)) return null
  const [mm, aaaa] = mes.split("/")
  const ano = Number(aaaa)
  const mesIndice = Number(mm) - 1
  if (ano === hoje.getFullYear() && mesIndice === hoje.getMonth()) return 0
  const alvo = new Date(ano, mesIndice, 1)
  const base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  return Math.round((alvo.getTime() - base.getTime()) / 86_400_000)
}

/** O título do tempo que falta: no mês atual a pessoa ainda chega, não chegou. */
export function tituloDosDias(faltam: number | null): string {
  if (faltam === null) return TEXTOS_DA_MUDANCA.tituloMes
  if (faltam > 0) {
    return `${faltam === 1 ? "Falta" : "Faltam"} ${contar(faltam, "dia", "dias")}`
  }
  if (faltam === 0) return TEXTOS_DA_MUDANCA.chegaEsteMes
  return TEXTOS_DA_MUDANCA.jaChegou
}

export function fmtMudanca(mes: string | null): string {
  if (mes === null) return ""
  const achado = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(mes)
  if (achado === null) return ""
  return `${NOMES_MES[Number(achado[1]) - 1]} de ${achado[2]}`
}

/** O que dizer sobre quando o passo deve ser feito. */
export function quandoPasso(passo: PassoDaMudanca, faltam: number | null): string {
  if (faltam === null) {
    return passo.dias < 0
      ? `${contar(-passo.dias, "dia", "dias")} antes de chegar`
      : `${contar(passo.dias, "dia", "dias")} depois de chegar`
  }
  const em = faltam + passo.dias
  if (em < 0) return TEXTOS_DA_MUDANCA.daParaFazerAgora
  if (em === 0) return TEXTOS_DA_MUDANCA.hoje
  if (em <= 7) return `Em ${contar(em, "dia", "dias")}`
  return `Em ${contar(Math.round(em / 7), "semana", "semanas")}`
}

/** A janela aceita pelo servidor: de 1 ano atrás a 2 anos à frente. */
export function mesNaJanela(mes: string, agora: Date = new Date()): boolean {
  if (!MES_DA_MUDANCA.test(mes)) return false
  const [mm, aaaa] = mes.split("/")
  const atual = agora.getFullYear() * 12 + agora.getMonth()
  const alvo = Number(aaaa) * 12 + (Number(mm) - 1)
  return alvo >= atual - 12 && alvo <= atual + 24
}

export function janelaDeMeses(agora: Date = new Date()): Readonly<{
  minAno: number
  maxAno: number
  minIndice: number
  maxIndice: number
}> {
  const atual = agora.getFullYear() * 12 + agora.getMonth()
  const minIndice = atual - 12
  const maxIndice = atual + 24
  return {
    minAno: Math.floor(minIndice / 12),
    maxAno: Math.floor(maxIndice / 12),
    minIndice,
    maxIndice,
  }
}

export function mesPermitido(ano: number, mesIndice: number, agora: Date = new Date()): boolean {
  const janela = janelaDeMeses(agora)
  const indice = ano * 12 + mesIndice
  return indice >= janela.minIndice && indice <= janela.maxIndice
}

/** A escolha da folha de mês só vale dentro da janela aceita, inclusive depois de trocar o ano. */
export function escolhaDeMesValida(
  ano: number,
  mesIndice: number | null,
  agora: Date = new Date(),
): boolean {
  return mesIndice !== null && mesPermitido(ano, mesIndice, agora)
}

/** Ao trocar de ano, a escolha que sai da janela é limpa para não ser salva. */
export function ajustarEscolhaAoAno(
  ano: number,
  mesIndice: number | null,
  agora: Date = new Date(),
): number | null {
  return escolhaDeMesValida(ano, mesIndice, agora) ? mesIndice : null
}

export function formatarMes(ano: number, mesIndice: number): string {
  return `${String(mesIndice + 1).padStart(2, "0")}/${ano}`
}

/** Primeiro dia do mês da chegada; sem mês válido não há data para inventar. */
export function baseDaAgenda(mes: string | null): Date | null {
  if (mes === null || !MES_DA_MUDANCA.test(mes)) return null
  const [mm, aaaa] = mes.split("/")
  return new Date(Number(aaaa), Number(mm) - 1, 1)
}

const formatoDia = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
})

export function dataPorExtenso(data: Date): string {
  const texto = formatoDia.format(data)
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

export type DataDaAgenda = Readonly<{ passo: PassoDaMudanca; data: Date }>

/** Datas futuras (hoje em diante) de cada passo ativo; sem mês, nenhuma data. */
export function datasDaAgenda(
  passos: readonly PassoDaMudanca[],
  mes: string | null,
  agora: Date = new Date(),
): readonly DataDaAgenda[] {
  const base = baseDaAgenda(mes)
  if (base === null) return []
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate())
  return passos
    .map((passo) => {
      const data = new Date(base)
      data.setDate(data.getDate() + passo.dias)
      return { passo, data }
    })
    .filter(({ data }) => data.getTime() >= hoje.getTime())
}

export function textoDaAgenda(
  titulo: string,
  passos: readonly PassoDaMudanca[],
  mes: string | null,
  agora: Date = new Date(),
): string {
  const datas = datasDaAgenda(passos, mes, agora)
  if (datas.length === 0) return ""
  return [
    `Agenda · ${titulo}`,
    ...datas.map(({ passo, data }) => `- ${dataPorExtenso(data)}: ${passo.titulo}`),
  ].join("\n")
}

/** Só o bairro da própria pessoa, ou "casa", entra no lugar de `{lugar}`. */
export function resolverPergunta(template: string, bairro: string | null): string {
  const lugar = bairro !== null && bairro.trim() !== "" ? bairro.trim() : "casa"
  return template.replaceAll("{lugar}", lugar)
}

function escIcs(valor: string): string {
  return valor
    .replaceAll("\\", "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
}

function diaIcs(data: Date): string {
  return `${data.getFullYear()}${String(data.getMonth() + 1).padStart(2, "0")}${String(data.getDate()).padStart(2, "0")}`
}

const octetosIcs = new TextEncoder()

/** RFC 5545: linha de conteúdo com no máximo 75 octetos, continuação com CRLF + espaço. */
function dobrarIcs(linha: string): string {
  if (octetosIcs.encode(linha).length <= 75) return linha
  const partes: string[] = []
  let atual = ""
  let bytes = 0
  for (const caractere of linha) {
    const tamanho = octetosIcs.encode(caractere).length
    if (bytes + tamanho > 75) {
      partes.push(atual)
      atual = ` ${caractere}`
      bytes = 1 + tamanho
    } else {
      atual += caractere
      bytes += tamanho
    }
  }
  if (atual !== "") partes.push(atual)
  return partes.join("\r\n")
}

/**
 * Agenda da mudança em iCalendar (RFC 5545): base no 1º dia do mês da chegada;
 * sem mês não há agenda, e passo com data já passada fica de fora. O UID é
 * estável e não usa `.local` (o repositório não tem domínio próprio fixo; usa
 * o domínio reservado `.invalid` dos testes).
 */
export function gerarIcs({
  titulo,
  passos,
  mes,
  agora = new Date(),
}: {
  titulo: string
  passos: readonly PassoDaMudanca[]
  mes: string | null
  agora?: Date
}): string {
  const datas = datasDaAgenda(passos, mes, agora)
  if (datas.length === 0) return ""
  const selo = agora
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z")
  const linhas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Bivaque//Minha mudanca//PT-BR",
    "CALSCALE:GREGORIAN",
  ]
  for (const { passo, data: inicio } of datas) {
    const fim = new Date(inicio)
    fim.setDate(fim.getDate() + 1)
    linhas.push(
      "BEGIN:VEVENT",
      `UID:bivaque-mudanca-${passo.id}@bivaque.invalid`,
      `DTSTAMP:${selo}`,
      `DTSTART;VALUE=DATE:${diaIcs(inicio)}`,
      `DTEND;VALUE=DATE:${diaIcs(fim)}`,
      `SUMMARY:${escIcs(passo.titulo)}`,
      `DESCRIPTION:${escIcs(`${passo.descricao}\n${titulo}`)}`,
      "END:VEVENT",
    )
  }
  linhas.push("END:VCALENDAR")
  return `${linhas.map(dobrarIcs).join("\r\n")}\r\n`
}
