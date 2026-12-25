import type { NextRequest, NextResponse } from "next/server"
import {
  clienteDeServicoOuNulo,
  exigirSessao,
  opcoesDoApp,
  responder,
} from "../../../../../lib/app-api/rota-do-app"
import { log } from "../../../../../lib/logger"
import {
  type DocumentSituation,
  readDocumentStatus,
} from "../../../../../lib/onboarding/document-status"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Vínculo, nível e cidade são lidos com o cliente do usuário sob RLS.
// Só a consulta opcional do documento usa service_role, com o id da
// sessão autenticada. A resposta traz apenas a situação do documento.

const STATUS_VALIDOS = ["pending", "verified", "rejected", "temporary_error"] as const
type Status = (typeof STATUS_VALIDOS)[number]

type LinhaDoStatus = Readonly<{
  status: string
  checked_at: string | null
  updated_at: string | null
}>

function statusValido(valor: unknown): Status | null {
  return typeof valor === "string" && (STATUS_VALIDOS as readonly string[]).includes(valor)
    ? (valor as Status)
    : null
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const sessao = await exigirSessao(request)
  if (!sessao.ok) return sessao.resposta

  const cliente = sessao.sessao.cliente
  const userId = sessao.sessao.usuario.id

  const [verificacao, nivel, cidade] = await Promise.all([
    cliente.rpc("my_verification_status"),
    cliente.rpc("my_access_level"),
    cliente
      .from("locality_memberships")
      .select("locality_id")
      .eq("user_id", userId)
      .limit(1)
      .maybeSingle(),
  ])

  if (verificacao.error || cidade.error || nivel.error || ![0, 1, 2].includes(nivel.data)) {
    log.error("entry verification read failed", {
      error: verificacao.error?.message ?? cidade.error?.message ?? nivel.error?.message,
      userId,
    })
    return responder(request, { autenticado: true, erro: "leitura-indisponivel" }, 503)
  }

  const linha = (verificacao.data as LinhaDoStatus[] | null)?.[0] ?? null

  // Quem já tem cidade vê a situação real do documento na Verificação; a
  // jornada de entrada (sem cidade) mantém a dispensa após o vínculo verificado.
  let documento: DocumentSituation | undefined
  if (cidade.data !== null || linha?.status !== "verified") {
    const servico = clienteDeServicoOuNulo()
    try {
      if (servico) {
        documento = (await readDocumentStatus(servico, userId, { requireReader: true })).situation
      }
    } catch {
      // A situação segue desconhecida. A sessão continua disponível.
    }
    if (documento === undefined) {
      log.error("entry verification document status read failed", { userId })
    }
  }

  return responder(
    request,
    {
      autenticado: true,
      nivel: nivel.data,
      status: linha === null ? null : statusValido(linha.status),
      checkedAt: linha?.checked_at ?? null,
      updatedAt: linha?.updated_at ?? null,
      membroDaCidade: cidade.data !== null,
      ...(documento === undefined ? {} : { documento }),
    },
    200,
    sessao.sessao.cabecalhos,
  )
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
