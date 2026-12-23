/**
 * F01 enxuto (ADR-20261122 / ENTRA-001): quatro passos — conta, vínculo,
 * cidade e grupos — mais o fim. A ordem é configuração, não código espalhado
 * pelas telas. O rascunho do servidor muda para a versão 3; a leitura converte
 * a versão 2 por equivalência e a escrita continua recusando outra versão.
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

/** Converte um marcador v2 para o passo equivalente; desconhecido é descartado. */
export function etapaDaVersao2(valor: unknown): IdDaEtapa | null {
  if (typeof valor !== "string") return null
  if ((ETAPAS as readonly string[]).includes(valor)) return valor as IdDaEtapa
  return EQUIVALENCIA_V2[valor as IdDaEtapaLegado] ?? null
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
type DefinicaoDaEtapa = {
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

/** Flags da prévia. Negócio fica fora do onboarding (decisão de 01/11). */
export type Flags = { negocioNosPrimeirosPassos: boolean }
export const FLAGS_PADRAO: Flags = { negocioNosPrimeirosPassos: true }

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
    destinoIbge: null,
    dataChegada: null,
    dataSaida: null,
    momento: null,
    interesses: [],
    grupos: [],
    avisos: null,
  }
}

function definicao(id: IdDaEtapa): DefinicaoDaEtapa {
  const achada = FLUXO_F01.find((etapa) => etapa.id === id)
  if (achada === undefined) throw new Error(`Etapa fora do fluxo: ${id}`)
  return achada
}

function existe(etapa: DefinicaoDaEtapa, p: Progresso): boolean {
  return etapa.quando === undefined || etapa.quando(p)
}

/** O caminho que vale para este progresso, na ordem da configuração. */
export function caminho(p: Progresso): readonly IdDaEtapa[] {
  return FLUXO_F01.filter((etapa) => existe(etapa, p)).map((etapa) => etapa.id)
}

/** A próxima etapa existente depois da atual. */
export function proximaEtapa(p: Progresso): IdDaEtapa {
  const daqui = FLUXO_F01.findIndex((etapa) => etapa.id === p.etapa)
  for (const etapa of FLUXO_F01.slice(daqui + 1)) {
    if (existe(etapa, p)) return etapa.id
  }
  return "inicio"
}

/** Conclui a etapa atual com as mudanças que ela produziu e avança. */
export function concluir(p: Progresso, mudancas: Partial<Progresso> = {}): Progresso {
  const atualizado: Progresso = { ...p, ...mudancas }
  const concluidas = atualizado.concluidas.includes(p.etapa)
    ? atualizado.concluidas
    : [...atualizado.concluidas, p.etapa]
  const comConclusao = { ...atualizado, concluidas }
  const explicita = mudancas.etapa !== undefined
  return { ...comConclusao, etapa: explicita ? atualizado.etapa : proximaEtapa(comConclusao) }
}

/** A etapa anterior que a pessoa pode rever, ou `null` se a atual não volta. */
export function etapaAnterior(p: Progresso): IdDaEtapa | null {
  if (!definicao(p.etapa).permiteVoltar) return null
  const lista = caminho(p)
  const posicao = lista.indexOf(p.etapa)
  return posicao > 0 ? (lista[posicao - 1] ?? null) : null
}

export function voltar(p: Progresso): Progresso {
  const anterior = etapaAnterior(p)
  return anterior === null ? p : { ...p, etapa: anterior }
}

/** Fração concluída da barra única de progresso, de 0 a 1. */
export function fracaoDoProgresso(p: Progresso): number | null {
  const contadas = caminho(p).filter((id) => definicao(id).noProgresso)
  const posicao = contadas.indexOf(p.etapa)
  if (posicao === -1) return null
  return (posicao + 1) / (contadas.length + 1)
}

/** Atualiza o resultado da consulta; a animação da tela é só visual. */
export function receberVerificacao(p: Progresso, resultado: Verificacao): Progresso {
  return { ...p, verificacao: resultado }
}

/** Contagem pública da cidade: abaixo do mínimo não aparece; acima, em faixas. */
export const MINIMO_PARA_EXIBIR = 10
const FAIXAS = [10, 25, 50, 100, 250, 500, 1000, 5000] as const

export function contagemPublica(total: number, minimo = MINIMO_PARA_EXIBIR): string | null {
  if (!Number.isFinite(total) || total < minimo) return null
  let faixa: number = minimo
  for (const limite of FAIXAS) if (total >= limite && limite >= minimo) faixa = limite
  return `mais de ${faixa.toLocaleString("pt-BR")}`
}

/** Validação local do CPF (dígitos verificadores), antes de qualquer consulta. */
export function cpfValido(entrada: string): boolean {
  const digitos = entrada.replace(/\D/g, "")
  if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) return false
  const numeros = [...digitos].map(Number)
  const verificador = (tamanho: number): number => {
    let soma = 0
    for (let i = 0; i < tamanho; i++) soma += (numeros[i] ?? 0) * (tamanho + 1 - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return verificador(9) === numeros[9] && verificador(10) === numeros[10]
}

export function mascararCpf(entrada: string): string {
  const d = entrada.replace(/\D/g, "").slice(0, 11)
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2")
}

export function mascararEmail(email: string): string {
  const [usuario = "", dominio = ""] = email.trim().split("@")
  return `${usuario.slice(0, 1)}***@${dominio}`
}
