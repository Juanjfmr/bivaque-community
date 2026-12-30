import { FalhaDaApi } from "@/lib/api/cliente"

/** Cada ação dos desapegos tem a própria frase quando o servidor não manda uma. */
export type AcaoQueFalha =
  | "lista"
  | "anuncio"
  | "publicar"
  | "editar"
  | "situacao"
  | "renovar"
  | "excluir"
  | "salvar"
  | "interesse"

const PADRAO: Readonly<Record<AcaoQueFalha, string>> = {
  lista: "Não foi possível carregar os desapegos. Tente de novo.",
  anuncio: "Não foi possível carregar este anúncio. Tente de novo.",
  publicar: "Não foi possível publicar o anúncio. Seu texto continua aqui.",
  editar: "Não foi possível salvar a alteração. Seu texto continua aqui.",
  situacao: "Não foi possível mudar a situação do anúncio. Tente de novo.",
  renovar: "Não foi possível renovar o anúncio. Tente de novo.",
  excluir: "Não foi possível excluir o anúncio. Tente de novo.",
  salvar: "Não foi possível salvar o anúncio. Tente de novo.",
  interesse: "Não foi possível abrir a conversa. Tente de novo.",
}

/**
 * O que a pessoa lê quando a chamada falha. A frase do servidor vem primeiro,
 * depois o motivo curto (inclusive o nível 2, que as outras telas explicam com
 * a verificação de documento) e, no fim, a frase da ação.
 */
export function mensagemDaFalha(falha: unknown, acao: AcaoQueFalha): string {
  if (!(falha instanceof FalhaDaApi)) return PADRAO[acao]
  if (falha.codigo === "sem-sessao") return "Sua sessão expirou. Entre de novo para continuar."
  if (falha.codigo === "limite") return "Muitas tentativas seguidas. Espere um pouco."
  if (falha.codigo === "rede") return "Sem conexão. Confira a internet e tente de novo."
  if (falha.motivoDoServidor === "nivel-dois-necessario") {
    if (acao === "publicar") {
      return "Publicar um anúncio pede a verificação de documento. Confirme seu e-mail funcional ou envie um documento."
    }
    if (acao === "editar") {
      return "Mudar as fotos pede a verificação de documento. Salve sem mudar as fotos ou confirme seu e-mail funcional ou envie um documento."
    }
    return "Esta ação pede a verificação de documento. Confirme seu e-mail funcional ou envie um documento."
  }
  if (falha.mensagem !== null) return falha.mensagem
  if (falha.codigo === "nao-encontrado") {
    if (acao === "anuncio") return "Este anúncio não está mais disponível."
    return "Não encontramos o anúncio."
  }
  if (falha.codigo === "recusado") {
    if (acao === "interesse") return "Não foi possível abrir a conversa com esta conta."
    if (acao === "situacao") return "Só quem anunciou pode mudar a situação deste anúncio."
    if (acao === "excluir") return "Só quem anunciou pode excluir este anúncio."
    return "Sua conta não pode fazer isso agora."
  }
  return PADRAO[acao]
}

/** O estado visual de uma leitura que falhou: 404, 403/401, sem rede ou erro. */
export type EstadoDaFalha = "indisponivel" | "sem-permissao" | "sem-conexao" | "erro"

export function estadoDaFalha(falha: unknown): EstadoDaFalha {
  if (!(falha instanceof FalhaDaApi)) return "erro"
  if (falha.codigo === "nao-encontrado") return "indisponivel"
  if (falha.codigo === "recusado" || falha.codigo === "sem-sessao") return "sem-permissao"
  if (falha.codigo === "rede") return "sem-conexao"
  return "erro"
}

/** O que a tela mostra para uma leitura, na ordem que protege os dados. */
export type TelaDaLeitura =
  | "carregando"
  | "dados"
  | "indisponivel"
  | "sem-permissao"
  | "sem-conexao"
  | "erro"

export function escondeDadosPorPermissao(consulta: { isError: boolean; error: unknown }): boolean {
  return consulta.isError && estadoDaFalha(consulta.error) === "sem-permissao"
}

export function avisaComDados(consulta: {
  isError: boolean
  error: unknown
  data: unknown
}): boolean {
  return consulta.isError && consulta.data !== undefined && !escondeDadosPorPermissao(consulta)
}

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

/** A saída de quem levou 401/403 na leitura: entra quem não tem sessão; o resto vai aos negócios. */
export function acaoDePermissao(erro: unknown): "entrar" | "negocios" {
  return erro instanceof FalhaDaApi && erro.codigo === "sem-sessao" ? "entrar" : "negocios"
}
