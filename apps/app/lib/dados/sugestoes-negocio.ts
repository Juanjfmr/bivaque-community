import { enviarFormulario, FalhaDaApi, ler } from "../api/cliente"

const CAMINHO = "/api/app/negocios/sugestoes"

type Opcoes = { signal?: AbortSignal }
export type SituacaoDaSugestao = "recebida" | "analisada"
export type DadosDaSugestao = Readonly<{
  cidadeId: string
  nome: string
  categoria: string
  bairro: string
  telefone: string
  foto?: File
}>
export type ReciboDaSugestao = Readonly<{ id: string; situacao: "recebida" }>
export type SugestaoDeNegocio = Readonly<{
  id: string
  nome: string
  categoria: string
  bairro: string
  criadaEm: string
  situacao: SituacaoDaSugestao
}>
export type PaginaDeSugestoes = Readonly<{
  sugestoes: readonly SugestaoDeNegocio[]
  proximo: string | null
}>

function foraDoContrato(): never {
  throw new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}

function sugestaoDe(valor: unknown): SugestaoDeNegocio {
  if (valor === null || typeof valor !== "object" || Array.isArray(valor)) return foraDoContrato()
  const { id, nome, categoria, bairro, criadaEm, situacao } = valor as Record<string, unknown>
  if (
    typeof id !== "string" ||
    !id ||
    typeof nome !== "string" ||
    typeof categoria !== "string" ||
    typeof bairro !== "string" ||
    typeof criadaEm !== "string" ||
    !Number.isFinite(Date.parse(criadaEm)) ||
    (situacao !== "recebida" && situacao !== "analisada")
  ) {
    return foraDoContrato()
  }
  return { id, nome, categoria, bairro, criadaEm, situacao }
}

export async function listarMinhasSugestoes(
  opcoes: Opcoes & { depois?: string } = {},
): Promise<PaginaDeSugestoes> {
  const busca = opcoes.depois === undefined ? "" : "?depois=" + encodeURIComponent(opcoes.depois)
  const { sugestoes, proximo } = await ler(CAMINHO + busca, opcoes)
  if (!Array.isArray(sugestoes) || (proximo !== null && typeof proximo !== "string")) {
    return foraDoContrato()
  }
  return { sugestoes: sugestoes.map(sugestaoDe), proximo }
}

export async function sugerirNegocio(
  dados: DadosDaSugestao,
  opcoes: Opcoes = {},
): Promise<ReciboDaSugestao> {
  const form = new FormData()
  form.set("cidadeId", dados.cidadeId)
  form.set("nome", dados.nome)
  form.set("categoria", dados.categoria)
  form.set("bairro", dados.bairro)
  form.set("telefone", dados.telefone)
  if (dados.foto) form.set("foto", dados.foto)

  const { id, situacao } = await enviarFormulario(CAMINHO, form, opcoes)
  if (typeof id !== "string" || !id || situacao !== "recebida") return foraDoContrato()
  return { id, situacao }
}
