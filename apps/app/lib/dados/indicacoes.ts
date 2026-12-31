import { enviar, FalhaDaApi, ler } from "../api/cliente"

export type Indicacao = Readonly<{
  id: string
  nota: string | null
  bairro: string | null
  dia: string
}>

export type MinhaIndicacao = Indicacao & Readonly<{ mostrarBairro: boolean; notaOcultada: boolean }>

/** Uma indicação da própria pessoa, com o negócio dela, para Minhas contribuições. */
export type IndicacaoDaConta = MinhaIndicacao &
  Readonly<{ negocioId: string; negocio: string; categoriaNome: string }>

export type PaginaDeIndicacoes = Readonly<{
  total: number
  situacao: "nenhuma" | "minha" | "outra-da-familia"
  podeIndicar: boolean
  podeEditar: boolean
  podeEscreverNota: boolean
  /** A pessoa chamou este negócio e ainda não disse se deu certo. */
  chamou?: boolean
  minhaIndicacao: MinhaIndicacao | null
  indicacoes: readonly Indicacao[]
  proximo: string | null
}>

export type DadosDaIndicacao = Readonly<{ nota: string | null; mostrarBairro: boolean }>
type Opcoes = { signal?: AbortSignal }

function caminho(negocioId: string) {
  return `/api/app/negocios/${encodeURIComponent(negocioId)}/indicacoes`
}

function foraDoContrato(): never {
  throw new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}

function objeto(valor: unknown): Record<string, unknown> {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) return foraDoContrato()
  return valor as Record<string, unknown>
}

function textoOpcional(valor: unknown): string | null {
  if (valor === null || typeof valor === "string") return valor
  return foraDoContrato()
}

function indicacaoDe(valor: unknown): Indicacao {
  const { id, nota, bairro, dia } = objeto(valor)
  if (
    typeof id !== "string" ||
    id === "" ||
    typeof dia !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dia)
  )
    return foraDoContrato()
  return { id, nota: textoOpcional(nota), bairro: textoOpcional(bairro), dia }
}

function minhaIndicacaoDe(valor: unknown): MinhaIndicacao {
  const { mostrarBairro, notaOcultada } = objeto(valor)
  if (typeof mostrarBairro !== "boolean" || typeof notaOcultada !== "boolean")
    return foraDoContrato()
  return { ...indicacaoDe(valor), mostrarBairro, notaOcultada }
}

export async function lerIndicacoes(
  negocioId: string,
  opcoes: Opcoes & { depois?: string } = {},
): Promise<PaginaDeIndicacoes> {
  const busca = opcoes.depois === undefined ? "" : `?depois=${encodeURIComponent(opcoes.depois)}`
  const {
    total,
    situacao,
    podeIndicar,
    podeEditar,
    podeEscreverNota,
    minhaIndicacao,
    indicacoes,
    proximo,
    chamou,
  } = await ler(caminho(negocioId) + busca, opcoes)
  if (
    typeof total !== "number" ||
    !Number.isSafeInteger(total) ||
    total < 0 ||
    (situacao !== "nenhuma" && situacao !== "minha" && situacao !== "outra-da-familia") ||
    typeof podeIndicar !== "boolean" ||
    typeof podeEditar !== "boolean" ||
    typeof podeEscreverNota !== "boolean" ||
    !Array.isArray(indicacoes) ||
    (situacao === "minha") !== (minhaIndicacao !== null)
  )
    return foraDoContrato()

  return {
    total,
    situacao,
    podeIndicar,
    podeEditar,
    podeEscreverNota,
    ...(chamou === true ? { chamou } : {}),
    minhaIndicacao: minhaIndicacao === null ? null : minhaIndicacaoDe(minhaIndicacao),
    indicacoes: indicacoes.map(indicacaoDe),
    proximo: textoOpcional(proximo),
  }
}

/** As indicações da própria sessão, da mais nova para a mais antiga. */
export async function lerMinhasIndicacoes(
  opcoes: Opcoes = {},
): Promise<readonly IndicacaoDaConta[]> {
  const { indicacoes } = await ler("/api/app/voce/indicacoes", opcoes)
  if (!Array.isArray(indicacoes)) return foraDoContrato()
  return indicacoes.map((valor) => {
    const { negocioId, negocio, categoriaNome } = objeto(valor)
    if (
      typeof negocioId !== "string" ||
      negocioId === "" ||
      typeof negocio !== "string" ||
      typeof categoriaNome !== "string"
    )
      return foraDoContrato()
    return { ...minhaIndicacaoDe(valor), negocioId, negocio, categoriaNome }
  })
}

export async function indicarNegocio(
  negocioId: string,
  dados: Partial<DadosDaIndicacao> = {},
  opcoes: Opcoes = {},
): Promise<MinhaIndicacao> {
  const resposta = await enviar("POST", caminho(negocioId), dados, opcoes)
  return minhaIndicacaoDe(resposta["indicacao"])
}

export async function editarIndicacao(
  negocioId: string,
  dados: DadosDaIndicacao,
  opcoes: Opcoes = {},
): Promise<MinhaIndicacao> {
  const resposta = await enviar("PATCH", caminho(negocioId), dados, opcoes)
  return minhaIndicacaoDe(resposta["indicacao"])
}

export async function retirarIndicacao(negocioId: string, opcoes: Opcoes = {}): Promise<void> {
  const resposta = await enviar("DELETE", caminho(negocioId), undefined, opcoes)
  if (resposta["retirada"] !== true) foraDoContrato()
}

export async function denunciarNotaDaIndicacao(
  negocioId: string,
  indicacaoId: string,
  motivo: string,
  opcoes: Opcoes = {},
): Promise<string> {
  const resposta = await enviar(
    "POST",
    `${caminho(negocioId)}/${encodeURIComponent(indicacaoId)}/denuncia`,
    { motivo },
    opcoes,
  )
  const { id } = objeto(resposta["denuncia"])
  if (typeof id !== "string" || id === "") return foraDoContrato()
  return id
}

function caminhoDaChamada(negocioId: string) {
  return `/api/app/negocios/${encodeURIComponent(negocioId)}/chamada`
}

/** A pessoa tocou em chamar: fica guardado só o último negócio, para perguntar se deu certo. */
export async function registrarChamada(negocioId: string): Promise<void> {
  await enviar("POST", caminhoDaChamada(negocioId))
}

/** "Não deu": a chamada é esquecida. O negócio não fica sabendo. */
export async function esquecerChamada(negocioId: string): Promise<void> {
  await enviar("DELETE", caminhoDaChamada(negocioId))
}
