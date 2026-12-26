import { FalhaDaApi, ler } from "../api/cliente"

/** O que mudou desde a última visita (`/api/app/inicio/novidades`). */
export type NovidadesDaVisita = Readonly<{
  pergunta: Readonly<{
    id: string
    resposta: string
    titulo: string
    motivo: "minha" | "seguida" | "cidade"
    autor: string
  }> | null
  desapego: Readonly<{
    id: string
    titulo: string
    precoCentavos: number | null
    bairro: string | null
    perto: boolean
    foto: string | null
  }> | null
}>

type Corpo = Record<string, unknown>

function foraDoContrato(): never {
  throw new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}

function itemOuNulo(corpo: Corpo, chave: string): Corpo | null {
  const valor = corpo[chave]
  if (valor === null) return null
  if (typeof valor !== "object" || Array.isArray(valor)) foraDoContrato()
  return valor as Corpo
}

function texto(corpo: Corpo, chave: string): string {
  const valor = corpo[chave]
  return typeof valor === "string" && valor !== "" ? valor : foraDoContrato()
}

const textoOuNulo = (valor: unknown) => (typeof valor === "string" && valor !== "" ? valor : null)

/** `desde` é o instante guardado no aparelho; o servidor só o usa para filtrar. */
export async function lerNovidades(
  desde: number,
  opcoes: { signal?: AbortSignal } = {},
): Promise<NovidadesDaVisita> {
  const busca = new URLSearchParams({ desde: new Date(desde).toISOString() })
  const corpo = await ler(`/api/app/inicio/novidades?${busca}`, opcoes)
  const pergunta = itemOuNulo(corpo, "pergunta")
  const desapego = itemOuNulo(corpo, "desapego")
  const motivo = pergunta?.["motivo"]
  if (pergunta !== null && motivo !== "minha" && motivo !== "seguida" && motivo !== "cidade")
    foraDoContrato()
  return {
    pergunta:
      pergunta === null
        ? null
        : {
            id: texto(pergunta, "id"),
            resposta: texto(pergunta, "resposta"),
            titulo: texto(pergunta, "titulo"),
            motivo: motivo as "minha" | "seguida" | "cidade",
            autor: textoOuNulo(pergunta["autor"]) ?? "Alguém da cidade",
          },
    desapego:
      desapego === null
        ? null
        : {
            id: texto(desapego, "id"),
            titulo: texto(desapego, "titulo"),
            precoCentavos:
              typeof desapego["precoCentavos"] === "number" ? desapego["precoCentavos"] : null,
            bairro: textoOuNulo(desapego["bairro"]),
            perto: desapego["perto"] === true,
            foto: textoOuNulo(desapego["foto"]),
          },
  }
}
