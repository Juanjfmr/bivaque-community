import { Capacitor } from "@capacitor/core"
import type { ClienteDeCache } from "@/src/sessao/cache"
import { limparContaNoAparelho } from "@/src/sessao/sair"
import { limparRascunhosDoPerfil } from "./rascunho-perfil"

/** Depois da exclusão registrada: limpa rascunhos, recentes, cache e, no aparelho, o cofre. */
export async function limparAparelhoDepoisDaExclusao(
  escopo: string,
  cliente: ClienteDeCache,
): Promise<void> {
  limparRascunhosDoPerfil()
  limparContaNoAparelho(escopo, cliente)
  if (!Capacitor.isNativePlatform()) return
  const { apagarRenovacao, apagarPkce } = await import("@/lib/nativo/cofre")
  await Promise.allSettled([apagarRenovacao(), apagarPkce()])
}
