import { FalhaDaApi, ler } from "../api/cliente"
import { type Lente, lerLente } from "../lentes"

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
export type NegocioDoInicio = Readonly<{ id: string; nome: string; categoria: string }>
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
  grupos: GrupoDoInicio[]
  proximo: number | null
  /** A lente que o servidor aplicou: Bairro só com bairro no perfil. */
  lente: Lente
  /** O bairro do próprio membro; `null` quando o perfil não tem bairro. */
  bairro: string | null
  chegada: ChegadaDoInicio | null
}>
/** Saúde ou escola da lista oficial: o lugar não confirmou nada, nem o telefone. */
export type LugarDaBusca = Readonly<{
  id: string
  area: "health" | "school"
  nome: string
  tipo: string
  faz: readonly string[]
  bairro: string | null
  telefone: string | null
  fonte: string
}>
export type BuscaDaCidade = Readonly<{
  cidade: string
  perguntas: PerguntaDoInicio[]
  grupos: GrupoDoInicio[]
  anuncios: AnuncioDoInicio[]
  negocios: NegocioDaBusca[]
  guia: ItemDoInicio[]
  locais: LugarDaBusca[]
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
    grupos: lista(corpo, "grupos", grupo),
    proximo,
    lente: lenteDaResposta(corpo),
    bairro: bairroDoPerfil(corpo),
    chegada: chegadaDoMembro(corpo),
  }
}

const lugar = (l: Linha): LugarDaBusca => {
  const area = l["kind"]
  if (area !== "health" && area !== "school") return invalido()
  const faz = l["specialties"]
  return {
    id: exigirTexto(l, "id"),
    area,
    nome: exigirTexto(l, "name"),
    tipo: exigirTexto(l, "service_type"),
    faz: Array.isArray(faz) ? faz.filter((item) => typeof item === "string") : [],
    bairro: textoOuNulo(l, "neighborhood"),
    telefone: textoOuNulo(l, "phone"),
    fonte: exigirTexto(l, "source"),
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
  return {
    cidade: cidade(corpo),
    perguntas: lista(corpo, "perguntas", pergunta),
    grupos: lista(corpo, "grupos", grupo),
    anuncios: lista(corpo, "anuncios", anuncio),
    negocios: lista(corpo, "negocios", negocioDaBusca),
    guia: lista(corpo, "guia", guia),
    // Bloco novo: servidor antigo não manda o campo, e a busca segue sem ele.
    locais: corpo["locais"] === undefined ? [] : lista(corpo, "locais", lugar),
  }
}
