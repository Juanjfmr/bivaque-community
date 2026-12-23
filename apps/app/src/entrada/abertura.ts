import { requisitar } from "@/lib/api/cliente"

const CABECALHOS_DO_APP: Readonly<Record<string, string>> = {
  "content-type": "application/json",
  "x-bivaque-app": "bivaque-spa",
}

export type Resposta = Readonly<{ status: number; corpo: Record<string, unknown> }>

export class FalhaDaEntrada extends Error {
  readonly codigo: string
  readonly status: number

  constructor(codigo: string, status: number) {
    super(`entrada: ${codigo} (${status})`)
    this.codigo = codigo
    this.status = status
  }
}

/** Uma chamada crua: devolve status e corpo, sem decidir o que é erro. */
export async function pedir(
  caminho: string,
  init: Readonly<{ metodo?: "GET" | "POST" | "PUT" | "DELETE"; corpo?: unknown }> = {},
): Promise<Resposta> {
  let resposta: Response
  try {
    resposta = await requisitar(`/api/app/entry/${caminho}`, {
      method: init.metodo ?? "GET",
      credentials: "include",
      headers: CABECALHOS_DO_APP,
      ...(init.corpo === undefined ? {} : { body: JSON.stringify(init.corpo) }),
    })
  } catch {
    throw new FalhaDaEntrada("rede", 0)
  }
  const corpo = (await resposta.json().catch(() => ({}))) as Record<string, unknown>
  return { status: resposta.status, corpo }
}

export function texto(corpo: Record<string, unknown>, chave: string): string | null {
  const valor = corpo[chave]
  return typeof valor === "string" ? valor : null
}

export type RespostaDeProgresso = Readonly<{
  autenticado: boolean
  via?: string
  provedor?: "google" | "apple" | "email"
  /** `false` no retorno do provedor sem aceite. */
  aceite?: boolean
  /** Identidade opaca da conta (hash do id no servidor), só para separar cache no aparelho. */
  conta?: string
  progresso?: unknown
}>

export async function lerProgresso(): Promise<RespostaDeProgresso> {
  const { status, corpo } = await pedir("progress")
  if (status === 401) return { autenticado: false }
  if (status !== 200) {
    throw new FalhaDaEntrada(texto(corpo, "erro") ?? "progresso-indisponivel", status)
  }
  const provedor = corpo["provedor"]
  return {
    autenticado: corpo["autenticado"] === true,
    ...(typeof corpo["via"] === "string" ? { via: corpo["via"] } : {}),
    ...(provedor === "google" || provedor === "apple" || provedor === "email" ? { provedor } : {}),
    ...(typeof corpo["aceite"] === "boolean" ? { aceite: corpo["aceite"] } : {}),
    ...(typeof corpo["conta"] === "string" ? { conta: corpo["conta"] } : {}),
    progresso: corpo["progresso"],
  }
}

export type StatusDaVerificacao = Readonly<{
  status: string | null
  membroDaCidade: boolean
  documento?: "none" | "in_review" | "needs_replacement" | "approved"
  /** Nível de acesso da conta: 0 sem verificação, 1 CPF, 2 documento. */
  nivel?: 0 | 1 | 2
}>

export async function lerVerificacao(): Promise<StatusDaVerificacao> {
  const { status: codigo, corpo } = await pedir("verification")
  if (codigo === 401) throw new FalhaDaEntrada("sem-sessao", 401)
  if (codigo !== 200) {
    throw new FalhaDaEntrada(texto(corpo, "erro") ?? "verificacao-indisponivel", codigo)
  }
  const status = corpo["status"]
  const nivel = corpo["nivel"]
  const documento = corpo["documento"]
  return {
    status: typeof status === "string" ? status : null,
    membroDaCidade: corpo["membroDaCidade"] === true,
    ...(documento === "none" ||
    documento === "in_review" ||
    documento === "needs_replacement" ||
    documento === "approved"
      ? { documento }
      : {}),
    ...(nivel === 0 || nivel === 1 || nivel === 2 ? { nivel } : {}),
  }
}
