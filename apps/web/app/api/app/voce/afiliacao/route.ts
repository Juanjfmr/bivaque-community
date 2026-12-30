import type { SupabaseClient } from "@supabase/supabase-js"
import type { NextRequest, NextResponse } from "next/server"
import type { Database } from "supabase/database.generated"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
} from "../../../../../lib/app-api/rota-do-app"
import { isArmedForceId, validateOm } from "../../../../../lib/profile/affiliation"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Cliente = SupabaseClient<Database>
type Campo = "armed_force" | "om"
type Linha = Readonly<{ field: string; value: string; is_visible: boolean }>

export type AfiliacaoDaPessoa = Readonly<{
  armedForce: string | null
  om: string | null
  armedForceVisible: boolean
  omVisible: boolean
}>

/**
 * Força Armada e OM no app (F10 / RUN-170, decisão do dono de 25/12/2026:
 * "Duas chaves, no perfil").
 *
 * A pessoa declara a Força e a OM e decide, em duas chaves independentes, se
 * cada campo aparece no próprio perfil. As chaves nascem desligadas; omitir a
 * visibilidade no PUT nunca liga nada (preserva o estado atual da linha, ou
 * false quando ela ainda não existe). Ligado, o campo pode aparecer SOMENTE no
 * perfil (GET /api/app/membros/[id]), pela RPC `profile_affiliations_for` —
 * nunca em lista, pergunta, resposta ou anúncio.
 *
 * A posse é do banco: as linhas são lidas e escritas pelo cliente da SESSÃO, e
 * a policy `profile_affiliations_select_own`/`_insert_self`/`_update_self`/
 * `_delete_self` só deixa o dono. Nenhum filtro desta camada escolhe dono — o
 * `user_id` gravado é `auth.sessao.usuario.id`, nunca um id do corpo.
 *
 * A regra de valor é a compartilhada (`lib/profile/affiliation.ts`, a mesma da
 * tela web): enum fechado de três forças, OM de até 80 com varredura de CPF e
 * CEP, e limpar o campo apaga a linha.
 */
function lerAfiliacao(linhas: readonly Linha[]): AfiliacaoDaPessoa {
  const afiliacao: {
    armedForce: string | null
    om: string | null
    armedForceVisible: boolean
    omVisible: boolean
  } = {
    armedForce: null,
    om: null,
    armedForceVisible: false,
    omVisible: false,
  }
  for (const linha of linhas) {
    if (linha.field === "armed_force" && isArmedForceId(linha.value)) {
      afiliacao.armedForce = linha.value
      afiliacao.armedForceVisible = linha.is_visible === true
    } else if (linha.field === "om") {
      afiliacao.om = linha.value
      afiliacao.omVisible = linha.is_visible === true
    }
  }
  return afiliacao
}

async function linhasDaSessao(client: Cliente): Promise<readonly Linha[]> {
  const { data, error } = await client.from("profile_affiliations").select("field,value,is_visible")
  if (error) throw error
  return data
}

async function afiliacaoDaSessao(client: Cliente): Promise<AfiliacaoDaPessoa> {
  return lerAfiliacao(await linhasDaSessao(client))
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  try {
    return responder(request, { afiliacao: await afiliacaoDaSessao(auth.sessao.cliente) }, 200)
  } catch {
    return responder(request, { erro: "afiliacao-indisponivel" }, 503)
  }
}

/** Código do banco → copy recuperável. O texto do Postgres nunca sai daqui. */
function respostaDaFalha(request: NextRequest, codigo: string): NextResponse {
  console.error("afiliacao: falha na escrita", { codigo })
  if (codigo === "23514")
    return responder(
      request,
      { erro: "dados-invalidos", mensagem: "Confira a Força Armada e a unidade informadas." },
      400,
    )
  if (codigo === "42501")
    return responder(
      request,
      { erro: "sessao-expirada", mensagem: "Sua sessão expirou. Entre novamente para continuar." },
      401,
    )
  return responder(request, { erro: "afiliacao-indisponivel" }, 503)
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)

  const lido = await lerCorpoJson(request)
  if (!lido.ok) return responder(request, { erro: "corpo-invalido" }, 400)
  const corpo = lido.corpo
  const chavesPermitidas = new Set(["armedForce", "om", "armedForceVisible", "omVisible"])
  const chaves = Object.keys(corpo)
  if (chaves.length === 0 || chaves.some((chave) => !chavesPermitidas.has(chave)))
    return responder(request, { erro: "corpo-invalido" }, 400)

  const forca = corpo["armedForce"]
  const om = corpo["om"]
  const temForca = Object.hasOwn(corpo, "armedForce")
  const temOm = Object.hasOwn(corpo, "om")
  if (forca !== undefined && forca !== null && typeof forca !== "string")
    return responder(request, { erro: "corpo-invalido" }, 400)
  if (om !== undefined && om !== null && typeof om !== "string")
    return responder(request, { erro: "corpo-invalido" }, 400)

  const temForcaVisible = Object.hasOwn(corpo, "armedForceVisible")
  const forcaVisible = corpo["armedForceVisible"]
  if (temForcaVisible && typeof forcaVisible !== "boolean")
    return responder(request, { erro: "corpo-invalido" }, 400)
  const temOmVisible = Object.hasOwn(corpo, "omVisible")
  const omVisible = corpo["omVisible"]
  if (temOmVisible && typeof omVisible !== "boolean")
    return responder(request, { erro: "corpo-invalido" }, 400)

  const escolhida = typeof forca === "string" ? forca : ""
  if (escolhida !== "" && !isArmedForceId(escolhida))
    return responder(
      request,
      { erro: "dados-invalidos", mensagem: "Escolha a Força Armada na lista." },
      400,
    )
  if (typeof om === "string") {
    const problema = validateOm(om)
    if (problema !== null)
      return responder(request, { erro: "dados-invalidos", mensagem: problema }, 400)
  }

  const userId = auth.sessao.usuario.id
  const client = auth.sessao.cliente
  const agora = new Date().toISOString()

  let atuais: readonly Linha[]
  try {
    atuais = await linhasDaSessao(client)
  } catch {
    return responder(request, { erro: "afiliacao-indisponivel" }, 503)
  }
  const porCampo = new Map(atuais.map((linha) => [linha.field, linha]))

  const linhas: Database["public"]["Tables"]["profile_affiliations"]["Insert"][] = []
  const apagar: Campo[] = []
  if (temForca) {
    if (escolhida === "") {
      apagar.push("armed_force")
    } else {
      linhas.push({
        user_id: userId,
        field: "armed_force",
        value: escolhida,
        is_visible: temForcaVisible
          ? (forcaVisible as boolean)
          : (porCampo.get("armed_force")?.is_visible ?? false),
        updated_at: agora,
      })
    }
  } else if (temForcaVisible) {
    const atual = porCampo.get("armed_force")
    if (forcaVisible === true) {
      if (atual === undefined || !isArmedForceId(atual.value))
        return responder(
          request,
          { erro: "dados-invalidos", mensagem: "Informe a Força Armada antes de exibi-la." },
          400,
        )
      linhas.push({
        user_id: userId,
        field: "armed_force",
        value: atual.value,
        is_visible: true,
        updated_at: agora,
      })
    } else if (atual !== undefined && isArmedForceId(atual.value)) {
      linhas.push({
        user_id: userId,
        field: "armed_force",
        value: atual.value,
        is_visible: false,
        updated_at: agora,
      })
    }
  }

  const textoOm = typeof om === "string" ? om.trim() : ""
  if (temOm) {
    if (textoOm === "") {
      apagar.push("om")
    } else {
      linhas.push({
        user_id: userId,
        field: "om",
        value: textoOm,
        is_visible: temOmVisible
          ? (omVisible as boolean)
          : (porCampo.get("om")?.is_visible ?? false),
        updated_at: agora,
      })
    }
  } else if (temOmVisible) {
    const atual = porCampo.get("om")
    if (omVisible === true) {
      if (atual === undefined)
        return responder(
          request,
          { erro: "dados-invalidos", mensagem: "Informe a unidade antes de exibi-la." },
          400,
        )
      linhas.push({
        user_id: userId,
        field: "om",
        value: atual.value,
        is_visible: true,
        updated_at: agora,
      })
    } else if (atual !== undefined) {
      linhas.push({
        user_id: userId,
        field: "om",
        value: atual.value,
        is_visible: false,
        updated_at: agora,
      })
    }
  }

  try {
    if (linhas.length > 0) {
      const { error } = await client
        .from("profile_affiliations")
        .upsert(linhas, { onConflict: "user_id,field" })
      if (error) return respostaDaFalha(request, error.code)
    }
    if (apagar.length > 0) {
      const { error } = await client
        .from("profile_affiliations")
        .delete()
        .eq("user_id", userId)
        .in("field", apagar)
      if (error) return respostaDaFalha(request, error.code)
    }
    return responder(request, { afiliacao: await afiliacaoDaSessao(client) }, 200)
  } catch (erro) {
    const codigo =
      typeof erro === "object" && erro !== null && "code" in erro
        ? String((erro as { code?: unknown }).code)
        : "desconhecido"
    return respostaDaFalha(request, codigo)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
