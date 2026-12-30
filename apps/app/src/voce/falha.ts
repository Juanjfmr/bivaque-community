import { FalhaDaApi } from "@/lib/api/cliente"
import { FalhaDaEntrada } from "@/src/entrada/servidor"

/** Cada ação da conta e da área Você tem a própria frase quando o servidor não manda uma. */
export type AcaoQueFalha =
  | "perfil"
  | "foto"
  | "bairro"
  | "verificacao"
  | "documento"
  | "cpf"
  | "email-funcional"
  | "contribuicoes"
  | "salvos"
  | "preferencias"
  | "familia"
  | "convite"
  | "revogar-convite"
  | "bloqueados"
  | "desbloquear"
  | "afiliacao"
  | "salvar-afiliacao"
  | "sair"
  | "exclusao"
  | "ajuda"

const PADRAO: Readonly<Record<AcaoQueFalha, string>> = {
  perfil: "Não foi possível salvar o perfil. Seu texto continua aqui.",
  bairro: "Não foi possível salvar o bairro. Seu texto continua aqui.",
  foto: "Não foi possível salvar a foto. Seu texto continua aqui.",
  verificacao: "Não foi possível conferir sua verificação. Tente de novo.",
  documento: "Não foi possível enviar o documento. Tente de novo.",
  cpf: "Não foi possível conferir seu CPF agora. Tente de novo.",
  "email-funcional": "Não foi possível confirmar por e-mail agora. Tente de novo.",
  contribuicoes: "Não foi possível carregar suas contribuições. Tente de novo.",
  salvos: "Não foi possível carregar o que você salvou. Tente de novo.",
  preferencias: "Não foi possível carregar as preferências de aviso. Tente de novo.",
  familia: "Não foi possível carregar sua família. Tente de novo.",
  convite: "Não foi possível enviar o convite. O e-mail continua no campo.",
  "revogar-convite": "Não foi possível cancelar o convite. Tente de novo.",
  bloqueados: "Não foi possível carregar as pessoas bloqueadas. Tente de novo.",
  desbloquear: "Não foi possível desbloquear esta pessoa. Tente de novo.",
  afiliacao: "Não foi possível carregar a Força e a unidade. Tente de novo.",
  "salvar-afiliacao": "Não foi possível salvar a Força e a unidade. Seus dados continuam aqui.",
  sair: "Não foi possível sair da conta. Tente de novo.",
  exclusao: "Não foi possível registrar o pedido de exclusão. Tente de novo.",
  ajuda: "Não foi possível carregar suas mensagens. Tente de novo.",
}

/**
 * O que a pessoa lê quando a chamada falha: sessão, limite e rede primeiro; a
 * frase do servidor quando veio; depois a frase fixa da ação.
 */
export function mensagemDaFalha(falha: unknown, acao: AcaoQueFalha): string {
  if (falha instanceof FalhaDaEntrada) {
    if (falha.status === 0 || falha.codigo === "rede") {
      return "Sem conexão. Confira a internet e tente de novo."
    }
    if (falha.status === 401) return "Sua sessão expirou. Entre de novo para continuar."
    if (falha.status === 403) return "Sua conta não pode fazer isso agora."
    if (falha.codigo === "documento-recusado") {
      return "O arquivo não foi aceito. Envie um PDF, JPEG ou PNG de até 10 MB."
    }
    if (falha.codigo === "grande-demais") return "Escolha um arquivo de até 10 MB."
    if (falha.codigo === "cpf-invalido") return "CPF inválido. Confira os dígitos."
  }
  if (!(falha instanceof FalhaDaApi)) return PADRAO[acao]
  if (falha.codigo === "sem-sessao") {
    return "Sua sessão expirou. Entre de novo para continuar."
  }
  if (falha.codigo === "limite") return "Muitas tentativas seguidas. Espere um pouco."
  if (falha.codigo === "rede") return "Sem conexão. Confira a internet e tente de novo."
  if (falha.motivoDoServidor === "nivel-dois-necessario" && acao === "convite") {
    return "Convidar um familiar pede a verificação de documento. Confirme seu e-mail funcional ou envie um documento."
  }
  if (falha.mensagem !== null) return falha.mensagem
  if (falha.codigo === "indisponivel") {
    return "O serviço está indisponível agora. Tente de novo em instantes."
  }
  if (falha.codigo === "nao-encontrado" && acao === "revogar-convite") {
    return "Convite não encontrado ou já não pode ser revogado."
  }
  return PADRAO[acao]
}

const RECUSA_CLARA_DA_EXCLUSAO = new Set([400, 403, 409, 429])

/**
 * Falha do pedido de exclusão: rede, 5xx ou 401 depois de tentativa incerta
 * não dizem se o pedido foi registrado; recusa clara continua não registrada.
 */
export function mensagemDaFalhaDaExclusao(falha: unknown, incerta: boolean): string {
  if (incerta) {
    return "Não foi possível confirmar se o pedido de exclusão foi registrado. Procure o canal de ajuda do Bivaque antes de tentar de novo."
  }
  if (falha instanceof FalhaDaApi && RECUSA_CLARA_DA_EXCLUSAO.has(falha.status)) {
    if (falha.mensagem !== null) {
      return `O pedido de exclusão não foi registrado. ${falha.mensagem}`
    }
    if (falha.status === 429) {
      return "Muitas tentativas seguidas. O pedido de exclusão não foi registrado. Espere um pouco e tente de novo."
    }
    return "O pedido de exclusão não foi registrado. Tente de novo."
  }
  return mensagemDaFalha(falha, "exclusao")
}

/** O estado visual de uma leitura que falhou: 404, 403/401, sem rede ou erro comum. */
export type EstadoDaFalha = "indisponivel" | "sem-permissao" | "sem-conexao" | "erro"

export function estadoDaFalha(falha: unknown): EstadoDaFalha {
  if (falha instanceof FalhaDaApi) {
    if (falha.codigo === "nao-encontrado") return "indisponivel"
    if (falha.codigo === "recusado" || falha.codigo === "sem-sessao") return "sem-permissao"
    if (falha.codigo === "rede") return "sem-conexao"
    return "erro"
  }
  if (falha instanceof FalhaDaEntrada) {
    if (falha.status === 0 || falha.codigo === "rede") return "sem-conexao"
    if (falha.status === 401 || falha.status === 403) return "sem-permissao"
    if (falha.status === 404) return "indisponivel"
  }
  return "erro"
}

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
  data: unknown
  isError: boolean
  error: unknown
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

/** A saída do estado sem permissão: 401 volta à entrada; 403 não repete a mesma tela. */
export function saidaDePermissao(erro: unknown): Readonly<{ rotulo: string; caminho: string }> {
  const semSessao =
    (erro instanceof FalhaDaApi && erro.codigo === "sem-sessao") ||
    (erro instanceof FalhaDaEntrada && erro.status === 401)
  return semSessao
    ? { rotulo: "Entrar", caminho: "/entrar" }
    : { rotulo: "Ir para o Início", caminho: "/" }
}
