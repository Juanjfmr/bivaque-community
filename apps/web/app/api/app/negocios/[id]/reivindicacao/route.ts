import type { NextRequest, NextResponse } from "next/server"
import {
  chaveDeLimite,
  ipConfiavel,
  limitadorConfigurado,
} from "../../../../../../lib/app-api/entrada-limite"
import { ehNivelDoisNecessario, respostaNivelDois } from "../../../../../../lib/app-api/nivel-dois"
import {
  clienteDeServicoOuNulo,
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
  respostaIndisponivel,
} from "../../../../../../lib/app-api/rota-do-app"
import { ehUuid } from "../../../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Contexto = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id } = await params
  if (
    !ehUuid(id) ||
    !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")
  ) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const lido = await lerCorpoJson(request, 4096)
  if (!lido.ok) return responder(request, { erro: "dados-invalidos" }, lido.status)
  const { tipo, contato, mensagem } = lido.corpo
  if (
    (tipo !== "assumir" && tipo !== "remover") ||
    typeof contato !== "string" ||
    contato.trim().length < 3 ||
    contato.trim().length > 200 ||
    [...contato].some((caractere) => {
      const codigo = caractere.charCodeAt(0)
      return codigo < 32 || codigo === 127
    }) ||
    (mensagem !== undefined && (typeof mensagem !== "string" || mensagem.trim().length > 1000))
  ) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const servico = clienteDeServicoOuNulo()
  if (!servico || !limitadorConfigurado()) return respostaIndisponivel(request)
  try {
    const ip = ipConfiavel(request.headers)
    const limite = await servico.rpc("cold_start_claim_attempt", {
      p_key_hash: chaveDeLimite("ip", ip ?? "sem-ip"),
    })
    if (limite.error || typeof limite.data !== "boolean") return respostaIndisponivel(request)
    if (!limite.data) return responder(request, { erro: "limite" }, 429)

    // A RPC recebe somente a identidade da sessão e verifica visibilidade e veto
    // na mesma transação da gravação, inclusive em concorrência com remoção.
    const { error } = await servico.rpc("submit_provider_claim_or_removal", {
      p_user_id: auth.sessao.usuario.id,
      p_provider_id: id,
      p_action: tipo === "assumir" ? "claim" : "remove",
      p_requester_contact: contato.trim(),
      // Os tipos gerados pelo Supabase declaram o argumento `text` como string;
      // sem mensagem, o texto vazio é o "sem nota" da fila do operador.
      p_note: typeof mensagem === "string" ? mensagem.trim() : "",
    })
    if (ehNivelDoisNecessario(error)) return respostaNivelDois(request)
    if (error) return respostaIndisponivel(request)
    return responder(request, { recebido: true }, 202)
  } catch {
    return respostaIndisponivel(request)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
