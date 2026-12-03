import {
  chaveDeLimite,
  ipConfiavel,
  limitadorConfigurado,
} from "../../../../lib/app-api/entrada-limite"
import { clienteDeServicoOuNulo } from "../../../../lib/app-api/rota-do-app"

/** O token do link: 32 bytes em hexadecimal, o formato que o banco confere pelo digest. */
export const TOKEN_DA_INDICACAO = /^[0-9a-fA-F]{64}$/

export type EscopoDoLimite = "link" | "assumir"

// Teto por IP e por janela. O link é público (quem abre ainda não tem conta); o pedido de
// assumir ou remover é de membro, mas o IP também limita: o teto da pessoa é do banco.
const LIMITES: Readonly<Record<EscopoDoLimite, { max: number; janela: number }>> = {
  link: { max: 30, janela: 600 },
  assumir: { max: 10, janela: 3600 },
}

/**
 * Consome uma chamada do IP no escopo. A chave sai daqui já como HMAC (o banco nunca vê o IP) e
 * o limitador FALHA FECHADO: sem segredo em produção, sem cliente de serviço ou com o banco fora,
 * a rota responde 503, nunca "liberado". Sem IP confiável (desenvolvimento local) vale a chave
 * única "sem-ip", como no limitador da sessão nativa.
 *
 * V1-004 autoriza `service_role` somente para consumir `indicacao_limite_ip`: a função é só dele
 * (a tabela de contagem não tem grant para ninguém).
 */
export async function consumirLimiteDeIp(
  request: Request,
  escopo: EscopoDoLimite,
): Promise<"liberado" | "estourou" | "indisponivel"> {
  if (!limitadorConfigurado()) return "indisponivel"
  const servico = clienteDeServicoOuNulo()
  if (servico === null) return "indisponivel"
  try {
    const { max, janela } = LIMITES[escopo]
    const { data, error } = await servico.rpc("indicacao_limite_ip", {
      p_scope: escopo,
      p_key_hash: chaveDeLimite("ip", ipConfiavel(request.headers) ?? "sem-ip"),
      p_max: max,
      p_window_seconds: janela,
    })
    if (error || typeof data !== "boolean") return "indisponivel"
    return data ? "liberado" : "estourou"
  } catch {
    return "indisponivel"
  }
}
