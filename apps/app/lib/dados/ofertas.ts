import { enviar, FalhaDaApi, ler } from "../api/cliente"

/** O que um negócio da cidade avisou que tem hoje. Nunca traz telefone. */
export type OfertaDeHoje = Readonly<{
  id: string
  negocio: string
  nome: string
  bairro: string | null
  texto: string
  preco: string | null
  minha: boolean
}>

/** A última do próprio negócio; fora do ar, serve para repetir com um toque. */
export type MinhaOferta = Readonly<{ texto: string; preco: string | null; noAr: boolean }>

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
  return typeof valor === "string" && valor !== "" ? valor : foraDoContrato()
}
const textoOuNulo = (valor: unknown) => (typeof valor === "string" && valor !== "" ? valor : null)

export async function lerOfertasDeHoje(
  opcoes: { signal?: AbortSignal } = {},
): Promise<readonly OfertaDeHoje[]> {
  const { ofertas } = await ler("/api/app/inicio/hoje", opcoes)
  if (!Array.isArray(ofertas)) foraDoContrato()
  return ofertas.map((valor) => {
    const corpo = registro(valor)
    return {
      id: texto(corpo, "id"),
      negocio: texto(corpo, "negocio"),
      nome: texto(corpo, "nome"),
      bairro: textoOuNulo(corpo["bairro"]),
      texto: texto(corpo, "texto"),
      preco: textoOuNulo(corpo["preco"]),
      minha: corpo["minha"] === true,
    }
  })
}

function minhaOfertaDe(resposta: Corpo): MinhaOferta | null {
  if (resposta["oferta"] === null) return null
  const corpo = registro(resposta["oferta"])
  return {
    texto: texto(corpo, "texto"),
    preco: textoOuNulo(corpo["preco"]),
    noAr: corpo["noAr"] === true,
  }
}

const MINHA = "/api/app/negocio/hoje"

export async function lerMinhaOferta(
  opcoes: { signal?: AbortSignal } = {},
): Promise<MinhaOferta | null> {
  return minhaOfertaDe(await ler(MINHA, opcoes))
}

export async function publicarOferta(oferta: {
  texto: string
  preco: string
}): Promise<MinhaOferta | null> {
  return minhaOfertaDe(await enviar("PUT", MINHA, oferta))
}

export async function retirarOferta(): Promise<MinhaOferta | null> {
  return minhaOfertaDe(await enviar("DELETE", MINHA))
}
