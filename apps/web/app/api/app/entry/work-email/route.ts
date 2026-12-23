import type { NextRequest, NextResponse } from "next/server"
import { ipConfiavel, limitadorConfigurado } from "../../../../../lib/app-api/entrada-limite"
import {
  clienteDeServicoOuNulo,
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
  respostaIndisponivel,
} from "../../../../../lib/app-api/rota-do-app"
import {
  emailFuncional,
  enviarEmail,
  gerarCodigo,
  hashCodigo,
  hashEmail,
  hashIp,
} from "../../../../../lib/onboarding/email-funcional"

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
  const validado = emailFuncional(corpo.corpo["email"])
  if (!validado) return responder(request, { erro: "email-invalido" }, 400)
  if (!validado.aceito)
    return responder(
      request,
      {
        erro: "dominio-nao-aceito",
        motivo: "Use um e-mail da Força, terminado em fab.mil.br, eb.mil.br ou marinha.mil.br.",
      },
      400,
    )
  const cliente = clienteDeServicoOuNulo()
  if (!cliente) return respostaIndisponivel(request)
  const userId = sessao.sessao.usuario.id
  const codigo = gerarCodigo()
  const codigoHash = hashCodigo(userId, codigo)
  const ip = ipConfiavel(request.headers)
  const { data, error } = await cliente.rpc("work_email_begin", {
    p_user_id: userId,
    p_email_hash: hashEmail(validado.email),
    p_code_hash: codigoHash,
    ...(ip ? { p_ip_hash: hashIp(ip) } : {}),
  })
  if (error) {
    if (error.code === "22023") {
      const erros: Record<string, string> = {
        "not eligible": "nao-elegivel",
        "family account": "conta-familiar",
        "already confirmed": "ja-confirmado",
      }
      const erro = erros[error.message]
      if (erro) return responder(request, { erro }, 409)
    }
    return respostaIndisponivel(request)
  }
  const resultado = data?.[0]
  if (!resultado) return respostaIndisponivel(request)
  if (resultado.wait_seconds > 0)
    return responder(request, { erro: "limite", reenviarEm: resultado.wait_seconds }, 429, {
      "retry-after": String(resultado.wait_seconds),
    })
  if (!(await enviarEmail(validado.email, codigo, resultado.address_taken))) {
    await cliente.rpc("work_email_discard", { p_user_id: userId, p_code_hash: codigoHash })
    return respostaIndisponivel(request)
  }
  return responder(request, { enviado: true, reenviarEm: 60 }, 200)
}
export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
