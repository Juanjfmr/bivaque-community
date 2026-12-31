import { FalhaDaApi, ler } from "../api/cliente"
import { type Lente, lerLente } from "../lentes"
import { type LugarDaLista, lugarDaLista } from "./lugares"
import { type VinculoComAVila, vilaDe } from "./vila"

/**
 * A porta do Início e da Busca (ADR-20261105 §2): fala só com `/api/app/inicio`
 * e `/api/app/busca`. Campo obrigatório torto é falha de serviço, nunca lista
 * vazia; campo que o banco não tem (imagem, autor) fica de fora, não inventado.
 *
 * Os campos de lente (V1-002) são aditivos: ausentes valem o padrão (cidade,
 * sem bairro, sem chegada); presentes fora do contrato são falha de serviço.
 */

export type PerguntaDoInicio = Readonly<{
  id: string
  title: string
  respostas: number
  resolvida: boolean
  /** `null` em servidor antigo e na busca, que não a manda. */
  criadaEm: string | null
  grupo: string | null
}>
export type EventoDoInicio = Readonly<{
  id: string
  title: string
  local: string | null
  comecaEm: string | null
}>
export type AnuncioDoInicio = Readonly<{
  id: string
  title: string
  tipo: string
  precoCentavos: number | null
  bairro: string | null
  /** URL assinada da capa; `null` sem foto ou para servidor antigo. */
  foto: string | null
}>
export type NegocioDoInicio = Readonly<{
  id: string
  nome: string
  categoria: string
  vila?: VinculoComAVila
}>
export type NegocioAberto = NegocioDoInicio & Readonly<{ tom: "ok" | "fim"; detalhe: string }>
export type NegocioDaBusca = NegocioDoInicio &
  Readonly<{ bairro: string | null; indicacoes: number }>
export type GrupoDoInicio = Readonly<{ id: string; nome: string; membros: number }>
export type ItemDoInicio = Readonly<{ id: string; title: string; detalhe: string | null }>

/** Chegada declarada recente (a data de chegada, `YYYY-MM-DD`). Ausente é `null`. */
export type ChegadaDoInicio = Readonly<{ data: string }>

export type InicioDaCidade = Readonly<{
  cidade: string
  perguntas: PerguntaDoInicio[]
  eventos: EventoDoInicio[]
  anuncios: AnuncioDoInicio[]
  negocios: NegocioDoInicio[]
  /** Quantos a cidade tem; `null` quando o servidor não contou. */
  totalDeNegocios: number | null
  /** Os que atendem o bairro do membro; `null` sem bairro ou sem a leitura. */
  negociosDoBairro: Readonly<{
    total: number
    itens: NegocioDoInicio[]
    /** Só no recorte da vila: quantos são de quem mora nela. */
    moradores?: number
  }> | null
  /** Abertos neste momento, os do bairro primeiro; servidor antigo não manda. */
  abertos?: NegocioAberto[]
  grupos: GrupoDoInicio[]
  proximo: number | null
  /** A lente que o servidor aplicou: Bairro só com bairro no perfil. */
  lente: Lente
  /** O bairro do próprio membro; `null` quando o perfil não tem bairro. */
  bairro: string | null
  chegada: ChegadaDoInicio | null
}>
export type BuscaDaCidade = Readonly<{
  cidade: string
  perguntas: PerguntaDoInicio[]
  grupos: GrupoDoInicio[]
  anuncios: AnuncioDoInicio[]
  negocios: NegocioDaBusca[]
  guia: ItemDoInicio[]
  locais: LugarDaLista[]
  /** quantos lugares combinam ao todo; a busca traz só os primeiros */
  totalDeLocais: number
  /** algum lugar faz o que foi pedido, e não só tem a palavra no nome */
  locaisPorTipo: boolean
}>

type Linha = Record<string, unknown>

function invalido(): never {
  throw new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}

function exigirTexto(linha: Linha, chave: string): string {
  const valor = linha[chave]
  return typeof valor === "string" ? valor : invalido()
}

function textoOuNulo(linha: Linha, chave: string): string | null {
  const valor = linha[chave]
  return typeof valor === "string" && valor !== "" ? valor : null
}

function numeroOuNulo(linha: Linha, chave: string): number | null {
  const valor = linha[chave]
  return typeof valor === "number" && Number.isFinite(valor) ? valor : null
}

function lista<T>(corpo: Linha, chave: string, mapear: (linha: Linha) => T): T[] {
  const valor = corpo[chave]
  if (!Array.isArray(valor)) return invalido()
  return valor.map((item: unknown) => {
    if (item === null || typeof item !== "object" || Array.isArray(item)) return invalido()
    return mapear(item as Linha)
  })
}

const pergunta = (l: Linha): PerguntaDoInicio => ({
  id: exigirTexto(l, "id"),
  title: exigirTexto(l, "title"),
  respostas: numeroOuNulo(l, "reply_count") ?? 0,
  resolvida: l["is_resolved"] === true,
  criadaEm: textoOuNulo(l, "created_at"),
  grupo: textoOuNulo(l, "group_name"),
})
const evento = (l: Linha): EventoDoInicio => ({
  id: exigirTexto(l, "id"),
  title: exigirTexto(l, "title"),
  local: textoOuNulo(l, "venue"),
  comecaEm: textoOuNulo(l, "starts_at"),
})
const anuncio = (l: Linha): AnuncioDoInicio => ({
  id: exigirTexto(l, "id"),
  title: exigirTexto(l, "title"),
  tipo: textoOuNulo(l, "kind") ?? "",
  precoCentavos: numeroOuNulo(l, "price_cents"),
  bairro: textoOuNulo(l, "neighborhood"),
  foto: textoOuNulo(l, "foto"),
})
const negocio = (l: Linha): NegocioDoInicio => ({
  id: exigirTexto(l, "id"),
  nome: exigirTexto(l, "display_name"),
  categoria: textoOuNulo(l, "category") ?? "",
  ...vilaDe(l["vila"]),
})
const negocioAberto = (l: Linha): NegocioAberto => ({
  ...negocio(l),
  tom: l["tom"] === "fim" ? "fim" : "ok",
  detalhe: exigirTexto(l, "detalhe"),
})
// Servidor antigo não manda bairro nem indicações: a linha segue sem eles.
const negocioDaBusca = (l: Linha): NegocioDaBusca => ({
  ...negocio(l),
  bairro: textoOuNulo(l, "neighborhood"),
  indicacoes: numeroOuNulo(l, "referrals") ?? 0,
})
const grupo = (l: Linha): GrupoDoInicio => ({
  id: exigirTexto(l, "id"),
  nome: exigirTexto(l, "name"),
  membros: numeroOuNulo(l, "members") ?? 0,
})
const guia = (l: Linha): ItemDoInicio => ({
  id: exigirTexto(l, "id"),
  title: exigirTexto(l, "name"),
  detalhe: textoOuNulo(l, "description"),
})

function cidade(corpo: Linha): string {
  const nome = corpo["cidade"]
  return typeof nome === "string" && nome !== "" ? nome : invalido()
}

/** Ausente é `null`; presente tem de ser texto (ou nulo), senão a resposta não é do contrato. */
function bairroDoPerfil(corpo: Linha): string | null {
  const valor = corpo["bairro"]
  if (valor === undefined || valor === null) return null
  if (typeof valor !== "string") return invalido()
  return valor.trim() === "" ? null : valor
}

function chegadaDoMembro(corpo: Linha): ChegadaDoInicio | null {
  const valor = corpo["chegada"]
  if (valor === undefined || valor === null) return null
  if (typeof valor !== "object" || Array.isArray(valor)) return invalido()
  return { data: exigirTexto(valor as Linha, "data") }
}

function negociosDoBairro(corpo: Linha): InicioDaCidade["negociosDoBairro"] {
  const valor = corpo["negocios_bairro"]
  if (valor === undefined || valor === null) return null
  if (typeof valor !== "object" || Array.isArray(valor)) return invalido()
  const itens = lista(valor as Linha, "itens", negocio)
  const moradores = numeroOuNulo(valor as Linha, "moradores")
  return {
    itens,
    total: numeroOuNulo(valor as Linha, "total") ?? itens.length,
    ...(moradores === null ? {} : { moradores }),
  }
}

function lenteDaResposta(corpo: Linha): Lente {
  const valor = corpo["lente"]
  if (valor === undefined || valor === null) return "cidade"
  return lerLente(valor) ?? invalido()
}

/**
 * Lê o Início da cidade do perfil. `lente` é o que a tela pede; a resposta diz
 * qual lente o servidor aplicou em `lente`. Pedir Bairro não garante Bairro: sem
 * bairro no perfil (ou se o servidor não conseguiu lê-lo), a resposta volta como
 * `cidade` e com `bairro: null`. `chegada` vem `null` quando não há chegada
 * recente ou quando a leitura dela falhou no servidor.
 *
 * A lente Cidade é o padrão do servidor e não vai à URL: só `lente=bairro` é enviado.
 * Sem `lente` (ou com `cidade`), a chamada é a de antes da V1-002.
 */
export async function lerInicio(
  opcoes: { signal?: AbortSignal; pagina?: number; lente?: Lente } = {},
): Promise<InicioDaCidade> {
  const parametros = new URLSearchParams()
  if (opcoes.pagina !== undefined) parametros.set("pagina", String(opcoes.pagina))
  // Só a lente Bairro vai à URL: a Cidade é o padrão e a chamada fica como antes.
  if (opcoes.lente === "bairro") parametros.set("lente", "bairro")
  const busca = parametros.toString()
  const corpo = await ler(`/api/app/inicio${busca === "" ? "" : `?${busca}`}`, opcoes)
  const proximo = corpo["proximo"]
  if (proximo !== null && (typeof proximo !== "number" || !Number.isInteger(proximo)))
    return invalido()
  return {
    cidade: cidade(corpo),
    perguntas: lista(corpo, "perguntas", pergunta),
    eventos: lista(corpo, "eventos", evento),
    anuncios: lista(corpo, "anuncios", anuncio),
    negocios: lista(corpo, "negocios", negocio),
    totalDeNegocios: numeroOuNulo(corpo, "negocios_total"),
    negociosDoBairro: negociosDoBairro(corpo),
    abertos:
      corpo["negocios_abertos"] === undefined
        ? []
        : lista(corpo, "negocios_abertos", negocioAberto),
    grupos: lista(corpo, "grupos", grupo),
    proximo,
    lente: lenteDaResposta(corpo),
    bairro: bairroDoPerfil(corpo),
    chegada: chegadaDoMembro(corpo),
  }
}

export async function buscarNaCidade(
  termo: string,
  opcoes: { signal?: AbortSignal; topico?: string | undefined } = {},
): Promise<BuscaDaCidade> {
  const sufixo =
    opcoes.topico === undefined || opcoes.topico === ""
      ? ""
      : `&topico=${encodeURIComponent(opcoes.topico)}`
  const corpo = await ler(`/api/app/busca?q=${encodeURIComponent(termo)}${sufixo}`, opcoes)
  // Servidor antigo não manda o campo, e a busca segue sem ele.
  const locais = corpo["locais"] === undefined ? [] : lista(corpo, "locais", lugarDaLista)
  return {
    cidade: cidade(corpo),
    perguntas: lista(corpo, "perguntas", pergunta),
    grupos: lista(corpo, "grupos", grupo),
    anuncios: lista(corpo, "anuncios", anuncio),
    negocios: lista(corpo, "negocios", negocioDaBusca),
    guia: lista(corpo, "guia", guia),
    locais,
    totalDeLocais: Math.max(numeroOuNulo(corpo, "locais_total") ?? 0, locais.length),
    locaisPorTipo: corpo["locais_por_tipo"] === true,
  }
}
