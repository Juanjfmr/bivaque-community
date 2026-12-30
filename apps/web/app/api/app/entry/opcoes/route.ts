import type { NextRequest, NextResponse } from "next/server"
import { VALOR_DO_CABECALHO_DO_APP } from "../../../../../lib/app-api/contrato"
import {
  chaveDeLimite,
  ipConfiavel,
  limitadorConfigurado,
} from "../../../../../lib/app-api/entrada-limite"
import { avaliarModoNativo } from "../../../../../lib/app-api/modo-nativo"
import {
  clienteDeServicoOuNulo,
  conferirPorta,
  opcoesDoApp,
  responder,
  respostaIndisponivel,
} from "../../../../../lib/app-api/rota-do-app"
import {
  CHAVE_GLOBAL_DA_CONTAGEM,
  LIMITE_DA_CONTAGEM,
  PEDIDOS_COM_CONTAGEM,
} from "../../../../../lib/providers/contagem-do-visitante"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Quantos negócios da cidade atendem ao pedido, antes da conta (F01 R10).
 *
 * Pública e sem sessão: a resposta é só `{ total }`. O limite por IP e o global
 * são contados no banco, na mesma função que conta; se ela não responde, a rota
 * fecha (503) e a tela segue sem o número.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const modo = avaliarModoNativo(request)
  if ("recusa" in modo) return responder(request, { erro: "origem-recusada" }, modo.recusa)
  const porta = conferirPorta(request, modo.nativo ? "bearer" : "cookie")
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  if (request.headers.get("x-bivaque-app") !== VALOR_DO_CABECALHO_DO_APP) {
    return responder(request, { erro: "cabecalho-ausente" }, 403)
  }

  const busca = new URL(request.url).searchParams
  const cidade = busca.get("cidade") ?? ""
  const pedido = busca.get("pedido") ?? ""
  if (!/^\d{7}$/.test(cidade) || !PEDIDOS_COM_CONTAGEM.includes(pedido)) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }

  if (!limitadorConfigurado()) return respostaIndisponivel(request)
  const servico = clienteDeServicoOuNulo()
  if (servico === null) return respostaIndisponivel(request)

  try {
    const { data, error } = await servico.rpc("count_businesses_for_visitor", {
      p_ibge_code: cidade,
      p_need: pedido,
      p_ip_hash: chaveDeLimite("ip", ipConfiavel(request.headers) ?? "sem-ip"),
      p_ip_max: LIMITE_DA_CONTAGEM.ipMax,
      p_ip_window_seconds: LIMITE_DA_CONTAGEM.ipJanelaSegundos,
      p_global_hash: chaveDeLimite("global", CHAVE_GLOBAL_DA_CONTAGEM),
      p_global_max: LIMITE_DA_CONTAGEM.globalMax,
      p_global_window_seconds: LIMITE_DA_CONTAGEM.globalJanelaSegundos,
    })
    if (error) return respostaIndisponivel(request)
    // O tipo gerado não diz que nulo é limite atingido.
    if (data === null) return responder(request, { erro: "limite" }, 429)
    if (typeof data !== "number") return respostaIndisponivel(request)
    return responder(request, { total: data }, 200)
  } catch {
    return respostaIndisponivel(request)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
