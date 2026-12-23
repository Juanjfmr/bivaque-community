import { setTimeout as esperar } from "node:timers/promises"
import { ehNivelDoisNecessario, respostaNivelDois } from "../../../../../lib/app-api/nivel-dois"
import {
  conferirEscrita,
  exigirSessao,
  opcoesDoApp,
  responder,
  respostaIndisponivel,
} from "../../../../../lib/app-api/rota-do-app"
import {
  camposDaSugestao,
  MAX_FOTO_DA_SUGESTAO,
  TAMANHO_PAGINA_SUGESTOES,
} from "../../../../../lib/providers/sugestoes-negocio"
import {
  apagarFotoDaSugestao,
  guardarFotoDaSugestao,
} from "../../../../../lib/storage/foto-da-sugestao"
import { ehUuid } from "../../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_CORPO = MAX_FOTO_DA_SUGESTAO + 16 * 1024
const TEMPO_MINIMO_ENVIO_MS = 250

async function lerFormulario(request: Request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data;")) {
    return { ok: false, status: 400 } as const
  }
  const leitor = request.body?.getReader()
  if (!leitor) return { ok: false, status: 400 } as const
  const partes: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await leitor.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_CORPO) {
        void leitor.cancel().catch(() => {})
        return { ok: false, status: 413 } as const
      }
      partes.push(value)
    }
    const corpo = Buffer.concat(partes, total)
    const formulario = await new Response(corpo, { headers: request.headers }).formData()
    return { ok: true, formulario } as const
  } catch {
    return { ok: false, status: 400 } as const
  } finally {
    leitor.releaseLock()
  }
}

export async function GET(request: Request) {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const depois = new URL(request.url).searchParams.get("depois")
  if (depois !== null && !ehUuid(depois))
    return responder(request, { erro: "dados-invalidos" }, 400)
  try {
    const { data, error } = await auth.sessao.cliente.rpc(
      "read_my_provider_suggestions",
      depois === null ? {} : { p_after: depois },
    )
    if (error || !data) return respostaIndisponivel(request)
    const sugestoes = data.slice(0, TAMANHO_PAGINA_SUGESTOES).map((linha) => ({
      id: linha.id,
      nome: linha.display_name,
      categoria: linha.category,
      bairro: linha.neighborhood,
      criadaEm: linha.created_at,
      situacao: linha.reviewed ? "analisada" : "recebida",
    }))
    return responder(
      request,
      {
        sugestoes,
        proximo: data.length > TAMANHO_PAGINA_SUGESTOES ? (sugestoes.at(-1)?.id ?? null) : null,
      },
      200,
    )
  } catch {
    return respostaIndisponivel(request)
  }
}

function falhaDeEnvio(request: Request, error: { code: string }) {
  if (ehNivelDoisNecessario(error)) return respostaNivelDois(request)
  if (error.code === "42501") return responder(request, { erro: "recusado" }, 403)
  if (error.code === "54000") return responder(request, { erro: "limite" }, 429)
  if (error.code === "22023" || error.code === "23514")
    return responder(request, { erro: "dados-invalidos" }, 400)
  return respostaIndisponivel(request)
}

export async function POST(request: Request) {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)

  const lido = await lerFormulario(request)
  if (!lido.ok) return responder(request, { erro: "dados-invalidos" }, lido.status)
  const form = lido.formulario
  const cidadeId = form.get("cidadeId")
  const foto = form.get("foto")
  if (
    typeof cidadeId !== "string" ||
    !ehUuid(cidadeId) ||
    (foto !== null && !(foto instanceof File))
  ) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const validacao = camposDaSugestao(form)
  if (!validacao.ok) {
    return responder(
      request,
      { erro: "dados-invalidos", campo: validacao.campo, mensagem: validacao.mensagem },
      400,
    )
  }

  const { cliente, usuario } = auth.sessao
  const inicio = performance.now()
  try {
    let fotoId: string | undefined
    if (foto !== null) {
      const { error } = await cliente.rpc("check_provider_suggestion_submission", {
        p_locality_id: cidadeId,
        p_has_photo: true,
      })
      if (error) return falhaDeEnvio(request, error)

      // A sessão e a foto já foram validadas. O módulo de armazenamento só grava o objeto privado.
      const salva = await guardarFotoDaSugestao(usuario.id, foto)
      if (!salva.ok) {
        return salva.motivo === "invalida"
          ? responder(request, { erro: "foto-invalida" }, 400)
          : respostaIndisponivel(request)
      }
      fotoId = salva.id
    }

    const { data, error } = await cliente.rpc("submit_provider_suggestion", {
      p_locality_id: cidadeId,
      ...validacao.campos,
      ...(fotoId === undefined ? {} : { p_photo_id: fotoId }),
    })
    if (error) {
      if (
        fotoId !== undefined &&
        (error.code === "54000" || error.code === "42501" || error.code === "22023")
      ) {
        await apagarFotoDaSugestao(fotoId)
      }
      return falhaDeEnvio(request, error)
    }
    if (!data) return respostaIndisponivel(request)
    return responder(request, { id: data, situacao: "recebida" }, 202)
  } catch {
    return respostaIndisponivel(request)
  } finally {
    const restante = TEMPO_MINIMO_ENVIO_MS - (performance.now() - inicio)
    if (restante > 0) await esperar(restante)
  }
}

export function OPTIONS(request: Request) {
  return opcoesDoApp(request)
}
