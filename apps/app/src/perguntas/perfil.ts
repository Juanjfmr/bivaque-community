import { useQuery } from "@tanstack/react-query"
import { lerPerfilDeMembro } from "@/lib/dados/perfil"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { escopoDaConta } from "@/src/sessao/cache"
import { destinoDeVoltaDaPergunta, origemInterna } from "./filtros"
import type { Navegar, Rotador } from "./navegacao"

/** O perfil de outra pessoa (F10), aberto pelo nome de quem perguntou ou respondeu. */

export function caminhoDaPergunta(id: string): string {
  return caminhoComParametros("pergunta", { id }) ?? "/comunidade"
}

export async function abrirPerfil({
  navegar,
  id,
  origem,
}: {
  navegar: Navegar
  id: string
  origem: string
}): Promise<void> {
  if (id === "") return
  const caminho = caminhoComParametros("perfil", { id })
  if (caminho === null) return
  await navegar({ href: caminho, state: () => ({ origem }) })
}

function ehPergunta(origem: unknown): origem is string {
  return typeof origem === "string" && /^\/pergunta\/[^/?#]+$/.test(origem)
}

/** Volta à pergunta ou à lista de onde o nome foi tocado; aberto pela URL, vai à Comunidade. */
export async function voltarDoPerfil(router: Rotador, origem: unknown): Promise<void> {
  const daqui = ehPergunta(origem) || origemInterna(origem)
  if (daqui && (router.history.canGoBack === undefined || router.history.canGoBack())) {
    router.history.back()
    return
  }
  await router.navigate({
    href: ehPergunta(origem) ? origem : destinoDeVoltaDaPergunta(origem),
    replace: true,
  })
}

export function chaveDoPerfilDeMembro(escopo: string, id: string) {
  return ["perfil-de-membro", escopo, id] as const
}

/**
 * Sem sobra em memória: Força e OM saem do cache junto com a tela, e abrir de
 * novo sempre pergunta ao servidor o que ainda pode ser visto.
 */
export function usePerfilDeMembro(id: string) {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDoPerfilDeMembro(escopo, id),
    queryFn: ({ signal }) => lerPerfilDeMembro(id, { signal }),
    enabled: id !== "",
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
}
