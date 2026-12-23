import { FalhaDaApi } from "@/lib/api/cliente"

/** Cada ação das conversas tem a própria frase quando o servidor não manda uma. */
export type AcaoQueFalha =
  | "caixa"
  | "conversa"
  | "enviar"
  | "anteriores"
  | "ler"
  | "bloquear"
  | "desbloquear"
  | "avisos"

const PADRAO: Readonly<Record<AcaoQueFalha, string>> = {
  caixa: "Não foi possível carregar suas conversas. Tente de novo.",
  conversa: "Não foi possível carregar esta conversa. Tente de novo.",
  enviar: "Não foi possível enviar. Seu texto foi mantido.",
  anteriores: "Não foi possível carregar as mensagens anteriores. Tente de novo.",
  ler: "Não foi possível marcar a conversa como lida.",
  bloquear: "Não foi possível bloquear esta pessoa. Tente de novo.",
  desbloquear: "Não foi possível desbloquear esta pessoa. Tente de novo.",
  avisos: "Não foi possível carregar seus avisos. Tente de novo.",
}

/**
 * O que a pessoa lê quando a chamada falha: sessão, limite e rede primeiro; a
 * frase do servidor quando veio; depois a frase da ação.
 */
export function mensagemDaFalha(falha: unknown, acao: AcaoQueFalha): string {
  if (!(falha instanceof FalhaDaApi)) return PADRAO[acao]
  if (falha.codigo === "sem-sessao") return "Sua sessão expirou. Entre de novo para continuar."
  if (falha.codigo === "limite") return "Muitas tentativas seguidas. Espere um pouco."
  if (falha.codigo === "rede") return "Sem conexão. Confira a internet e tente de novo."
  if (falha.motivoDoServidor === "nivel-dois-necessario") {
    if (acao === "enviar") {
      return "Enviar mensagens pede a verificação de documento. Confirme seu e-mail funcional ou envie um documento."
    }
    return "Esta ação pede a verificação de documento. Confirme seu e-mail funcional ou envie um documento."
  }
  if (falha.mensagem !== null) return falha.mensagem
  if (falha.codigo === "recusado") {
    if (acao === "enviar") return "Não é possível enviar a esta pessoa."
    return "Sua conta não pode fazer isso agora."
  }
  if (falha.codigo === "nao-encontrado") {
    if (acao === "conversa") return "Esta conversa não está mais disponível."
    if (acao === "bloquear" || acao === "desbloquear") {
      return "Esta pessoa não está mais disponível."
    }
    return "Não encontramos o que você procurava."
  }
  if (falha.codigo === "indisponivel") {
    if (acao === "enviar") return "Não foi possível enviar agora. Seu texto foi mantido."
    return "O serviço está indisponível agora. Tente de novo em instantes."
  }
  return PADRAO[acao]
}

/** O estado visual de uma leitura que falhou: 404, 403/401, sem rede, limite ou erro. */
export type EstadoDaFalha = "indisponivel" | "sem-permissao" | "sem-conexao" | "limite" | "erro"

export function estadoDaFalha(falha: unknown): EstadoDaFalha {
  if (!(falha instanceof FalhaDaApi)) return "erro"
  if (falha.codigo === "nao-encontrado") return "indisponivel"
  if (falha.codigo === "recusado" || falha.codigo === "sem-sessao") return "sem-permissao"
  if (falha.codigo === "rede") return "sem-conexao"
  if (falha.codigo === "limite") return "limite"
  return "erro"
}

export type TelaDaLeitura =
  | "carregando"
  | "dados"
  | "indisponivel"
  | "sem-permissao"
  | "sem-conexao"
  | "limite"
  | "erro"

/** 401/403 tira os dados da tela: não se mostra conversa a quem perdeu o acesso. */
export function escondeDadosPorPermissao(consulta: { isError: boolean; error: unknown }): boolean {
  return consulta.isError && estadoDaFalha(consulta.error) === "sem-permissao"
}

/** Releitura com dados na tela: mantém o que já veio e só avisa. */
export function avisaComDados(consulta: {
  isError: boolean
  error: unknown
  data: unknown
}): boolean {
  return consulta.isError && consulta.data !== undefined && !escondeDadosPorPermissao(consulta)
}

/** Consulta pausada sem cache: a internet caiu e a tela mostra sem conexão. */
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
    // 429 e 5xx com dados em cache mantêm a tela; só avisam.
    if (consulta.data !== undefined) return "dados"
    return estado
  }
  if (consulta.data !== undefined) return "dados"
  if (consulta.fetchStatus === "paused") return "sem-conexao"
  return "carregando"
}

/**
 * A saída de quem levou 401/403 na leitura: sem sessão volta para a entrada;
 * recusa de conta vai a Desapegos, nunca "Entrar" de volta à mesma tela.
 */
export function acaoDePermissao(erro: unknown): "entrar" | "desapegos" {
  return erro instanceof FalhaDaApi && erro.codigo === "sem-sessao" ? "entrar" : "desapegos"
}

export const INTERVALO_DE_ATUALIZACAO = 15_000

/** 401, 403 e 404 não melhoram com nova consulta: a atualização periódica para. */
export function paraDeConsultar(falha: unknown): boolean {
  if (!(falha instanceof FalhaDaApi)) return false
  return (
    falha.codigo === "sem-sessao" ||
    falha.codigo === "recusado" ||
    falha.codigo === "nao-encontrado"
  )
}

/** Nova consulta em intervalo moderado só com a tela visível; nada de tempo real. */
export function intervaloDeAtualizacao(
  visivel: boolean,
  intervalo = INTERVALO_DE_ATUALIZACAO,
  erro: unknown = null,
): number | false {
  if (!visivel) return false
  if (paraDeConsultar(erro)) return false
  return intervalo
}

/**
 * Reconsulta por foco ou reconexão: desligada quando a falha atual é definitiva
 * (401, 403, 404), para a tela própria não piscar para o esqueleto.
 */
export function reconsultaEmFoco(consulta: { state: { error: unknown } }): boolean {
  return !paraDeConsultar(consulta.state.error)
}

/** O servidor pediu confirmação de conta (documento/e-mail funcional), não recusa de bloqueio. */
export function faltaConfirmarConta(falha: unknown): boolean {
  return falha instanceof FalhaDaApi && falha.motivoDoServidor === "nivel-dois-necessario"
}

/** O servidor recusou a escrita (403): bloqueio ou conta que não participa mais. */
export function envioRecusado(falha: unknown): boolean {
  return falha instanceof FalhaDaApi && falha.codigo === "recusado" && !faltaConfirmarConta(falha)
}

/** Marca como lida só com a tela visível, e de novo quando mensagem nova chega ou a tela volta. */
export function deveMarcarComoLida(
  visivel: boolean,
  ultimaId: string,
  ultimaMarcada: string,
): boolean {
  return visivel && ultimaId !== "" && ultimaId !== ultimaMarcada
}
