import type { AnuncioDoInicio, NegocioDoInicio, PerguntaDoInicio } from "@/lib/dados/inicio"
import { rotuloDePreco } from "@/lib/formato"
import type { Lente } from "@/lib/lentes"
import { LIMITE_DO_MURAL, type Negocio } from "@/src/ds"
import { iconeDaCategoria, rotuloDaCategoria } from "./categorias"

const DIA_MS = 86_400_000
const DATA_LOCAL = /^(\d{4})-(\d{2})-(\d{2})$/

function diaLocal(data: string): number | null {
  const achado = DATA_LOCAL.exec(data)
  if (achado === null) return null
  const ano = Number(achado[1])
  const mes = Number(achado[2])
  const dia = Number(achado[3])
  const marca = Date.UTC(ano, mes - 1, dia)
  const conferida = new Date(marca)
  if (
    conferida.getUTCFullYear() !== ano ||
    conferida.getUTCMonth() !== mes - 1 ||
    conferida.getUTCDate() !== dia
  )
    return null
  return marca
}

/**
 * Dias inteiros entre hoje (data local) e a data `YYYY-MM-DD`, nunca negativos.
 * As duas datas viram dias de calendário em UTC, então o fuso e o horário de
 * verão do aparelho não mudam a conta.
 */
export function diasAteAData(data: string, hoje = new Date()): number | null {
  const alvo = diaLocal(data)
  if (alvo === null) return null
  const base = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  return Math.max(0, Math.round((alvo - base) / DIA_MS))
}

export function tituloDaChegada(dias: number): string {
  if (dias <= 0) return "Você já chegou"
  return dias === 1 ? "Falta 1 dia" : `Faltam ${dias} dias`
}

/** Até quantas perguntas já respondidas aparecem no Explorar. */
export const LIMITE_DE_PERGUNTAS = 3

/**
 * O destaque passa pelas primeiras que esperam resposta, uma de cada vez (`vez`);
 * sem nenhuma esperando, fica a primeira da lista. As respondidas vêm depois,
 * até três, sem repetir o destaque.
 */
export function separarPerguntas(
  perguntas: readonly PerguntaDoInicio[],
  vez = 0,
): {
  destaque: PerguntaDoInicio | null
  esperando: PerguntaDoInicio[]
  respondidas: PerguntaDoInicio[]
} {
  const esperando = perguntas.filter((p) => p.respostas === 0).slice(0, LIMITE_DO_MURAL)
  const destaque =
    esperando.length > 0 ? (esperando[vez % esperando.length] ?? null) : (perguntas[0] ?? null)
  const respondidas = perguntas
    .filter((p) => p.respostas > 0 && p.id !== destaque?.id)
    .slice(0, LIMITE_DE_PERGUNTAS)
  return { destaque, esperando, respondidas }
}

export function temBairro(bairro: string | null): boolean {
  return bairro !== null && bairro.trim() !== ""
}

export function tituloDosDesapegos(lente: Lente, bairro: string | null): string {
  return lente === "bairro" && temBairro(bairro)
    ? `Desapegos no bairro ${bairro}`
    : "Desapegos da cidade"
}

/** Com bairro no perfil a seção fica sempre: é pelas pílulas que a pessoa volta à cidade. */
export function mostrarDesapegos(bairro: string | null, temAnuncios: boolean): boolean {
  return temAnuncios || temBairro(bairro)
}

/** Na lente Bairro com bairro confirmado, "Ver na cidade" devolve a pessoa à Cidade. */
export function podeVoltarParaCidade(lente: Lente, bairro: string | null): boolean {
  return lente === "bairro" && temBairro(bairro)
}

/** Texto curto do vazio dentro da seção de desapegos. */
export function vazioDosDesapegos(lente: Lente, bairro: string | null): string {
  return lente === "bairro" && temBairro(bairro)
    ? `Nenhum desapego no bairro ${bairro} ainda`
    : "Nenhum desapego na cidade ainda"
}

/** O vazio geral só vale na lente Cidade. */
export function mostrarVazioGeral(lente: Lente, dadosDoInicio: boolean): boolean {
  return lente === "cidade" && dadosDoInicio
}

/**
 * O seletor de lente fica à mão mesmo quando o conteúdo é o vazio geral ou o
 * erro da troca de lente: é por ele que a pessoa volta à Cidade.
 */
export function mostrarSeletorDeLente(
  temOpcoes: boolean,
  vazio: boolean,
  temDados: boolean,
  erroGeral: boolean,
): boolean {
  return temOpcoes && (vazio || !temDados || erroGeral)
}

export function negocioDoInicio(negocio: NegocioDoInicio): Negocio {
  return {
    nome: negocio.nome,
    tipo: rotuloDaCategoria(negocio.categoria),
    icone: iconeDaCategoria(negocio.categoria),
  }
}

export function descricaoDoAnuncio(anuncio: AnuncioDoInicio): string {
  const preco = rotuloDePreco(anuncio.precoCentavos === null ? null : anuncio.precoCentavos / 100)
  return anuncio.bairro === null || anuncio.bairro.trim() === ""
    ? preco
    : `${preco} · ${anuncio.bairro}`
}

/** Data, hora e lugar do encontro, só com o que o servidor mandou. */
export function rotuloDoEvento(comecaEm: string | null, local: string | null): string {
  const partes: string[] = []
  if (comecaEm !== null) {
    const data = new Date(comecaEm)
    if (!Number.isNaN(data.getTime())) {
      partes.push(data.toLocaleDateString("pt-BR", { day: "numeric", month: "long" }))
      partes.push(data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }))
    }
  }
  if (local !== null && local.trim() !== "") partes.push(local)
  return partes.join(" · ")
}
