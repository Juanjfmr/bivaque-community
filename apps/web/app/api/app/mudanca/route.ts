import { MudancaPatchSchema } from "@bivaque/contracts/mudanca"
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js"
import type { NextRequest, NextResponse } from "next/server"
import type { Database } from "supabase/database.generated"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
} from "../../../../lib/app-api/rota-do-app"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Cliente = SupabaseClient<Database>

type EstadoDaMudanca = Readonly<{
  mes: string | null
  feitos: string[]
  dispensados: string[]
}>

/**
 * O mês aceito vai de 1 ano atrás a 2 anos à frente, contado no fuso de
 * Brasília, como a função do banco.
 */
function mesNaJanela(mes: string, agora: Date = new Date()): boolean {
  const achado = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(mes)
  if (achado === null) return false
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(agora)
  const ano = Number(partes.find((parte) => parte.type === "year")?.value)
  const mesAtual = Number(partes.find((parte) => parte.type === "month")?.value)
  if (!Number.isFinite(ano) || !Number.isFinite(mesAtual)) return false
  const atual = ano * 12 + mesAtual
  const alvo = Number(achado[2]) * 12 + Number(achado[1])
  return alvo >= atual - 12 && alvo <= atual + 24
}

function mesDaChegada(arrivalDate: string | null): string | null {
  if (arrivalDate === null) return null
  const achado = /^(\d{4})-(\d{2})-\d{2}$/.exec(arrivalDate)
  return achado === null ? null : `${achado[2]}/${achado[1]}`
}

/**
 * O plano gravado da sessão (RLS garante a linha do dono) ou, sem plano
 * gravado, o mês da data de chegada declarada na entrada quando cair na janela
 * aceita. Ler nunca grava.
 */
async function lerEstado(client: Cliente, userId: string): Promise<EstadoDaMudanca> {
  const { data, error } = await client
    .from("moving_plans")
    .select("month,done,dismissed")
    .eq("profile_id", userId)
    .maybeSingle()
  if (error) throw error
  if (data !== null) {
    return { mes: data.month, feitos: data.done, dispensados: data.dismissed }
  }
  const chegada = await client
    .from("member_entry_moments")
    .select("arrival_date")
    .eq("user_id", userId)
    .maybeSingle()
  if (chegada.error) throw chegada.error
  const herdado = mesDaChegada(chegada.data?.arrival_date ?? null)
  return {
    mes: herdado !== null && mesNaJanela(herdado) ? herdado : null,
    feitos: [],
    dispensados: [],
  }
}

type RpcNullavel = (
  funcao: "moving_plan_set_month",
  args: { p_month: string | null },
) => PromiseLike<{
  error: PostgrestError | null
}>

function respostaDoErro(request: NextRequest, error: PostgrestError): NextResponse {
  if (error.code === "22023") return responder(request, { erro: "dados-invalidos" }, 400)
  if (error.code === "54000") return responder(request, { erro: "limite" }, 429)
  if (error.code === "28000") {
    return responder(request, { autenticado: false, erro: "sessao-expirada" }, 401)
  }
  if (error.code === "42501") {
    return responder(
      request,
      { erro: "conta-vetada", mensagem: "Sua conta não pode gravar agora." },
      403,
    )
  }
  return responder(request, { erro: "escrita-indisponivel" }, 503)
}

/** GET /api/app/mudanca devolve { mes, feitos, dispensados } da sessão. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  try {
    const estado = await lerEstado(auth.sessao.cliente, auth.sessao.usuario.id)
    return responder(request, estado, 200)
  } catch {
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

/**
 * PATCH estrito: { mes: "MM/AAAA" | null } ou { passo, estado }. Trocar o mês
 * e mudar um passo são operações separadas no banco e nunca vão no mesmo corpo.
 * A resposta é o estado relido do servidor.
 */
export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const lido = await lerCorpoJson(request)
  if (!lido.ok) {
    return responder(
      request,
      { erro: lido.status === 413 ? "grande-demais" : "corpo-invalido" },
      lido.status,
    )
  }
  const analisado = MudancaPatchSchema.safeParse(lido.corpo)
  if (!analisado.success) return responder(request, { erro: "dados-invalidos" }, 400)
  const dados = analisado.data
  const client = auth.sessao.cliente
  const userId = auth.sessao.usuario.id
  try {
    if ("mes" in dados) {
      if (dados.mes !== null && !mesNaJanela(dados.mes)) {
        return responder(request, { erro: "dados-invalidos" }, 400)
      }
      const rpc = client.rpc.bind(client) as unknown as RpcNullavel
      const { error } = await rpc("moving_plan_set_month", { p_month: dados.mes })
      if (error) return respostaDoErro(request, error)
    } else {
      const { error } = await client.rpc("moving_plan_set_step", {
        p_step: dados.passo,
        p_state: dados.estado,
      })
      if (error) return respostaDoErro(request, error)
    }
    const estado = await lerEstado(client, userId)
    return responder(request, estado, 200)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
