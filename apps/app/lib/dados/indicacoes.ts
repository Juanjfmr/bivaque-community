import { enviar, FalhaDaApi, ler } from "../api/cliente"

/**
 * V1-004 — indicar um profissional da cidade, com o consentimento dele.
 *
 * Quem indica nunca lê o que indicou: a lista devolve só "aguardando confirmação" (id e
 * categoria). O link da confirmação volta uma única vez, na criação. O profissional abre o
 * link sem conta (prévia, com o telefone mascarado) e só o POST decide: recusar vale sem sessão;
 * ACEITAR exige sessão de outra conta e o número inteiro confirmado. O pedido de assumir ou
 * remover uma ficha responde igual com ou sem dono.
 */

type Corpo = Record<string, unknown>

function foraDoContrato(): never {
  throw new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}
function registro(valor: unknown): Corpo {
  if (valor === null || typeof valor !== "object" || Array.isArray(valor)) foraDoContrato()
  return valor as Corpo
}
function texto(corpo: Corpo, chave: string): string {
  const valor = corpo[chave]
  if (typeof valor !== "string" || valor.trim() === "") foraDoContrato()
  return valor
}
function lista(corpo: Corpo, chave: string): unknown[] {
  const valor = corpo[chave]
  if (!Array.isArray(valor)) foraDoContrato()
  return valor
}

export type CategoriaDoProfissional = Readonly<{ id: string; nome: string }>
export type IndicacaoPendente = Readonly<{ id: string; categoria: string; categoriaNome: string }>
export type MinhasIndicacoes = Readonly<{
  pendentes: readonly IndicacaoPendente[]
  categorias: readonly CategoriaDoProfissional[]
}>
export type DadosDaIndicacao = Readonly<{ nome: string; telefone: string; categoria: string }>
export type IndicacaoCriada = Readonly<{ id: string; caminho: string }>
export type PreviaDaIndicacao = Readonly<{
  nome: string
  categoria: string
  categoriaNome: string
  cidade: string
  /** Ex.: "(92) 9****-0001". O número inteiro nunca vem na prévia. */
  telefoneMascarado: string
}>
export type DecisaoDaIndicacao = "aceita" | "recusada"
export type TipoDoPedidoDeFicha = "assumir" | "remover"

export async function lerMinhasIndicacoes(
  opcoes: { signal?: AbortSignal } = {},
): Promise<MinhasIndicacoes> {
  const corpo = await ler("/api/app/indicacoes-profissionais", opcoes)
  return {
    pendentes: lista(corpo, "pendentes").map((valor) => {
      const linha = registro(valor)
      return {
        id: texto(linha, "id"),
        categoria: texto(linha, "categoria"),
        categoriaNome: texto(linha, "categoriaNome"),
      }
    }),
    categorias: lista(corpo, "categorias").map((valor) => {
      const linha = registro(valor)
      return { id: texto(linha, "id"), nome: texto(linha, "nome") }
    }),
  }
}

/** Cria a indicação. O caminho do link só existe nesta resposta. */
export async function indicarProfissional(
  dados: DadosDaIndicacao,
  opcoes: { signal?: AbortSignal } = {},
): Promise<IndicacaoCriada> {
  const corpo = registro(
    (await enviar("POST", "/api/app/indicacoes-profissionais", dados, opcoes))["indicacao"],
  )
  const caminho = texto(corpo, "caminho")
  // O link sempre aponta para a entrada do app; qualquer outro destino é resposta fora do contrato.
  if (!caminho.startsWith("/app/entrar?indicacao=")) foraDoContrato()
  return { id: texto(corpo, "id"), caminho }
}

export async function retirarIndicacao(
  id: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<void> {
  const corpo = await enviar(
    "DELETE",
    `/api/app/indicacoes-profissionais/minhas/${encodeURIComponent(id)}`,
    undefined,
    opcoes,
  )
  if (corpo["retirada"] !== id) foraDoContrato()
}

/** A prévia do link, aberta pelo profissional. Só lê: não decide nada. */
export async function lerIndicacaoDoLink(
  token: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<PreviaDaIndicacao> {
  const corpo = registro(
    (await ler(`/api/app/indicacoes-profissionais/${encodeURIComponent(token)}`, opcoes))[
      "indicacao"
    ],
  )
  return {
    nome: texto(corpo, "nome"),
    categoria: texto(corpo, "categoria"),
    categoriaNome: texto(corpo, "categoriaNome"),
    cidade: texto(corpo, "cidade"),
    telefoneMascarado: texto(corpo, "telefoneMascarado"),
  }
}

/**
 * A decisão do profissional. Recusar vale sem sessão; aceitar exige sessão e manda o telefone
 * confirmado (o que ele digitar vale mais que o indicado). Sem sessão, aceitar volta 401
 * (`FalhaDaApi` com `codigo: "sem-sessao"`): a tela leva a pessoa a entrar com o e-mail.
 */
export async function decidirIndicacao(
  token: string,
  decisao: "aceitar" | "recusar",
  telefone: string | null = null,
  opcoes: { signal?: AbortSignal } = {},
): Promise<DecisaoDaIndicacao> {
  const corpo = await enviar(
    "POST",
    `/api/app/indicacoes-profissionais/${encodeURIComponent(token)}`,
    decisao === "aceitar" ? { decisao, telefone: telefone ?? "" } : { decisao },
    opcoes,
  )
  const resultado = corpo["decisao"]
  if (resultado !== "aceita" && resultado !== "recusada") foraDoContrato()
  return resultado
}

/** "Retirar minha ficha": só a conta que aceitou. 404 igual para qualquer outra pessoa. */
export async function retirarMinhaFicha(
  negocioId: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<void> {
  const corpo = await enviar(
    "POST",
    `/api/app/negocios/${encodeURIComponent(negocioId)}/retirar`,
    undefined,
    opcoes,
  )
  if (corpo["retirada"] !== negocioId) foraDoContrato()
}

/** "É seu negócio? Assumir ou remover": a resposta é a mesma com ou sem dono. */
export async function pedirParaAssumirOuRemover(
  negocioId: string,
  dados: { tipo: TipoDoPedidoDeFicha; contato: string; mensagem: string },
  opcoes: { signal?: AbortSignal } = {},
): Promise<void> {
  const corpo = await enviar(
    "POST",
    `/api/app/negocios/${encodeURIComponent(negocioId)}/assumir`,
    {
      tipo: dados.tipo,
      ...(dados.contato.trim() === "" ? {} : { contato: dados.contato.trim() }),
      ...(dados.mensagem.trim() === "" ? {} : { mensagem: dados.mensagem.trim() }),
    },
    opcoes,
  )
  if (corpo["recebido"] !== true) foraDoContrato()
}
