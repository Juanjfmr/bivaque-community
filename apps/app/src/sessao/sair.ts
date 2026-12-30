import { Capacitor } from "@capacitor/core"
import { sairDaConta } from "@/lib/dados/voce"
import { apagarRascunhoDeAjuda, limparMemoriaDeAjuda } from "@/src/ajuda/rascunho"
import { limparRecentes } from "@/src/busca/recentes"
import { apagarRascunhosDoDesapego } from "@/src/desapegos/rascunhosDaConta"
import { apagarVisita } from "@/src/inicio/visita"
import { apagarRascunhoPerguntar } from "@/src/perguntas/rascunho"
import {
  avisarSaidaDeConta,
  CHAVE_DA_SESSAO,
  type ClienteDeCache,
  escopoDaConta,
  limparCache,
} from "./cache"

/** Apaga do aparelho o que era da conta e avisa as outras abas/partes do app. */
export function limparContaNoAparelho(escopo: string, cliente: ClienteDeCache): void {
  limparRecentes(undefined, escopo)
  apagarRascunhoPerguntar(escopo)
  apagarRascunhosDoDesapego(escopo)
  apagarRascunhoDeAjuda(escopo)
  apagarVisita(escopo)
  limparMemoriaDeAjuda()
  limparCache(cliente)
  avisarSaidaDeConta(escopo)
}

/**
 * Sai da conta e limpa o cache do Query no sucesso; no aparelho usa o
 * encerramento nativo. Em falha do servidor, o erro sobe e só a sessão lida é
 * invalidada (releia): a tela continua montada e ninguém vira visitante.
 */
export async function sairDaContaNoApp(cliente: ClienteDeCache): Promise<void> {
  const escopo = escopoDaConta()
  if (Capacitor.isNativePlatform()) {
    const { sairNativo } = await import("@/lib/nativo/sair")
    // `clear()` deixaria a tela montada com a conta antiga; a limpeza logo abaixo
    // também relê a sessão.
    await sairNativo({ clear: () => undefined })
    limparContaNoAparelho(escopo, cliente)
    return
  }
  try {
    await sairDaConta()
  } catch (erro) {
    void cliente.invalidateQueries({ queryKey: CHAVE_DA_SESSAO })
    throw erro
  }
  limparContaNoAparelho(escopo, cliente)
}
