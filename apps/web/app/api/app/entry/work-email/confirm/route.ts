import type { NextRequest, NextResponse } from "next/server"
import { limitadorConfigurado } from "../../../../../../lib/app-api/entrada-limite"
import {
  clienteDeServicoOuNulo,
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
  respostaIndisponivel,
} from "../../../../../../lib/app-api/rota-do-app"
import { hashCodigo } from "../../../../../../lib/onboarding/email-funcional"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export async function POST(request: NextRequest): Promise<NextResponse> {
  const sessao = await exigirSessao(request)
  if (!sessao.ok) return sessao.resposta
  const porta = conferirEscrita(request, sessao.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  if (!limitadorConfigurado()) return respostaIndisponivel(request)
  const corpo = await lerCorpoJson(request, 4096)
  if (!corpo.ok) return responder(request, { erro: "corpo-invalido" }, corpo.status)
  const codigo = corpo.corpo["codigo"]
  const invalido = () =>
    responder(
      request,
      { erro: "codigo-invalido", motivo: "Código inválido ou vencido. Peça outro." },
      400,
    )
  if (typeof codigo !== "string" || !/^[0-9]{6}$/.test(codigo)) return invalido()
  const cliente = clienteDeServicoOuNulo()
  if (!cliente) return respostaIndisponivel(request)
  const userId = sessao.sessao.usuario.id
  const { data, error } = await cliente.rpc("work_email_confirm", {
    p_user_id: userId,
    p_code_hash: hashCodigo(userId, codigo),
  })
  if (error) return respostaIndisponivel(request)
  if (data === "invalid") return invalido()
  if (data !== "confirmed") return respostaIndisponivel(request)
  return responder(request, { confirmado: true, nivel: 2 }, 200)
}
export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
