import { QueryClient } from "@tanstack/react-query"
import { limparMemoriaDeAjuda, limparRascunhosDeAjudaOrfaos } from "@/src/ajuda/memoria"
import { limparRecentes } from "@/src/busca/recentes-limpeza"
import { apagarRascunhosDoDesapego } from "@/src/desapegos/rascunhosDaContaLimpeza"

export const AVISO_DE_TROCA_DE_CONTA = "bivaque:autenticacao"
export const CHAVE_DA_SESSAO = ["sessao"] as const

const CANAL_DA_SESSAO = "bivaque:sessao"
const CHAVE_DO_AVISO = "bivaque:aviso-de-sessao"
const ESCOPO_DO_SERVIDOR = /^[0-9a-f]{32}$/

let escopoAtual = ""
let escopoDeConta = false
let clienteAtivo: ClienteDeCache | null = null

export type AvisoDeSessao = Readonly<{ tipo: "entrada" | "saida"; escopo?: string }>

export type AlvoDeAviso = {
  addEventListener(tipo: string, ouvinte: EventListener): void
  removeEventListener(tipo: string, ouvinte: EventListener): void
}

export type ClienteDeCache = Pick<
  QueryClient,
  "resetQueries" | "removeQueries" | "cancelQueries" | "invalidateQueries"
>

type JanelaDeAviso = {
  BroadcastChannel?: typeof BroadcastChannel
  localStorage?: Storage
}

const canais = new WeakMap<object, BroadcastChannel>()

function alvoPadrao(): AlvoDeAviso | null {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") return null
  return window
}

function novoEscopo(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

function ehEscopoDoServidor(conta: unknown): conta is string {
  return typeof conta === "string" && ESCOPO_DO_SERVIDOR.test(conta)
}

/**
 * Escopo opaco da conta neste aparelho. A sessão lida fixa o escopo com a
 * chave que o servidor manda; sem chave válida, o escopo é sorteado só em
 * memória — nunca o da conta anterior.
 */
export function escopoDaConta(_armazenamento?: Storage | null): string {
  if (escopoAtual === "") escopoAtual = novoEscopo()
  return escopoAtual
}

/** Invalida o escopo atual; a próxima leitura já pertence a outra conta. */
export function trocarEscopoDaConta(_armazenamento?: Storage | null): void {
  escopoAtual = novoEscopo()
  escopoDeConta = false
  limparMemoriaDeAjuda()
}

function ehSessao(consulta: { queryKey: readonly unknown[] }): boolean {
  return consulta.queryKey[0] === CHAVE_DA_SESSAO[0]
}

function limparDadosDaContaAnterior(cliente: ClienteDeCache): void {
  const foraDaSessao = (consulta: { queryKey: readonly unknown[] }) => !ehSessao(consulta)
  void cliente.cancelQueries({ predicate: foraDaSessao })
  cliente.removeQueries({ predicate: foraDaSessao })
}

/**
 * Fixa o escopo com a identidade confirmada pelo servidor. Se mudou, limpa o
 * cache das consultas da conta anterior antes de devolver o novo escopo.
 */
export function fixarEscopoDaConta(
  conta: unknown,
  cliente: ClienteDeCache | null = clienteAtivo,
  contaAutenticada = false,
): string {
  const deConta = contaAutenticada || ehEscopoDoServidor(conta)
  if (!deConta && !escopoDeConta) {
    if (escopoAtual === "") escopoAtual = novoEscopo()
    limparRascunhosDeAjudaOrfaos(null)
    return escopoAtual
  }
  const novo = ehEscopoDoServidor(conta) ? conta : novoEscopo()
  if (deConta) limparMemoriaDeAjuda()
  if (novo === escopoAtual) {
    limparRascunhosDeAjudaOrfaos(deConta ? escopoAtual : null)
    return escopoAtual
  }
  escopoAtual = novo
  escopoDeConta = deConta
  limparRascunhosDeAjudaOrfaos(deConta ? escopoAtual : null)
  if (cliente !== null) limparDadosDaContaAnterior(cliente)
  return escopoAtual
}

/**
 * Devolve o cache ao estado inicial para a conta nova: as consultas ativas da
 * sessão são relidas; as demais somem, sem sobrar dado da conta anterior.
 */
export function limparCache(cliente: ClienteDeCache): void {
  trocarEscopoDaConta()
  const foraDaSessao = (consulta: { queryKey: readonly unknown[] }) => !ehSessao(consulta)
  void cliente.cancelQueries({ predicate: foraDaSessao })
  cliente.removeQueries({ predicate: foraDaSessao })
  void cliente.resetQueries({ queryKey: CHAVE_DA_SESSAO })
  cliente.removeQueries({ type: "inactive", predicate: ehSessao })
}

function lerAviso(valor: unknown): AvisoDeSessao | null {
  if (typeof valor !== "object" || valor === null) return null
  const dados = valor as { tipo?: unknown; escopo?: unknown }
  if (dados.tipo !== "entrada" && dados.tipo !== "saida") return null
  return {
    tipo: dados.tipo,
    ...(typeof dados.escopo === "string" ? { escopo: dados.escopo } : {}),
  }
}

function avisoDoEvento(evento: Event): AvisoDeSessao | null {
  const dados = evento as Event & { detail?: unknown; key?: unknown; newValue?: unknown }
  if (dados.key === CHAVE_DO_AVISO && typeof dados.newValue === "string") {
    try {
      return lerAviso(JSON.parse(dados.newValue) as unknown)
    } catch {
      return null
    }
  }
  return lerAviso(dados.detail)
}

function canalDaJanela(alvo: AlvoDeAviso): BroadcastChannel | null {
  const janela = alvo as unknown as JanelaDeAviso
  if (typeof janela.BroadcastChannel !== "function") return null
  const existente = canais.get(alvo)
  if (existente !== undefined) return existente
  const canal = new janela.BroadcastChannel(CANAL_DA_SESSAO)
  canais.set(alvo, canal)
  return canal
}

function armazenamentoDoAlvo(alvo: AlvoDeAviso): Storage | null {
  try {
    return (alvo as unknown as JanelaDeAviso).localStorage ?? null
  } catch {
    return null
  }
}

function limparAoAvisoDeSaida(armazenamento: Storage | null, escopo: string): void {
  limparRecentes(armazenamento, escopo)
  apagarRascunhosDoDesapego(escopo, armazenamento)
  if (armazenamento === null) return
  try {
    // Mesmas chaves de `perguntas/rascunho.ts`, `ajuda/rascunho.ts` e `inicio/visita.ts`: aqui não se importa a tela.
    armazenamento.removeItem(`bivaque:perguntar:${escopo}`)
    armazenamento.removeItem(`bivaque:ajuda:${escopo}`)
    armazenamento.removeItem(`bivaque:visita:${escopo}`)
  } catch {
    // Aparelho sem armazenamento: não há rascunho a apagar.
  }
}

function aplicarAvisoRemoto(
  cliente: ClienteDeCache,
  alvo: AlvoDeAviso,
  aviso: AvisoDeSessao,
): void {
  if (aviso.tipo === "saida" && aviso.escopo !== undefined) {
    limparAoAvisoDeSaida(armazenamentoDoAlvo(alvo), aviso.escopo)
  }
  limparCache(cliente)
}

function propagarAviso(alvo: AlvoDeAviso | null, aviso: AvisoDeSessao): void {
  if (alvo === null) return
  const canal = canalDaJanela(alvo)
  if (canal !== null) {
    try {
      canal.postMessage(aviso)
      return
    } catch {
      // Sem canal, o storage ainda alcança as outras abas.
    }
  }
  try {
    const armazenamento = (alvo as unknown as JanelaDeAviso).localStorage
    armazenamento?.setItem(CHAVE_DO_AVISO, JSON.stringify({ ...aviso, marca: novoEscopo() }))
  } catch {
    // Aparelho sem armazenamento: as outras abas relêem ao voltar o foco.
  }
}

/**
 * Limpa o cache do Query quando a conta muda (entrar, trocar ou sair) e relê
 * a sessão quando o foco volta à aba ou outra aba avisa a troca.
 */
export function limparCacheAoMudarConta(
  cliente: ClienteDeCache,
  alvo: AlvoDeAviso | null = alvoPadrao(),
): () => void {
  if (alvo === null) return () => {}
  clienteAtivo = cliente

  const aoMudarLocal: EventListener = (evento) => {
    const aviso = avisoDoEvento(evento)
    if (aviso?.tipo === "saida" && aviso.escopo !== undefined) {
      limparAoAvisoDeSaida(armazenamentoDoAlvo(alvo), aviso.escopo)
    }
    limparCache(cliente)
  }
  const aoArmazenamento: EventListener = (evento) => {
    const aviso = avisoDoEvento(evento)
    if (aviso !== null) aplicarAvisoRemoto(cliente, alvo, aviso)
  }
  const aoFocar: EventListener = () => {
    void cliente.invalidateQueries({ queryKey: CHAVE_DA_SESSAO })
  }
  const canal = canalDaJanela(alvo)
  const aoMensagem: EventListener = (evento) => {
    const dados = (evento as MessageEvent).data
    const aviso = lerAviso(dados)
    if (aviso !== null) aplicarAvisoRemoto(cliente, alvo, aviso)
  }

  alvo.addEventListener(AVISO_DE_TROCA_DE_CONTA, aoMudarLocal)
  alvo.addEventListener("storage", aoArmazenamento)
  alvo.addEventListener("focus", aoFocar)
  if (canal !== null) canal.addEventListener("message", aoMensagem)

  return () => {
    alvo.removeEventListener(AVISO_DE_TROCA_DE_CONTA, aoMudarLocal)
    alvo.removeEventListener("storage", aoArmazenamento)
    alvo.removeEventListener("focus", aoFocar)
    if (canal !== null) canal.removeEventListener("message", aoMensagem)
  }
}

/**
 * Quando a internet volta, relê o que falhou e está na tela. O TanStack Query só relê se viu a
 * conexão cair: com o app aberto já sem internet, "Sem conexão" ficaria até um toque.
 */
export function relerAoReconectar(
  cliente: Pick<QueryClient, "refetchQueries">,
  alvo: AlvoDeAviso | null = alvoPadrao(),
): () => void {
  if (alvo === null) return () => {}
  const aoVoltar: EventListener = () => {
    void cliente.refetchQueries(
      { type: "active", predicate: (consulta) => consulta.state.status === "error" },
      { cancelRefetch: false },
    )
  }
  alvo.addEventListener("online", aoVoltar)
  return () => alvo.removeEventListener("online", aoVoltar)
}

export function criarClienteDeQuery(): QueryClient {
  const cliente = new QueryClient()
  relerAoReconectar(cliente)
  limparCacheAoMudarConta(cliente)
  return cliente
}

export function avisarMudancaDeSessao(aviso: AvisoDeSessao = { tipo: "entrada" }): void {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return
  window.dispatchEvent(new CustomEvent(AVISO_DE_TROCA_DE_CONTA, { detail: aviso }))
  propagarAviso(alvoPadrao(), aviso)
}

/** Avisa as outras abas que a conta saiu (os recentes dela já foram apagados aqui). */
export function avisarSaidaDeConta(escopo: string): void {
  propagarAviso(alvoPadrao(), { tipo: "saida", escopo })
}
