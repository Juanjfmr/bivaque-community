import { normalizarBairro } from "../profile/bairro"

/**
 * O rascunho da entrada: forma e validação no servidor (LAN-F01,
 * ADR-20261102-progresso-da-entrada, ADR-20261122-entrada-enxuta).
 *
 * A rota é a única escritora da tabela `entry_progress`, então a validação mora
 * aqui, num módulo puro, e não no cliente. Três regras não são negociáveis:
 *
 * 1. **Nada de segredo no rascunho.** CPF, documento, senha e token nunca são
 *    gravados — o CPF é consultado no servidor e só o resultado volta; o e-mail
 *    do código é derivado da sessão, não do corpo. Chave com esse nome é recusa,
 *    não campo ignorado, para o erro aparecer em teste.
 * 2. **Forma fechada.** Só as chaves conhecidas do estado entram; chave
 *    desconhecida é recusa. Assim o JSONB não vira depósito de dado pessoal.
 * 3. **Tamanho limitado.** O rascunho é um punhado de escolhas; um corpo grande
 *    demais é recusado antes de chegar ao banco.
 *
 * A versão 3 (ADR-20261122) tem quatro passos — conta, vínculo, cidade e grupos
 * — mais o fim. A leitura converte marcadores v2 para v3 sem migration: as
 * migrations gravam `versao = 2, etapa = 'previa-cidade'` dentro de
 * `provision_member_entry`, então todo membro novo nasce com linha v2. A escrita
 * (PUT) continua aceitando só a versão atual.
 */

export const ETAPAS_DO_FLUXO = ["conta", "vinculo", "cidade", "grupos", "inicio"] as const

export type EtapaDoFluxo = (typeof ETAPAS_DO_FLUXO)[number]

export const VERSAO_DO_FLUXO = 3

type MomentoDoRascunho = "chegando" | "morando" | "saindo"

type EstadoDoRascunho = Readonly<{
  nome?: Readonly<{ nome: string; sobrenome: string }>
  /** Nome da cidade para exibir; o canônico é `cidadeIbge`. */
  cidade?: string
  /** Código IBGE do catálogo (7 dígitos). */
  cidadeIbge?: string
  /** Bairro opcional, privado; nunca CEP nem número de documento. */
  bairro?: string
  /** Código IBGE do destino; só quando o momento é "saindo". */
  destinoIbge?: string
  /** Data da chegada em `YYYY-MM-DD`; só quando o momento é "chegando". */
  dataChegada?: string
  /** Data da saída em `YYYY-MM-DD`; só quando o momento é "saindo". */
  dataSaida?: string
  momento?: MomentoDoRascunho
  interesses?: readonly string[]
  grupos?: readonly string[]
  avisos?: "ativados" | "agora-nao"
  convite?: boolean
}>

export type Progresso = Readonly<{
  versao: number
  etapa: EtapaDoFluxo
  estado: EstadoDoRascunho
}>

export function progressoInicial(): Progresso {
  return { versao: VERSAO_DO_FLUXO, etapa: "conta", estado: {} }
}

/** Quem já tem vínculo com a cidade terminou a entrada: a etapa final, sem rascunho. */
export function progressoFinal(): Progresso {
  return { versao: VERSAO_DO_FLUXO, etapa: "inicio", estado: {} }
}

/**
 * Marcadores que só o servidor escreve (`entry/interests`, `entry/combinado`,
 * `entry/invite`) e que não são passos da entrada nova. O GET os lê como
 * legado e os mapeia para o passo equivalente; o app novo nunca os escreve.
 */
const MARCADORES_LEGADOS = ["interesses", "combinado", "avisos"] as const

const ETAPAS_V2: readonly string[] = [
  "porta",
  "email",
  "codigo",
  "aceite",
  "cpf",
  "nome",
  "cidade",
  "verificacao",
  "documento",
  "previa-cidade",
  ...MARCADORES_LEGADOS,
  "inicio",
]

const PARA_V3: Readonly<Record<string, EtapaDoFluxo>> = {
  porta: "conta",
  email: "conta",
  codigo: "conta",
  aceite: "conta",
  cpf: "vinculo",
  nome: "vinculo",
  verificacao: "vinculo",
  documento: "vinculo",
  cidade: "cidade",
  "previa-cidade": "cidade",
  interesses: "grupos",
  combinado: "grupos",
  avisos: "inicio",
  inicio: "inicio",
}

/** A posição de cada passo, usada para travar a retomada pelo vínculo. */
const POSICAO = Object.fromEntries(
  ETAPAS_DO_FLUXO.map((etapa, indice) => [etapa, indice]),
) as Readonly<Record<EtapaDoFluxo, number>>

/**
 * Converte a linha lida do banco para o progresso v3 entregue ao app.
 *
 * Nunca eleva quem não tem vínculo além de Vínculo: um marcador v2 de cidade,
 * interesses ou avisos pertence a quem já passou pela verificação, e devolvê-lo
 * antes disso pularia o passo do CPF. Com vínculo, o marcador que sobrou do
 * provisionamento é o passo seguinte (Grupos), nunca Cidade de novo.
 */
export function progressoDaLinha(
  linha: Readonly<{ versao: unknown; etapa: unknown; estado: unknown }>,
  temVinculo: boolean,
): Progresso {
  const vazia = temVinculo ? progressoFinal() : progressoInicial()
  const estado = validarEstadoDoRascunho(linha.estado)
  if (!estado.ok) return vazia

  if (linha.versao !== 2 && linha.versao !== VERSAO_DO_FLUXO) return vazia
  if (typeof linha.etapa !== "string") return vazia

  const etapaV3: EtapaDoFluxo | undefined = (ETAPAS_DO_FLUXO as readonly string[]).includes(
    linha.etapa,
  )
    ? (linha.etapa as EtapaDoFluxo)
    : ETAPAS_V2.includes(linha.etapa)
      ? PARA_V3[linha.etapa]
      : undefined
  if (etapaV3 === undefined) return vazia

  let etapa = etapaV3
  if (!temVinculo && POSICAO[etapa] > POSICAO["vinculo"]) etapa = "vinculo"
  if (temVinculo && POSICAO[etapa] < POSICAO["grupos"]) etapa = "grupos"

  return { versao: VERSAO_DO_FLUXO, etapa, estado: estado.estado }
}

export type MotivoDeRecusa =
  | "corpo-invalido"
  | "versao-invalida"
  | "etapa-invalida"
  | "estado-invalido"
  | "campo-proibido"
  | "grande-demais"

export type Validacao =
  | { readonly ok: true; readonly progresso: Progresso }
  | { readonly ok: false; readonly motivo: MotivoDeRecusa }

/** O limite do rascunho inteiro, em bytes de JSON serializado. */
export const LIMITE_DO_ESTADO = 6 * 1024

// Chaves que um rascunho NUNCA tem: dado sensível fica no servidor e não no
// estado retomável. A comparação é sem caixa porque o JSON é escrito à mão.
const CAMPOS_PROIBIDOS = new Set([
  "cpf",
  "documento",
  "documentos",
  "senha",
  "password",
  "token",
  "authorization",
  "email",
  "emailmascarado",
  "payload",
])

const CHAVES_DO_ESTADO = new Set([
  "nome",
  "cidade",
  "cidadeIbge",
  "bairro",
  "destinoIbge",
  "dataChegada",
  "dataSaida",
  "momento",
  "interesses",
  "grupos",
  "avisos",
  "convite",
])

const MOMENTOS: readonly string[] = ["chegando", "morando", "saindo"]

// Código IBGE de município: 7 dígitos. Data: `YYYY-MM-DD` de calendário real
// (o `Date` do JS normaliza 2026-02-30 para 2026-03-02, então o teste é o
// round-trip, não a validade do construtor).
const CODIGO_IBGE = /^\d{7}$/
const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/

function codigoIbgeValido(valor: unknown): valor is string {
  return typeof valor === "string" && CODIGO_IBGE.test(valor)
}

function dataValida(valor: unknown): valor is string {
  if (typeof valor !== "string") return false
  const achado = DATA_ISO.exec(valor)
  if (achado === null) return false
  const [ano, mes, dia] = [Number(achado[1]), Number(achado[2]), Number(achado[3])]
  const data = new Date(Date.UTC(ano, mes - 1, dia))
  return (
    data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia
  )
}
const AVISOS: readonly string[] = ["ativados", "agora-nao"]

const LIMITE_DO_NOME = 80
const LIMITE_DA_CIDADE = 120
const LIMITE_DO_TEXTO_CURTO = 60
const LIMITE_DE_INTERESSES = 24
const LIMITE_DE_GRUPOS = 100

const ehObjeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor)

const ehTexto = (valor: unknown, maximo: number): valor is string =>
  typeof valor === "string" && valor.trim() !== "" && valor.length <= maximo

// O sobrenome pode ficar vazio no rascunho: quem tem um nome só avança sem ele.
const ehTextoOuVazio = (valor: unknown, maximo: number): valor is string =>
  typeof valor === "string" && valor.length <= maximo

function listaDeTextos(valor: unknown, limite: number, tamanho: number): string[] | null {
  if (!Array.isArray(valor) || valor.length > limite) return null
  const itens: string[] = []
  for (const item of valor) {
    if (!ehTexto(item, tamanho)) return null
    itens.push(item.trim())
  }
  return itens
}

type EstadoValidacao =
  | { readonly ok: true; readonly estado: EstadoDoRascunho }
  | { readonly ok: false; readonly motivo: MotivoDeRecusa }

/**
 * Valida só o estado do rascunho. A leitura de uma linha antiga usa esta mesma
 * cerca: um marcador v2 com campo proibido é descartado, não migrado.
 */
function validarEstadoDoRascunho(bruto: unknown): EstadoValidacao {
  if (bruto !== undefined && !ehObjeto(bruto)) return { ok: false, motivo: "estado-invalido" }
  const estadoBruto: Record<string, unknown> = bruto ?? {}

  for (const chave of Object.keys(estadoBruto)) {
    const minuscula = chave.toLowerCase()
    if (CAMPOS_PROIBIDOS.has(minuscula)) return { ok: false, motivo: "campo-proibido" }
    if (!CHAVES_DO_ESTADO.has(chave)) return { ok: false, motivo: "estado-invalido" }
  }

  const estado: {
    nome?: { nome: string; sobrenome: string }
    cidade?: string
    cidadeIbge?: string
    bairro?: string
    destinoIbge?: string
    dataChegada?: string
    dataSaida?: string
    momento?: MomentoDoRascunho
    interesses?: string[]
    grupos?: string[]
    avisos?: "ativados" | "agora-nao"
    convite?: boolean
  } = {}

  if (estadoBruto["nome"] !== undefined) {
    const nome = estadoBruto["nome"]
    if (
      !ehObjeto(nome) ||
      !ehTexto(nome["nome"], LIMITE_DO_NOME) ||
      !ehTextoOuVazio(nome["sobrenome"], LIMITE_DO_NOME)
    ) {
      return { ok: false, motivo: "estado-invalido" }
    }
    estado.nome = { nome: nome["nome"].trim(), sobrenome: nome["sobrenome"].trim() }
  }

  if (estadoBruto["cidade"] !== undefined) {
    if (!ehTexto(estadoBruto["cidade"], LIMITE_DA_CIDADE)) {
      return { ok: false, motivo: "estado-invalido" }
    }
    estado.cidade = estadoBruto["cidade"].trim()
  }

  // Modelo canônico da entrada (ADR-20261101 §1 e PORT-005): cidade e destino
  // são código IBGE do catálogo, nunca texto livre; data é `YYYY-MM-DD` de
  // calendário real.
  if (estadoBruto["cidadeIbge"] !== undefined) {
    if (!codigoIbgeValido(estadoBruto["cidadeIbge"])) {
      return { ok: false, motivo: "estado-invalido" }
    }
    estado.cidadeIbge = estadoBruto["cidadeIbge"]
  }

  if (estadoBruto["bairro"] !== undefined) {
    const bairro = normalizarBairro(estadoBruto["bairro"])
    if (bairro === null) return { ok: false, motivo: "estado-invalido" }
    estado.bairro = bairro
  }

  if (estadoBruto["destinoIbge"] !== undefined) {
    if (!codigoIbgeValido(estadoBruto["destinoIbge"])) {
      return { ok: false, motivo: "estado-invalido" }
    }
    estado.destinoIbge = estadoBruto["destinoIbge"]
  }

  if (estadoBruto["dataChegada"] !== undefined) {
    if (!dataValida(estadoBruto["dataChegada"])) {
      return { ok: false, motivo: "estado-invalido" }
    }
    estado.dataChegada = estadoBruto["dataChegada"]
  }

  if (estadoBruto["dataSaida"] !== undefined) {
    if (!dataValida(estadoBruto["dataSaida"])) {
      return { ok: false, motivo: "estado-invalido" }
    }
    estado.dataSaida = estadoBruto["dataSaida"]
  }

  if (estadoBruto["momento"] !== undefined) {
    if (typeof estadoBruto["momento"] !== "string" || !MOMENTOS.includes(estadoBruto["momento"])) {
      return { ok: false, motivo: "estado-invalido" }
    }
    estado.momento = estadoBruto["momento"] as MomentoDoRascunho
  }

  if (estadoBruto["interesses"] !== undefined) {
    const interesses = listaDeTextos(
      estadoBruto["interesses"],
      LIMITE_DE_INTERESSES,
      LIMITE_DO_TEXTO_CURTO,
    )
    if (interesses === null) return { ok: false, motivo: "estado-invalido" }
    estado.interesses = interesses
  }

  if (estadoBruto["grupos"] !== undefined) {
    const grupos = listaDeTextos(estadoBruto["grupos"], LIMITE_DE_GRUPOS, LIMITE_DO_TEXTO_CURTO)
    if (grupos === null) return { ok: false, motivo: "estado-invalido" }
    estado.grupos = grupos
  }

  if (estadoBruto["avisos"] !== undefined) {
    if (typeof estadoBruto["avisos"] !== "string" || !AVISOS.includes(estadoBruto["avisos"])) {
      return { ok: false, motivo: "estado-invalido" }
    }
    estado.avisos = estadoBruto["avisos"] as "ativados" | "agora-nao"
  }

  if (estadoBruto["convite"] !== undefined) {
    if (typeof estadoBruto["convite"] !== "boolean") return { ok: false, motivo: "estado-invalido" }
    estado.convite = estadoBruto["convite"]
  }

  return { ok: true, estado }
}

/**
 * Valida o corpo do `PUT /api/app/entry/progress`.
 *
 * Devolve o progresso **normalizado** (só as chaves conhecidas, textos sem
 * espaço nas pontas), não o corpo original: a rota grava o resultado, nunca o
 * que o cliente mandou.
 */
export function validarProgresso(entrada: unknown): Validacao {
  if (!ehObjeto(entrada)) return { ok: false, motivo: "corpo-invalido" }

  const versao = entrada["versao"]
  // ADR-20261102: a escrita continua recusando versão diferente da atual. A
  // conversão v2→v3 é só na leitura; aqui um v2 antigo é 400.
  if (versao !== VERSAO_DO_FLUXO) return { ok: false, motivo: "versao-invalida" }

  const etapa = entrada["etapa"]
  if (typeof etapa !== "string" || !(ETAPAS_DO_FLUXO as readonly string[]).includes(etapa)) {
    return { ok: false, motivo: "etapa-invalida" }
  }

  const estado = validarEstadoDoRascunho(entrada["estado"])
  if (!estado.ok) return { ok: false, motivo: estado.motivo }

  const progresso: Progresso = {
    versao,
    etapa: etapa as EtapaDoFluxo,
    estado: estado.estado,
  }

  if (JSON.stringify(progresso).length > LIMITE_DO_ESTADO) {
    return { ok: false, motivo: "grande-demais" }
  }

  return { ok: true, progresso }
}
