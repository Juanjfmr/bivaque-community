import { type EstadoDoPasso, MES_DA_MUDANCA, PASSO_DA_MUDANCA } from "@bivaque/contracts/mudanca"
import { enviar, FalhaDaApi, ler } from "../api/cliente"

/**
 * A porta da Minha Mudança (F12): fala só com `/api/app/mudanca`.
 *
 * O estado mora no servidor (o mesmo nas duas telas). Resposta fora do contrato
 * sobe como falha de serviço, nunca vira estado vazio: "sem plano ainda" e "o
 * servidor respondeu torto" são telas diferentes.
 */

export type EstadoDaMudanca = Readonly<{
  /** Mês previsto da chegada, `MM/AAAA`, ou `null` quando não informado. */
  mes: string | null
  feitos: readonly string[]
  dispensados: readonly string[]
}>

type Corpo = Record<string, unknown>

function foraDoContrato(): FalhaDaApi {
  return new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}

function listaDePassos(valor: unknown): readonly string[] {
  if (!Array.isArray(valor)) throw foraDoContrato()
  const passos: string[] = []
  for (const item of valor) {
    if (typeof item !== "string" || !PASSO_DA_MUDANCA.test(item)) throw foraDoContrato()
    passos.push(item)
  }
  return passos
}

function lerEstado(corpo: Corpo): EstadoDaMudanca {
  const mes = corpo["mes"]
  if (mes !== null && (typeof mes !== "string" || !MES_DA_MUDANCA.test(mes))) throw foraDoContrato()
  return {
    mes,
    feitos: listaDePassos(corpo["feitos"]),
    dispensados: listaDePassos(corpo["dispensados"]),
  }
}

export async function lerMudanca(opcoes: { signal?: AbortSignal } = {}): Promise<EstadoDaMudanca> {
  return lerEstado(await ler("/api/app/mudanca", opcoes))
}

/** Troca (ou tira, com `null`) o mês previsto. Operação separada dos passos. */
export async function salvarMes(mes: string | null): Promise<EstadoDaMudanca> {
  return lerEstado(await enviar("PATCH", "/api/app/mudanca", { mes }))
}

/** Marca, desmarca, dispensa ou restaura um passo. */
export async function salvarPasso(passo: string, estado: EstadoDoPasso): Promise<EstadoDaMudanca> {
  return lerEstado(await enviar("PATCH", "/api/app/mudanca", { passo, estado }))
}
