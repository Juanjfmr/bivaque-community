import type { ConsultaDeCidade } from "@/lib/dados/cidade"
import {
  type DadosDaSugestao,
  type ReciboDaSugestao,
  type SituacaoDaSugestao,
  sugerirNegocio,
} from "@/lib/dados/sugestoes-negocio"
import { rotuloDaCategoria } from "@/src/inicio/categorias"
import type { GuardaDeEnvio } from "@/src/perguntas/envio"
import { mensagemDaFalha } from "./falha"

/** As categorias que o servidor aceita (`provider_category`), na ordem do catálogo. */
export const CATEGORIAS_DA_SUGESTAO = [
  "alimentacao",
  "casa_e_reformas",
  "assistencia_tecnica",
  "mudanca_e_transporte",
  "imoveis",
  "documentacao_e_financas",
  "saude_e_bem_estar",
  "beleza",
  "educacao_e_aulas",
  "automotivo",
  "eventos_e_festas",
  "pets",
] as const

export type CategoriaDaSugestao = (typeof CATEGORIAS_DA_SUGESTAO)[number]

export function categoriaDaSugestaoConhecida(valor: string): valor is CategoriaDaSugestao {
  return (CATEGORIAS_DA_SUGESTAO as readonly string[]).includes(valor)
}

export function rotuloDaCategoriaDaSugestao(valor: string): string {
  return rotuloDaCategoria(valor)
}

export type CamposDaSugestao = Readonly<{
  nome: string
  categoria: string
  bairro: string
  telefone: string
}>

export type ErrosDaSugestao = Partial<Record<keyof CamposDaSugestao, string>>

export const CAMPOS_DA_SUGESTAO_VAZIOS: CamposDaSugestao = {
  nome: "",
  categoria: "",
  bairro: "",
  telefone: "",
}

export const AVISO_ANTES_DO_ENVIO =
  "A equipe revisa antes de publicar. Informe o telefone de contato do negócio, não o pessoal de alguém sem autorização."
export const TITULO_DA_SUGESTAO_RECEBIDA = "Recebemos sua sugestão"
export const DETALHE_DA_SUGESTAO_RECEBIDA = "Ela entrou na análise da equipe."

/** Mesma régua de `private.phone_e164`: celular, fixo ou 0800 brasileiro. */
export function telefoneDaSugestaoValido(texto: string): boolean {
  if (texto.length > 40) return false
  let digitos = texto.replace(/\D/g, "")
  if (digitos === "") return false
  if (digitos.startsWith("55") && (digitos.length === 12 || digitos.length === 13)) {
    digitos = digitos.slice(2)
  }
  const semZero = /^0(\d{10,11})$/.exec(digitos)
  if (semZero !== null) digitos = semZero[1] ?? digitos
  return (
    /^[1-9]{2}9\d{8}$/.test(digitos) ||
    /^[1-9]{2}[2-5]\d{7}$/.test(digitos) ||
    /^800\d{7}$/.test(digitos)
  )
}

export function errosDaSugestao(campos: CamposDaSugestao): ErrosDaSugestao {
  const erros: ErrosDaSugestao = {}
  const nome = campos.nome.trim()
  const tamanhoDoNome = [...nome].length
  if (campos.nome.includes("\0") || tamanhoDoNome < 2 || tamanhoDoNome > 80) {
    erros.nome = "Informe o nome do negócio, com 2 a 80 caracteres."
  }
  if (!categoriaDaSugestaoConhecida(campos.categoria)) {
    erros.categoria = "Escolha uma categoria."
  }
  const bairro = campos.bairro.trim()
  const tamanhoDoBairro = [...bairro].length
  if (campos.bairro.includes("\0") || tamanhoDoBairro < 2 || tamanhoDoBairro > 60) {
    erros.bairro = "Informe o bairro, com 2 a 60 caracteres."
  }
  if (!telefoneDaSugestaoValido(campos.telefone)) {
    erros.telefone = "Informe um telefone válido."
  }
  return erros
}

export function dadosDaSugestao(opcoes: {
  cidadeId: string
  campos: CamposDaSugestao
  foto: File | undefined
}): DadosDaSugestao {
  return {
    cidadeId: opcoes.cidadeId,
    nome: opcoes.campos.nome.trim(),
    categoria: opcoes.campos.categoria,
    bairro: opcoes.campos.bairro.trim(),
    telefone: opcoes.campos.telefone.trim(),
    ...(opcoes.foto === undefined ? {} : { foto: opcoes.foto }),
  }
}

/** A prévia do campo de foto em arquivo para envio. Prévia torta não vira foto. */
export function arquivoDaFotoDaSugestao(previa: string): File | undefined {
  const partes = /^data:([^;,]+);base64,([\s\S]*)$/.exec(previa)
  if (partes === null) return undefined
  const tipo = partes[1] ?? "image/webp"
  try {
    const binario = atob(partes[2] ?? "")
    const bytes = new Uint8Array(binario.length)
    for (let indice = 0; indice < binario.length; indice += 1) {
      bytes[indice] = binario.charCodeAt(indice)
    }
    const extensao = tipo === "image/png" ? "png" : tipo === "image/jpeg" ? "jpg" : "webp"
    return new File([bytes], `sugestao.${extensao}`, { type: tipo })
  } catch {
    return undefined
  }
}

export type RascunhoDaSugestao = Readonly<{
  nome: string
  categoria: string
  bairro: string
  foto: string | null
}>

export const RASCUNHO_DA_SUGESTAO_VAZIO: RascunhoDaSugestao = {
  nome: "",
  categoria: "",
  bairro: "",
  foto: null,
}

// Só em memória, por conta: o telefone fica de fora do rascunho e nada vai para
// o localStorage.
const rascunhos = new Map<string, RascunhoDaSugestao>()

function rascunhoVazio(rascunho: RascunhoDaSugestao): boolean {
  return (
    rascunho.nome === "" &&
    rascunho.categoria === "" &&
    rascunho.bairro === "" &&
    rascunho.foto === null
  )
}

export function lerRascunhoDaSugestao(escopo: string): RascunhoDaSugestao {
  return rascunhos.get(escopo) ?? RASCUNHO_DA_SUGESTAO_VAZIO
}

function rascunhosIguais(a: RascunhoDaSugestao, b: RascunhoDaSugestao): boolean {
  return (
    a.nome === b.nome && a.categoria === b.categoria && a.bairro === b.bairro && a.foto === b.foto
  )
}

export function guardarRascunhoDaSugestao(escopo: string, rascunho: RascunhoDaSugestao): void {
  if (rascunhoVazio(rascunho)) {
    rascunhos.delete(escopo)
    return
  }
  rascunhos.set(escopo, {
    nome: rascunho.nome,
    categoria: rascunho.categoria,
    bairro: rascunho.bairro,
    foto: rascunho.foto,
  })
}

type OuvinteDoRascunho = () => void
const ouvintesPorEscopo = new Map<string, Set<OuvinteDoRascunho>>()

function avisarLimpeza(escopo: string): void {
  for (const ouvinte of ouvintesPorEscopo.get(escopo) ?? []) ouvinte()
}

/** A instância montada é avisada quando a confirmação do envio limpa o rascunho. */
export function acompanharLimpezaDoRascunhoDaSugestao(
  escopo: string,
  aoLimpar: OuvinteDoRascunho,
): () => void {
  const ouvintes = ouvintesPorEscopo.get(escopo) ?? new Set<OuvinteDoRascunho>()
  ouvintes.add(aoLimpar)
  ouvintesPorEscopo.set(escopo, ouvintes)
  return () => {
    ouvintes.delete(aoLimpar)
    if (ouvintes.size === 0) ouvintesPorEscopo.delete(escopo)
  }
}

/**
 * Apaga o rascunho depois da confirmação só quando ele ainda é o enviado:
 * texto novo digitado durante o envio fica. Quem escuta é avisado para limpar
 * os campos que ainda batem com o envio.
 */
export function apagarRascunhoDaSugestao(escopo: string, enviado?: RascunhoDaSugestao): void {
  if (enviado !== undefined && !rascunhosIguais(lerRascunhoDaSugestao(escopo), enviado)) {
    return
  }
  rascunhos.delete(escopo)
  avisarLimpeza(escopo)
}

export function limparRascunhoDaSugestao(escopo: string): void {
  rascunhos.delete(escopo)
}

export function limparRascunhosDaSugestao(): void {
  rascunhos.clear()
}

export function rotuloDaSituacaoDaSugestao(situacao: SituacaoDaSugestao): string {
  return situacao === "analisada" ? "Analisada" : "Recebida"
}

export type TentativaDeSugestao =
  | Readonly<{ tipo: "recebida"; recibo: ReciboDaSugestao }>
  | Readonly<{ tipo: "ignorada" }>
  | Readonly<{ tipo: "falha"; mensagem: string }>

/**
 * Um envio por vez: o toque repetido é ignorado, e a falha nunca apaga o que a
 * pessoa digitou (quem chama só limpa o formulário quando `recebida`).
 */
export async function tentarSugerir(opcoes: {
  guarda: GuardaDeEnvio
  dados: DadosDaSugestao
  enviar?: (dados: DadosDaSugestao) => Promise<ReciboDaSugestao>
}): Promise<TentativaDeSugestao> {
  const resultado = await opcoes.guarda.executar(() =>
    (opcoes.enviar ?? sugerirNegocio)(opcoes.dados),
  )
  if (resultado.tipo === "enviado") return { tipo: "recebida", recibo: resultado.valor }
  if (resultado.tipo === "ignorado") return { tipo: "ignorada" }
  return { tipo: "falha", mensagem: mensagemDaFalha(resultado.falha, "sugestao") }
}

type LeituraDaCidade = { data?: ConsultaDeCidade | undefined }

/**
 * A cidade do envio. Tocar em enviar antes de a leitura terminar espera a que já está em curso,
 * em vez de acusar falha; sem conexão ou com a leitura recusada, devolve null.
 */
export async function cidadeParaSugerir(
  consulta: LeituraDaCidade & {
    fetchStatus: "fetching" | "paused" | "idle"
    refetch: (opcoes: { cancelRefetch: boolean }) => Promise<LeituraDaCidade>
  },
): Promise<string | null> {
  if (consulta.data !== undefined) return consulta.data.cidade.id
  if (consulta.fetchStatus === "paused") return null
  return (await consulta.refetch({ cancelRefetch: false })).data?.cidade.id ?? null
}
