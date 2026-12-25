import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../../lib/app-api/rota-do-app"
import { log } from "../../../../../lib/logger"
import { isArmedForceId } from "../../../../../lib/profile/affiliation"
import { callProfileBioRpc } from "../../../../../lib/profile/profile-bio-rpcs"
import { callProfileRpc } from "../../../../../lib/profile-rpcs"
import { ehUuid } from "../../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Context = { params: Promise<{ id: string }> }

/**
 * O perfil de outra pessoa no app (F10), pela mesma leitura da web antiga
 * (`profile/[userId]/page.tsx`): visibilidade por `member_profile_opens`, que lê
 * o `auth.uid()` da sessão e fecha o perfil também com bloqueio em qualquer
 * sentido ou alvo suspenso (o próprio dono continua vendo o seu),
 * nome sob a RLS da sessão, bio por `get_profile_bio`, publicações e eventos
 * pelas RPCs com viewer explícito. O viewer nunca vem do corpo — a RPC recusa
 * quem tentar (anti-spoofing).
 *
 * Alvo invisível é 404, nunca 403: um 403 confirmaria que a pessoa existe. O
 * 404 é o mesmo em todos os motivos, sem dizer que houve bloqueio ou suspensão.
 *
 * O corpo é identidade, atividade e, desde a decisão do dono de 25/12/2026
 * ("Duas chaves, no perfil"), a Força/OM que o próprio dono ligou para exibir.
 * A afiliação vem SOMENTE da RPC `profile_affiliations_for`, pelo cliente da
 * sessão (sem `service_role`): ela já exige leitor de nível 2, mesma cidade,
 * bloqueios nos dois sentidos, suspensão e exclusão de conta pedida, e devolve
 * só o campo ligado. Em nenhuma lista, pergunta, resposta ou anúncio esses
 * dados aparecem.
 *
 * `cidade` é a que leitor e alvo têm em comum (`member_profile_shared_city`),
 * nunca outra cidade do alvo. `contaConfirmada` é só sim ou não
 * (`member_profile_is_confirmed`): nível, método, posto e contadores ficam fora.
 */
export async function GET(request: NextRequest, { params }: Context): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "membro-nao-encontrado" }, 404)
  const viewer = auth.sessao.usuario.id
  try {
    const client = auth.sessao.cliente
    const visivel = await client.rpc("member_profile_opens", { p_target_user_id: id })
    if (visivel.error) throw visivel.error
    if (visivel.data !== true) {
      return responder(request, { erro: "membro-nao-encontrado" }, 404)
    }

    const [perfil, bio, publicacoes, eventos, afiliacoes, cidade, confirmada] = await Promise.all([
      client.from("profiles").select("display_name").eq("user_id", id).maybeSingle(),
      callProfileBioRpc(client, "get_profile_bio", { p_user_id: id }),
      callProfileRpc(client, "profile_posts_for", {
        p_target_user_id: id,
        p_viewer_user_id: viewer,
      }),
      callProfileRpc(client, "profile_events_for", {
        p_target_user_id: id,
        p_viewer_user_id: viewer,
      }),
      client.rpc("profile_affiliations_for", { p_target_user_id: id }),
      client.rpc("member_profile_shared_city", { p_target_user_id: id }),
      client.rpc("member_profile_is_confirmed", { p_target_user_id: id }),
    ])
    if (perfil.error) throw perfil.error
    if (bio.error) throw bio.error
    if (publicacoes.error) throw publicacoes.error
    if (eventos.error) throw eventos.error
    if (afiliacoes.error) throw afiliacoes.error
    if (cidade.error) throw cidade.error
    if (confirmada.error) throw confirmada.error

    const afiliacao: { armedForce: string | null; om: string | null } = {
      armedForce: null,
      om: null,
    }
    for (const linha of afiliacoes.data ?? []) {
      if (linha.field === "armed_force" && isArmedForceId(linha.value))
        afiliacao.armedForce = linha.value
      else if (linha.field === "om") afiliacao.om = linha.value
    }

    return responder(
      request,
      {
        membro: {
          id,
          nome: perfil.data?.display_name ?? "",
          bio: bio.data ?? "",
          cidade: cidade.data ?? "",
          contaConfirmada: confirmada.data === true,
          publicacoes: (publicacoes.data ?? []).map((linha) => ({
            id: linha.id,
            texto: linha.content ?? "",
            criadaEm: linha.created_at,
          })),
          eventos: (eventos.data ?? []).map((linha) => ({
            id: linha.id,
            titulo: linha.title,
            comecaEm: linha.starts_at,
          })),
          afiliacao,
        },
      },
      200,
    )
  } catch (error) {
    log.error("app membros: profile read failed", {
      error: error instanceof Error ? error.message : "unknown",
      userId: viewer,
    })
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
