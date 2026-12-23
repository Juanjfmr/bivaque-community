import { sairDaConta } from "@/lib/dados/voce"
import { type ClienteDeCache, limparCache } from "./cache"

/**
 * Sai da conta e limpa o cache do Query, mesmo se o servidor falhar. O erro
 * sobe para quem chamou e a sessão é relida: se a pessoa continua autenticada,
 * a tela segue com a conta, nunca com um visitante presumido.
 */
export async function sairDaContaNoApp(cliente: ClienteDeCache): Promise<void> {
  try {
    await sairDaConta()
  } finally {
    limparCache(cliente)
  }
}
