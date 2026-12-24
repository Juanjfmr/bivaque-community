import type { AssuntoDaConversa } from "@bivaque/contracts/conversas"
import { enviar, FalhaDaApi, ler } from "../api/cliente"

type Corpo = Record<string, unknown>
export type ConversaDaCaixa = Readonly<{
  id: string
  nome: string
  /** O outro participante, para abrir o perfil pelo cabeçalho. */
  outroId: string
  tipo: string
  contextoId: string
  ultima: string
  /** Horário (ISO) da última mensagem; null quando a resposta não o traz (detalhe). */
  ultimaEm: string | null
  porLer: boolean
}>
export type Mensagem = Readonly<{ id: string; conteudo: string; minha: boolean; criadaEm: string }>
export type Caixa = Readonly<{
  conversas: readonly ConversaDaCaixa[]
  proximo: string | null
  porLer: number
}>
export type DetalheDaConversa = Readonly<{
  conversa: ConversaDaCaixa
  mensagens: readonly Mensagem[]
  anterior: string | null
  /** Assunto lido junto da conversa; `null` é item fora do alcance, como antes. */
  assunto: AssuntoDaConversa | null
}>

function invalido(): never {
  throw new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}
function registro(valor: unknown): Corpo {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return invalido()
  return valor as Corpo
}
function texto(valor: unknown): string {
  if (typeof valor !== "string" || valor === "") return invalido()
  return valor
}
function cursor(valor: unknown): string | null {
  if (valor === null) return null
  return texto(valor)
}
function conversaDe(valor: unknown): ConversaDaCaixa {
  const item = registro(valor)
  return {
    id: texto(item["id"]),
    nome: texto(item["nome"]),
    outroId: texto(item["outroId"]),
    tipo: texto(item["tipo"]),
    contextoId: texto(item["contextoId"]),
    ultima: typeof item["ultima"] === "string" ? item["ultima"] : "",
    ultimaEm:
      typeof item["ultimaEm"] === "string" && item["ultimaEm"] !== "" ? item["ultimaEm"] : null,
    porLer: item["porLer"] === true,
  }
}
function mensagemDe(valor: unknown): Mensagem {
  const item = registro(valor)
  if (typeof item["minha"] !== "boolean") return invalido()
  return {
    id: texto(item["id"]),
    conteudo: texto(item["conteudo"]),
    minha: item["minha"],
    criadaEm: texto(item["criadaEm"]),
  }
}
function assuntoDe(valor: unknown): AssuntoDaConversa | null {
  if (valor === null || valor === undefined) return null
  const item = registro(valor)
  const titulo = typeof item["titulo"] === "string" ? item["titulo"].trim() : ""
  const foto = item["foto"]
  const precoCents = item["precoCents"]
  if (titulo === "") return invalido()
  if (foto !== null && (typeof foto !== "string" || foto === "")) return invalido()
  if (
    precoCents !== null &&
    (typeof precoCents !== "number" || !Number.isInteger(precoCents) || precoCents < 0)
  ) {
    return invalido()
  }
  return { titulo, foto, precoCents }
}
export async function lerConversas(
  opcoes: { signal?: AbortSignal; depois?: string } = {},
): Promise<Caixa> {
  const busca = opcoes.depois === undefined ? "" : `?depois=${encodeURIComponent(opcoes.depois)}`
  const corpo = await ler(`/api/app/conversas${busca}`, opcoes)
  if (!Array.isArray(corpo["conversas"])) return invalido()
  if (typeof corpo["porLer"] !== "number") return invalido()
  return {
    conversas: corpo["conversas"].map(conversaDe),
    proximo: cursor(corpo["proximo"]),
    porLer: corpo["porLer"],
  }
}
export async function buscarConversa(
  id: string,
  opcoes: { signal?: AbortSignal; antes?: string } = {},
): Promise<DetalheDaConversa> {
  const busca = opcoes.antes === undefined ? "" : `?antes=${encodeURIComponent(opcoes.antes)}`
  const corpo = await ler(`/api/app/conversas/${encodeURIComponent(id)}${busca}`, opcoes)
  if (!Array.isArray(corpo["mensagens"])) return invalido()
  return {
    conversa: conversaDe(corpo["conversa"]),
    mensagens: corpo["mensagens"].map(mensagemDe),
    anterior: cursor(corpo["anterior"]),
    assunto: assuntoDe(corpo["assunto"]),
  }
}
/**
 * Chave de idempotência de um envio. Quem reenvia o MESMO rascunho depois de
 * uma falha reusa a chave; editar o texto pede uma chave nova.
 */
export function novaChaveDeEnvio(): string {
  return crypto.randomUUID()
}

export async function enviarMensagem(
  id: string,
  conteudo: string,
  opcoes: { signal?: AbortSignal; clientKey?: string } = {},
): Promise<Mensagem> {
  const corpo = await enviar(
    "POST",
    `/api/app/conversas/${encodeURIComponent(id)}/mensagens`,
    {
      texto: conteudo,
      ...(opcoes.clientKey === undefined ? {} : { clientKey: opcoes.clientKey }),
    },
    { ...(opcoes.signal === undefined ? {} : { signal: opcoes.signal }) },
  )
  return mensagemDe(corpo["mensagem"])
}

export async function marcarConversaLida(id: string, signal?: AbortSignal): Promise<void> {
  await enviar(
    "POST",
    `/api/app/conversas/${encodeURIComponent(id)}/lida`,
    undefined,
    signal === undefined ? {} : { signal },
  )
}
