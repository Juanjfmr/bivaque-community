import { enviar, FalhaDaApi } from "../api/cliente"
import { fotoParaEnvio } from "./foto"

export { lerMeusAnuncios } from "./mercado"

export type DadosDaPergunta = Readonly<{
  titulo: string
  assunto: string
  /** Id da lista fechada (TOPICOS_DAS_PERGUNTAS); "" é "sem escolha" — vale a régua do texto. */
  topico: string
}>
export type DadosDoDesapego = Readonly<{
  chave: string
  titulo: string
  bairro: string
  preco: string
  descricao: string
  categoria: string
  condicao: string
  /** RUN-175: opcional; com CEP a coordenada é sempre aproximada. */
  cep?: string
  /**
   * Desapego de Mudança (V1-005): o mês previsto, `MM/AAAA`. Presente, o CEP vira obrigatório e a
   * escolha exato/aproximado vale. Nunca há dia.
   */
  mesDaMudanca?: string
  /** Só na Mudança: o anunciante publica o endereço (exata) ou só a região (aproximada). */
  localizacaoPublica?: "exata" | "aproximada"
  /** Só na Mudança e só na escolha exata; na aproximada o servidor o descarta. */
  endereco?: string
  /** Observação de retirada, até 120 caracteres; vazio fica "a combinar". */
  retirada?: string
  /** Último dia de disponibilidade, `AAAA-MM-DD`; vazio fica "a combinar". */
  disponivelAte?: string
  /** Chave da forma de pagamento; vazio fica "a combinar" e doação ignora. */
  pagamento?: string
  /** Data URLs locais, na ordem da galeria: a primeira é a capa. */
  fotos: readonly string[]
}>

function idGravado(corpo: Record<string, unknown>, campo: string): string {
  const valor = corpo[campo]
  if (
    typeof valor === "object" &&
    valor !== null &&
    "id" in valor &&
    typeof valor.id === "string" &&
    valor.id !== ""
  )
    return valor.id
  throw new FalhaDaApi("indisponivel", 0)
}

export async function publicarPergunta(
  dados: DadosDaPergunta,
  opcoes: { signal?: AbortSignal } = {},
) {
  return idGravado(await enviar("POST", "/api/app/perguntas", dados, opcoes), "pergunta")
}

export async function publicarDesapego(
  dados: DadosDoDesapego,
  opcoes: { signal?: AbortSignal } = {},
): Promise<{ id: string; jaExistia: boolean }> {
  const corpo = await enviar(
    "POST",
    "/api/app/mercado",
    {
      ...dados,
      preco: dados.preco.replace(".", ","),
      fotos: dados.fotos.map(fotoParaEnvio),
    },
    opcoes,
  )
  return { id: idGravado(corpo, "anuncio"), jaExistia: corpo["jaExistia"] === true }
}
