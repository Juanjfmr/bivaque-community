import { type ComponentType, createElement, type ReactNode, use } from "react"
import { conectadoAgora } from "@/src/sessao/rede"

export class ErroSemConexao extends Error {
  constructor() {
    super("Sem conexão")
    this.name = "ErroSemConexao"
  }
}

export function ehErroSemConexao(erro: unknown): boolean {
  return erro instanceof ErroSemConexao
}

/** Os mesmos formatos de erro de import dinâmico que o TanStack Router reconhece. */
export function ehFalhaDeModulo(erro: unknown): boolean {
  if (typeof erro !== "object" || erro === null) return false
  const mensagem = (erro as { message?: unknown }).message
  return (
    typeof mensagem === "string" &&
    (mensagem.startsWith("Failed to fetch dynamically imported module") ||
      mensagem.startsWith("error loading dynamically imported module") ||
      mensagem.startsWith("Importing a module script failed"))
  )
}

export type DecisaoDaFalhaDaRota = "sem-conexao" | "recarregar" | "erro"

export function decidirFalhaDaRota(
  erro: unknown,
  conectado: boolean,
  jaRecarregou: boolean,
): DecisaoDaFalhaDaRota {
  if (!conectado) return "sem-conexao"
  if (ehFalhaDeModulo(erro) && !jaRecarregou) return "recarregar"
  return "erro"
}

type Componente = ComponentType<Record<string, unknown>>

type ComponentePreguicoso = ((props: Record<string, never>) => ReactNode) & {
  preload: () => Promise<void>
}

function chaveDaRecarga(mensagem: string): string {
  return `tanstack_router_reload:${mensagem}`
}

function jaRecarregou(chave: string): boolean {
  try {
    return sessionStorage.getItem(chave) !== null
  } catch {
    return true
  }
}

function marcarRecarga(chave: string): boolean {
  try {
    sessionStorage.setItem(chave, "1")
    return true
  } catch {
    return false
  }
}

/**
 * Rota sob demanda com a mesma recarga de versão do TanStack Router, exceto
 * sem internet: aí o pedaço não recarrega o documento e o erro sobe para a
 * tela mostrar "Sem conexão" com "Tentar de novo".
 */
export function componenteDaRota<T extends object>(
  importar: () => Promise<T>,
  exportName: string,
): ComponentePreguicoso {
  let componente: Componente | null = null
  let pendente: Promise<void> | null = null
  let falha: unknown = null

  const carregar = (): Promise<void> => {
    if (componente !== null) return Promise.resolve()
    falha = null
    if (pendente === null) {
      pendente = importar()
        .then((modulo) => {
          const exportado = (modulo as Record<string, unknown>)[exportName]
          if (typeof exportado !== "function") {
            falha = new Error(`A rota não exportou ${String(exportName)}`)
            return
          }
          componente = exportado as Componente
        })
        .catch((erro: unknown) => {
          falha = erro
        })
        .finally(() => {
          if (falha !== null) pendente = null
        })
    }
    return pendente
  }

  const CarregandoRota = (props: Record<string, unknown>): ReactNode => {
    if (falha !== null) {
      const erro = falha
      falha = null
      pendente = null
      const chave = chaveDaRecarga(erro instanceof Error ? erro.message : String(erro))
      const podeRecarregar =
        typeof window !== "undefined" &&
        typeof sessionStorage !== "undefined" &&
        typeof window.location?.reload === "function"
      const decisao = decidirFalhaDaRota(
        erro,
        conectadoAgora(),
        !podeRecarregar || jaRecarregou(chave),
      )
      if (decisao === "sem-conexao") throw new ErroSemConexao()
      if (decisao === "recarregar") {
        if (!marcarRecarga(chave)) throw erro
        window.location.reload()
        throw new Promise<void>(() => {})
      }
      throw erro
    }
    if (componente === null) use(carregar())
    if (componente === null) throw falha ?? new Error("A rota não carregou.")
    return createElement(componente, props)
  }

  const preguicoso = CarregandoRota as unknown as ComponentePreguicoso
  preguicoso.preload = carregar
  return preguicoso
}
