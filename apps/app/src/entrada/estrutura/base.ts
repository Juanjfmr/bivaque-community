/**
 * O núcleo do fluxo de entrada que a sessão também lê (etapa atual, versão do
 * rascunho e a conversão dos marcadores antigos). O resto do fluxo entra sob
 * demanda com as telas de entrada.
 */

export const VERSAO_DO_FLUXO = 3

export type IdDaEtapa = "conta" | "vinculo" | "cidade" | "grupos" | "inicio"

/** Marcadores gravados pelo servidor antes da entrada enxuta. */
export type IdDaEtapaLegado =
  | "cidade"
  | "porta"
  | "email"
  | "codigo"
  | "aceite"
  | "cpf"
  | "nome"
  | "verificacao"
  | "documento"
  | "previa-cidade"
  | "interesses"
  | "combinado"
  | "avisos"
  | "sugestoes-grupos"
  | "negocio"
  | "negocio-formulario"
  | "negocio-interesse"

/** Equivalência permanente dos marcadores v2 lidos no GET (sem migration). */
const EQUIVALENCIA_V2: Readonly<Record<IdDaEtapaLegado, IdDaEtapa>> = {
  porta: "conta",
  email: "conta",
  codigo: "conta",
  aceite: "conta",
  cpf: "vinculo",
  nome: "vinculo",
  verificacao: "vinculo",
  documento: "vinculo",
  "previa-cidade": "cidade",
  cidade: "cidade",
  interesses: "grupos",
  combinado: "grupos",
  // O GET do servidor converte "avisos" (marcador legado) para o fim da entrada.
  avisos: "inicio",
  "sugestoes-grupos": "grupos",
  negocio: "inicio",
  "negocio-formulario": "inicio",
  "negocio-interesse": "inicio",
}

export function etapaValida(valor: unknown): IdDaEtapa | null {
  return typeof valor === "string" && (ETAPAS as readonly string[]).includes(valor)
    ? (valor as IdDaEtapa)
    : null
}

/** Converte um marcador v2 para o passo equivalente; desconhecido é descartado. */
export function etapaDaVersao2(valor: unknown): IdDaEtapa | null {
  if (typeof valor !== "string") return null
  return etapaValida(valor) ?? EQUIVALENCIA_V2[valor as IdDaEtapaLegado] ?? null
}

export type Via = "apple" | "google" | "email"

/**
 * Estado da verificação do vínculo. O CPF nunca entra aqui: a consulta roda no
 * servidor e só o resultado volta.
 */
export type Verificacao =
  | "nao-iniciada"
  | "consultando"
  | "confirmada"
  | "nao-encontrada"
  | "portal-fora"
  | "documento-em-analise"
  | "documento-indisponivel"

export type Momento = "chegando" | "morando" | "saindo"

export type Progresso = {
  versao: number
  etapa: IdDaEtapa
  concluidas: readonly IdDaEtapa[]
  via: Via | null
  /** Entrou por convite de familiar: o vínculo vem de quem convidou, sem CPF. */
  convite: boolean
  /** Aceite dos três documentos pendente (só memória, nunca vai ao rascunho). */
  aceitePendente: boolean
  /** A sessão existe de verdade; `via` sozinha não prova autenticação. */
  autenticado: boolean
  /** O e-mail já mascarado (a***@exemplo.com), só para mostrar na tela do código. */
  emailMascarado: string | null
  verificacao: Verificacao
  nome: { nome: string; sobrenome: string } | null
  /** Nome da cidade para exibir; o canônico é `cidadeIbge`. */
  cidade: string | null
  /** Código IBGE do catálogo (`YYYYYYY`), único vocabulário de cidade no banco. */
  cidadeIbge: string | null
  /** Bairro opcional e privado; só existe quando o momento é "morando". */
  bairro: string | null
  /** Código IBGE do destino; só existe quando o momento é "saindo". */
  destinoIbge: string | null
  /** Data da chegada em `YYYY-MM-DD`; só existe quando o momento é "chegando". */
  dataChegada: string | null
  /** Data da saída em `YYYY-MM-DD`; só existe quando o momento é "saindo". */
  dataSaida: string | null
  momento: Momento | null
  interesses: readonly string[]
  grupos: readonly string[]
  avisos: "ativados" | "agora-nao" | null
}

/** O que cada etapa decide sobre si mesma. */
export type DefinicaoDaEtapa = {
  id: IdDaEtapa
  /** Entra na barra de progresso. O fim não entra. */
  noProgresso: boolean
  /** Mostra o botão de voltar. */
  permiteVoltar: boolean
  /** A etapa só existe quando a condição vale (ausente: sempre). */
  quando?: (p: Progresso) => boolean
}

export const FLUXO_F01: readonly DefinicaoDaEtapa[] = [
  { id: "conta", noProgresso: true, permiteVoltar: false },
  // Convite familiar já traz vínculo e cidade de quem convidou.
  { id: "vinculo", noProgresso: true, permiteVoltar: false, quando: (p) => !p.convite },
  { id: "cidade", noProgresso: true, permiteVoltar: true, quando: (p) => !p.convite },
  { id: "grupos", noProgresso: true, permiteVoltar: true },
  { id: "inicio", noProgresso: false, permiteVoltar: false },
]

const ETAPAS: readonly IdDaEtapa[] = FLUXO_F01.map((etapa) => etapa.id)

export function progressoInicial(): Progresso {
  return {
    versao: VERSAO_DO_FLUXO,
    etapa: "conta",
    concluidas: [],
    via: null,
    convite: false,
    aceitePendente: true,
    autenticado: false,
    emailMascarado: null,
    verificacao: "nao-iniciada",
    nome: null,
    cidade: null,
    cidadeIbge: null,
    bairro: null,
    destinoIbge: null,
    dataChegada: null,
    dataSaida: null,
    momento: null,
    interesses: [],
    grupos: [],
    avisos: null,
  }
}
