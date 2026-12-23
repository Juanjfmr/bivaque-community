import {
  etapaDaVersao2,
  FLUXO_F01,
  type IdDaEtapa,
  type Momento,
  type Progresso,
  progressoInicial,
  VERSAO_DO_FLUXO,
  type Verificacao,
} from "@/src/entrada/estrutura/fluxo"

/**
 * Tradução entre o progresso do fluxo (`Progresso`) e o rascunho do servidor
 * (ADR-20261102-progresso-da-entrada). Funções puras, testadas sem rede.
 *
 * O servidor guarda só o que ainda não está no banco canônico e o formato é
 * fechado. Por isso:
 *
 * - o que volta do servidor é **defensivamente validado** (o app não confia na
 *   forma por ter sido ele a gravar; uma linha antiga pode vir de outra versão);
 * - o que vai para o servidor é **filtrado**: e-mail mascarado, via, verificação
 *   e CPF nunca entram no rascunho. A verificação vem da rota própria e o CPF
 *   nunca é persistido.
 */

const ETAPAS: readonly IdDaEtapa[] = FLUXO_F01.map((etapa) => etapa.id)

const MOMENTOS: readonly string[] = ["chegando", "morando", "saindo"]
const AVISOS: readonly string[] = ["ativados", "agora-nao"]

export type EstadoDoServidor = Readonly<{
  nome?: Readonly<{ nome: string; sobrenome: string }>
  cidade?: string
  cidadeIbge?: string
  destinoIbge?: string
  dataChegada?: string
  dataSaida?: string
  momento?: Momento
  interesses?: readonly string[]
  grupos?: readonly string[]
  avisos?: "ativados" | "agora-nao"
  convite?: boolean
}>

// Modelo canônico da entrada: cidade e destino em código IBGE, data em
// `YYYY-MM-DD` de calendário real. O estado que volta do servidor passa por aqui
// de novo (defesa contra linha antiga), então a regra não pode divergir.
const CODIGO_IBGE = /^\d{7}$/
const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/

function codigoIbge(valor: unknown): string | undefined {
  return typeof valor === "string" && CODIGO_IBGE.test(valor) ? valor : undefined
}

function dataIso(valor: unknown): string | undefined {
  if (typeof valor !== "string") return undefined
  const achado = DATA_ISO.exec(valor)
  if (achado === null) return undefined
  const [ano, mes, dia] = [Number(achado[1]), Number(achado[2]), Number(achado[3])]
  const data = new Date(Date.UTC(ano, mes - 1, dia))
  return data.getUTCFullYear() === ano &&
    data.getUTCMonth() === mes - 1 &&
    data.getUTCDate() === dia
    ? valor
    : undefined
}

function etapaValida(valor: unknown): IdDaEtapa | null {
  return typeof valor === "string" && (ETAPAS as readonly string[]).includes(valor)
    ? (valor as IdDaEtapa)
    : null
}

function nomes(valor: unknown): { nome: string; sobrenome: string } | undefined {
  if (typeof valor !== "object" || valor === null) return undefined
  const dados = valor as Record<string, unknown>
  if (typeof dados["nome"] !== "string" || typeof dados["sobrenome"] !== "string") return undefined
  return { nome: dados["nome"], sobrenome: dados["sobrenome"] }
}

function lista(valor: unknown): string[] | undefined {
  if (!Array.isArray(valor)) return undefined
  return valor.filter((item): item is string => typeof item === "string")
}

/** Valida o estado do servidor, descartando o que não tem a forma conhecida. */
export function estadoDoServidor(valor: unknown): EstadoDoServidor {
  if (typeof valor !== "object" || valor === null) return {}
  const dados = valor as Record<string, unknown>
  const estado: {
    nome?: { nome: string; sobrenome: string }
    cidade?: string
    cidadeIbge?: string
    destinoIbge?: string
    dataChegada?: string
    dataSaida?: string
    momento?: Momento
    interesses?: string[]
    grupos?: string[]
    avisos?: "ativados" | "agora-nao"
    convite?: boolean
  } = {}

  const nome = nomes(dados["nome"])
  if (nome !== undefined) estado.nome = nome
  if (typeof dados["cidade"] === "string") estado.cidade = dados["cidade"]
  const cidadeIbge = codigoIbge(dados["cidadeIbge"])
  if (cidadeIbge !== undefined) estado.cidadeIbge = cidadeIbge
  const destinoIbge = codigoIbge(dados["destinoIbge"])
  if (destinoIbge !== undefined) estado.destinoIbge = destinoIbge
  const dataChegada = dataIso(dados["dataChegada"])
  if (dataChegada !== undefined) estado.dataChegada = dataChegada
  const dataSaida = dataIso(dados["dataSaida"])
  if (dataSaida !== undefined) estado.dataSaida = dataSaida
  if (typeof dados["momento"] === "string" && MOMENTOS.includes(dados["momento"])) {
    estado.momento = dados["momento"] as Momento
  }
  const interesses = lista(dados["interesses"])
  if (interesses !== undefined) estado.interesses = interesses
  const grupos = lista(dados["grupos"])
  if (grupos !== undefined) estado.grupos = grupos
  if (typeof dados["avisos"] === "string" && AVISOS.includes(dados["avisos"])) {
    estado.avisos = dados["avisos"] as "ativados" | "agora-nao"
  }
  if (typeof dados["convite"] === "boolean") estado.convite = dados["convite"]

  return estado
}

export type RespostaDeProgressoDoServidor = Readonly<{
  autenticado: boolean
  provedor?: "google" | "apple" | "email"
  /** `false` no retorno do provedor sem aceite; o app mostra só a linha do aceite. */
  aceite?: boolean
  progresso?: unknown
}>

/**
 * Monta o `Progresso` do fluxo a partir do que o servidor devolveu.
 *
 * O que é de sessão (via), do aparelho (e-mail mascarado) e da consulta
 * (verificação) começa no valor inicial: quem preenche é a tela, com a rota
 * própria, não o rascunho. A exceção é o provedor: uma sessão que nasceu no
 * Google não passa pela porta de e-mail, então o `via` vem da sessão e a etapa
 * inicial é o aceite.
 */
export function progressoDoServidor(resposta: RespostaDeProgressoDoServidor): Progresso {
  const inicial = progressoInicial()
  if (
    !resposta.autenticado ||
    typeof resposta.progresso !== "object" ||
    resposta.progresso === null
  ) {
    return {
      ...inicial,
      autenticado: resposta.autenticado,
      aceitePendente: resposta.aceite !== true,
    }
  }
  const dados = resposta.progresso as Record<string, unknown>
  const versao = dados["versao"]
  // ENTRA-001 (D-1/D-2): a leitura converte v2→v3 por equivalência; versão
  // desconhecida (4, "3", undefined) continua descartada. A escrita (PUT) não
  // muda: `paraServidor` só emite a versão atual.
  const etapa =
    versao === VERSAO_DO_FLUXO
      ? etapaValida(dados["etapa"])
      : versao === 2
        ? etapaDaVersao2(dados["etapa"])
        : null
  if (etapa === null) return inicial
  const provedor =
    resposta.provedor === "google" || resposta.provedor === "apple" ? resposta.provedor : null
  const estado = estadoDoServidor(dados["estado"])
  // O campo autêntico vem do GET da sessão. Na janela de rollout, sem o campo,
  // só o retorno do provedor na Conta é tratado como aceite pendente — um passo
  // `conta` comum não pode virar a tela isolada do aceite (nem o convite anônimo).
  const aceitePendente =
    typeof resposta.aceite === "boolean" ? !resposta.aceite : provedor !== null && etapa === "conta"
  return {
    ...inicial,
    versao: VERSAO_DO_FLUXO,
    etapa,
    autenticado: true,
    ...(provedor && etapa === "conta" ? { via: provedor } : {}),
    aceitePendente,
    ...estado,
  }
}

/** Só o que o rascunho guarda vai para o servidor; dado sensível fica de fora. */
export function estadoParaServidor(progresso: Progresso): EstadoDoServidor {
  return {
    ...(progresso.nome === null ? {} : { nome: progresso.nome }),
    ...(progresso.cidade === null ? {} : { cidade: progresso.cidade }),
    ...(progresso.cidadeIbge === null ? {} : { cidadeIbge: progresso.cidadeIbge }),
    ...(progresso.destinoIbge === null ? {} : { destinoIbge: progresso.destinoIbge }),
    ...(progresso.dataChegada === null ? {} : { dataChegada: progresso.dataChegada }),
    ...(progresso.dataSaida === null ? {} : { dataSaida: progresso.dataSaida }),
    ...(progresso.momento === null ? {} : { momento: progresso.momento }),
    ...(progresso.interesses.length === 0 ? {} : { interesses: progresso.interesses }),
    ...(progresso.grupos.length === 0 ? {} : { grupos: progresso.grupos }),
    ...(progresso.avisos === null ? {} : { avisos: progresso.avisos }),
    ...(progresso.convite ? { convite: true } : {}),
  }
}

export type RascunhoParaServidor = Readonly<{
  versao: number
  etapa: IdDaEtapa
  estado: EstadoDoServidor
}>

export function paraServidor(progresso: Progresso): RascunhoParaServidor {
  return {
    versao: progresso.versao,
    etapa: progresso.etapa,
    estado: estadoParaServidor(progresso),
  }
}

/**
 * O status cru da verificação vira o estado da máquina de etapas.
 * `pending` é "consultando" (o Portal está sendo consultado); `rejected` cai no
 * caminho do documento; `temporary_error` é o Portal fora do ar.
 */
export function verificacaoDoStatus(status: string | null): Verificacao {
  if (status === "verified") return "confirmada"
  if (status === "pending") return "consultando"
  if (status === "rejected") return "nao-encontrada"
  if (status === "temporary_error") return "portal-fora"
  return "nao-iniciada"
}
