import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
} from "../../../../lib/app-api/rota-do-app"
import { normalizarCep } from "../../../../lib/geo/cep"
import { geocodificarCep } from "../../../../lib/geo/geocodificador"
import { consumirConsulta } from "../../../../lib/geo/limite"
import { log } from "../../../../lib/logger"
import { normalizarBairro } from "../../../../lib/profile/bairro"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** Sem acento e sem caixa: a fonte e o catálogo não escrevem o nome igual. */
function chave(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * "Preencher pelo CEP": o CEP vira o nome do bairro, e só isso.
 *
 * Só para quem tem conta. O CEP vem no corpo (nunca na URL), vai ao serviço que
 * o perfil e o anúncio já usam (BrasilAPI) sem nada da pessoa junto e é
 * esquecido: não entra no perfil, no cache nem em log. A reserva do Google fica
 * desligada, porque ela só devolve posição.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)

  const lido = await lerCorpoJson(request)
  const bruto = lido.ok ? lido.corpo["cep"] : undefined
  const cep = typeof bruto === "string" ? normalizarCep(bruto) : null
  if (cep === null) return responder(request, { erro: "dados-invalidos" }, 400)

  const userId = auth.sessao.usuario.id
  const vinculo = await auth.sessao.cliente
    .from("locality_memberships")
    .select("localities(city_name,state_code)")
    .eq("user_id", userId)
    .eq("kind", "current")
    .limit(1)
    .maybeSingle()
  if (vinculo.error) {
    log.error("cep: city read failed", { code: vinculo.error.code })
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
  const cidade = vinculo.data?.localities
  if (!cidade) return responder(request, { erro: "sem-cidade" }, 403)

  const limite = consumirConsulta(userId)
  if (!limite.liberado) {
    const segundos = Math.max(1, Math.ceil(limite.esperarMs / 1000))
    return responder(request, { erro: "limite-de-consultas" }, 429, {
      "retry-after": String(segundos),
    })
  }

  const achado = await geocodificarCep(cep, { chaveGoogle: "" })
  if (achado.estado === "indisponivel") {
    return responder(request, { erro: "geocodificador-indisponivel" }, 503)
  }
  if (achado.estado === "nao-encontrado" || achado.endereco.cidade === null) {
    return responder(request, { estado: "nao-encontrado" }, 200)
  }
  const { cidade: cidadeDoCep, uf = null, bairro } = achado.endereco
  if (
    chave(cidadeDoCep) !== chave(cidade.city_name) ||
    (uf !== null && uf.toUpperCase() !== cidade.state_code)
  ) {
    return responder(
      request,
      { estado: "outra-cidade", cidade: cidadeDoCep, uf, esperada: cidade.city_name },
      200,
    )
  }
  const nome = normalizarBairro(bairro)
  // Cidade de CEP único: a fonte conhece o CEP e não diz o bairro.
  return responder(
    request,
    nome === null ? { estado: "sem-bairro" } : { estado: "achado", bairro: nome },
    200,
  )
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
