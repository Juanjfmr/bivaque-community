import { scrubReportReason } from "@bivaque/domain"
import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
} from "../../../../../../lib/app-api/rota-do-app"
import { ehUuid } from "../../../eventos/_comum"
import { EXPLICACAO_DO_RELATO_MAX, rotuloDaCategoria } from "./_categorias"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Contexto = { params: Promise<{ id: string }> }

// V1-005 — relato privado sobre um negócio, na ficha.
//
// O relato é uma linha de `reports` (alvo `provider_profile`, com a categoria): nada de tabela
// paralela. A gravação usa o cliente da SESSÃO sob RLS, sem `service_role`, e quem decide tudo
// que importa é o gatilho do banco: veto de conta antes de qualquer limite, negócio visível,
// dono não relata a própria ficha, categoria válida, teto diário e uma única denúncia aberta por
// família (titular e familiar contam como um). Esta rota só traduz o resultado.
//
// Sem oráculo: negócio inexistente e negócio que a pessoa não vê dão o mesmo 404; a duplicata da
// família dá o mesmo 409 da duplicata da própria pessoa, sem dizer quem relatou; a resposta de
// sucesso devolve só o id do relato, nunca contagem, prazo de revisão ou estado do negócio. A
// pessoa só lê o próprio relato. Conduta e assédio não exigem conversa ou pedido anterior.

const MENSAGEM_CATEGORIA = "Escolha o assunto do relato."
const MENSAGEM_TEXTO = `A explicação passa de ${EXPLICACAO_DO_RELATO_MAX} caracteres. Encurte e tente de novo.`

export async function POST(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const lido = await lerCorpoJson(request)
  if (!lido.ok) return responder(request, { erro: "dados-invalidos" }, 400)
  const categoria = lido.corpo["categoria"]
  const rotulo = rotuloDaCategoria(categoria)
  if (typeof categoria !== "string" || rotulo === null) {
    return responder(request, { erro: "dados-invalidos", mensagem: MENSAGEM_CATEGORIA }, 400)
  }
  const bruto = lido.corpo["explicacao"] ?? ""
  if (typeof bruto !== "string") return responder(request, { erro: "dados-invalidos" }, 400)
  const explicacao = bruto.trim()
  if (explicacao.length > EXPLICACAO_DO_RELATO_MAX) {
    return responder(request, { erro: "dados-invalidos", mensagem: MENSAGEM_TEXTO }, 400)
  }
  // "<Assunto>: <explicação>", o mesmo formato das denúncias; o CPF digitado é redigido aqui e
  // de novo no gatilho do banco.
  const motivo = scrubReportReason(explicacao === "" ? rotulo : `${rotulo}: ${explicacao}`)

  try {
    // Só o alvo, a categoria e o texto: o autor é a sessão (o gatilho o reafirma).
    const { data, error } = await auth.sessao.cliente
      .from("reports")
      .insert({
        target_type: "provider_profile",
        target_id: id,
        category: categoria,
        reason: motivo,
      })
      .select("id")
      .single()
    if (error) {
      if (error.code === "P0002") return responder(request, { erro: "negocio-nao-encontrado" }, 404)
      if (error.code === "23505") {
        // A mesma resposta para o relato repetido da própria pessoa e para o de alguém da família.
        return responder(
          request,
          {
            erro: "ja-relatado",
            mensagem:
              "Já recebemos um relato sobre este negócio da sua conta ou da sua família. Ele segue em análise.",
          },
          409,
        )
      }
      if (error.code === "54000") {
        return responder(
          request,
          {
            erro: "limite",
            mensagem: "Sua conta ou sua família já enviou o máximo de relatos hoje.",
          },
          429,
        )
      }
      if (error.code === "22023") {
        return responder(request, { erro: "dados-invalidos", mensagem: MENSAGEM_CATEGORIA }, 400)
      }
      if (error.code === "42501") {
        // Conta suspensa ou com exclusão pedida é outro caso que "não é de uma cidade": a RPC
        // de autoverificação separa os dois, como nas notas.
        const pode = await auth.sessao.cliente.rpc("can_account_write_content")
        if (pode.error) throw pode.error
        return responder(
          request,
          {
            erro: "recusado",
            mensagem:
              pode.data === false
                ? "Sua conta não pode enviar relatos agora."
                : "Só quem é de uma cidade do Bivaque pode enviar relatos.",
          },
          403,
        )
      }
      if (error.message.toLowerCase().includes("own content")) {
        return responder(
          request,
          { erro: "proprio-negocio", mensagem: "Você não pode relatar o seu próprio negócio." },
          403,
        )
      }
      throw error
    }
    return responder(request, { relato: { id: String((data as { id: string }).id) } }, 201)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
