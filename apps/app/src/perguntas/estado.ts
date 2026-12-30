import { FalhaDaApi } from "@/lib/api/cliente"

/** Cada ação desta jornada tem a sua frase quando o servidor não manda uma. */
export type AcaoQueFalha =
  | "lista"
  | "pergunta"
  | "resposta"
  | "publicar"
  | "salvar"
  | "editar"
  | "excluir"
  | "denunciar"
  | "resolver"
  | "util"
  | "negocios"

const PADRAO: Readonly<Record<AcaoQueFalha, string>> = {
  lista: "Não foi possível carregar as perguntas da cidade. Tente de novo.",
  pergunta: "Não foi possível carregar esta pergunta. Tente de novo.",
  resposta: "Não foi possível enviar sua resposta. Seu texto foi mantido.",
  publicar: "Não foi possível publicar sua pergunta. Seu texto foi mantido.",
  salvar: "Não foi possível salvar. Tente de novo.",
  editar: "Não foi possível salvar a alteração. Tente de novo.",
  excluir: "Não foi possível excluir. Tente de novo.",
  denunciar: "Não foi possível enviar o aviso. Tente de novo.",
  resolver: "Não foi possível mudar a resolução. Tente de novo.",
  util: "Não foi possível marcar a resposta. Tente de novo.",
  negocios: "Não foi possível buscar os negócios. Tente de novo.",
}

/**
 * O que a pessoa lê quando a chamada falha.
 *
 * A frase do SERVIDOR vem primeiro — é a única que sabe o motivo exato —, depois
 * o motivo curto e, no fim, a frase da ação. Repetir "tente de novo" para uma
 * sessão vencida manda a pessoa repetir o que não vai funcionar.
 */
export function mensagemDaFalha(falha: unknown, acao: AcaoQueFalha): string {
  if (!(falha instanceof FalhaDaApi)) return PADRAO[acao]
  if (falha.codigo === "sem-sessao") return "Sua sessão expirou. Entre de novo para continuar."
  if (falha.codigo === "limite") return "Muitas tentativas seguidas. Espere um pouco."
  if (falha.codigo === "rede") return "Sem conexão. Confira a internet e tente de novo."
  if (falha.mensagem !== null) return falha.mensagem
  if (falha.codigo === "nao-encontrado") return "Esta pergunta não está mais disponível."
  return PADRAO[acao]
}

/** O estado visual de uma leitura que falhou: 404, 403, sem rede ou erro comum. */
export type EstadoDaFalha = "indisponivel" | "sem-permissao" | "sem-conexao" | "erro"

export function estadoDaFalha(falha: unknown): EstadoDaFalha {
  if (!(falha instanceof FalhaDaApi)) return "erro"
  if (falha.codigo === "nao-encontrado") return "indisponivel"
  if (falha.codigo === "recusado" || falha.codigo === "sem-sessao") return "sem-permissao"
  if (falha.codigo === "rede") return "sem-conexao"
  return "erro"
}

/** O que a tela mostra para uma leitura, na ordem que protege os dados e a permissão. */
export type TelaDaLeitura =
  | "carregando"
  | "dados"
  | "indisponivel"
  | "sem-permissao"
  | "sem-conexao"
  | "erro"

/** Falha que tira os dados da tela: sem sessão/permissão não se mostra o que já veio. */
export function escondeDadosPorPermissao(consulta: { isError: boolean; error: unknown }): boolean {
  return consulta.isError && estadoDaFalha(consulta.error) === "sem-permissao"
}

/** Falha comum numa releitura com dados: mantém o que está na tela e só avisa. */
export function avisaComDados(consulta: {
  isError: boolean
  error: unknown
  data: unknown
}): boolean {
  return consulta.isError && consulta.data !== undefined && !escondeDadosPorPermissao(consulta)
}

/** Consulta pausada sem cache: a rede está fora e a tela mostra sem conexão. */
export function pausadaSemDado(consulta: { fetchStatus: string; data: unknown }): boolean {
  return consulta.fetchStatus === "paused" && consulta.data === undefined
}

export function telaDaLeitura(consulta: {
  isError: boolean
  error: unknown
  data: unknown
  fetchStatus: string
}): TelaDaLeitura {
  if (consulta.isError) {
    const estado = estadoDaFalha(consulta.error)
    if (estado === "indisponivel" || estado === "sem-permissao") return estado
    if (consulta.data !== undefined) return "dados"
    return estado === "sem-conexao" ? "sem-conexao" : "erro"
  }
  if (consulta.data !== undefined) return "dados"
  if (consulta.fetchStatus === "paused") return "sem-conexao"
  return "carregando"
}
