import type { AssuntoDeAjuda } from "@bivaque/contracts/ajuda"
import { enviar, FalhaDaApi, ler } from "../api/cliente"

const CAMINHO = "/api/app/ajuda"

type Opcoes = { signal?: AbortSignal }

export type PedidoDeAjudaParaEnviar = Readonly<{
  assunto: AssuntoDeAjuda
  texto: string
  contato?: string
  chave: string
}>

export type ResultadoDoPedidoDeAjuda =
  | Readonly<{ tipo: "conta"; id: string }>
  | Readonly<{ tipo: "visitante" }>

export type ChamadoDeAjuda = Readonly<{
  id: string
  assunto: string
  texto: string
  situacao: "aberto" | "respondido"
  criadoEm: string
  respondidoEm: string | null
  resposta: string | null
}>

export type ListaDeChamados = Readonly<{
  chamados: readonly ChamadoDeAjuda[]
  proximo: string | null
}>

function foraDoContrato(): never {
  throw new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}

function textoOuNulo(corpo: Record<string, unknown>, chave: string): string | null {
  const valor = corpo[chave]
  if (valor === null) return null
  if (typeof valor !== "string") return foraDoContrato()
  return valor
}

function chamadoDe(valor: unknown): ChamadoDeAjuda {
  if (valor === null || typeof valor !== "object" || Array.isArray(valor)) return foraDoContrato()
  const { id, assunto, texto, situacao, criadoEm } = valor as Record<string, unknown>
  if (
    typeof id !== "string" ||
    id === "" ||
    typeof assunto !== "string" ||
    assunto === "" ||
    typeof texto !== "string" ||
    typeof criadoEm !== "string" ||
    criadoEm === "" ||
    (situacao !== "aberto" && situacao !== "respondido")
  ) {
    return foraDoContrato()
  }
  const registro = valor as Record<string, unknown>
  return {
    id,
    assunto,
    texto,
    situacao,
    criadoEm,
    respondidoEm: textoOuNulo(registro, "respondidoEm"),
    resposta: textoOuNulo(registro, "resposta"),
  }
}

/** Envia o pedido; com conta volta o id, sem conta volta só `{ ok: true }`. */
export async function enviarPedidoDeAjuda(
  pedido: PedidoDeAjudaParaEnviar,
  opcoes: Opcoes = {},
): Promise<ResultadoDoPedidoDeAjuda> {
  const corpo = await enviar(
    "POST",
    CAMINHO,
    {
      assunto: pedido.assunto,
      texto: pedido.texto,
      ...(pedido.contato === undefined ? {} : { contato: pedido.contato }),
      chave: pedido.chave,
    },
    opcoes,
  )
  if (typeof corpo["id"] === "string" && corpo["id"] !== "") {
    return { tipo: "conta", id: corpo["id"] }
  }
  if (corpo["ok"] === true) return { tipo: "visitante" }
  return foraDoContrato()
}

/** Os próprios chamados, paginados pelo cursor `criadoEm|id`. */
export async function lerMeusChamados(
  opcoes: Opcoes & { depois?: string } = {},
): Promise<ListaDeChamados> {
  const busca = opcoes.depois === undefined ? "" : `?depois=${encodeURIComponent(opcoes.depois)}`
  const corpo = await ler(CAMINHO + busca, opcoes)
  const lista = corpo["chamados"]
  const proximo = corpo["proximo"]
  if (
    !Array.isArray(lista) ||
    (proximo !== null && (typeof proximo !== "string" || proximo === ""))
  ) {
    return foraDoContrato()
  }
  return { chamados: lista.map(chamadoDe), proximo }
}
