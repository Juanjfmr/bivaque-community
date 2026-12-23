import type { QueryClient } from "@tanstack/react-query"
import { sairDaConta } from "@/lib/dados/voce"
import { avisarMudancaDeSessao } from "./cache"

/** Sai da conta e limpa o cache do Query, mesmo se o servidor falhar. */
export async function sairDaContaNoApp(cliente: Pick<QueryClient, "clear">): Promise<void> {
  try {
    await sairDaConta()
  } finally {
    cliente.clear()
    avisarMudancaDeSessao()
  }
}
