import { FalhaDaApi, ler } from "../api/cliente"

/** Pergunta real da cidade que já tem o que ler e que muita gente acompanha. */
export type PerguntaQueVolta = Readonly<{
  id: string
  titulo: string
  respostas: number
  /** Tem o "Resumo do Bivaque", escrito pela equipe; não é resposta de família. */
  resumo: boolean
  /** Quantos negócios as respostas citam. */
  negocios: number
  negocio: Readonly<{ id: string; nome: string; categoria: string; foto: string | null }> | null
}>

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
function contagem(corpo: Corpo, chave: string): number {
  const valor = corpo[chave]
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 0
    ? valor
    : foraDoContrato()
}

export async function lerPerguntasQueVoltam(
  opcoes: { signal?: AbortSignal } = {},
): Promise<readonly PerguntaQueVolta[]> {
  const { perguntas } = await ler("/api/app/perguntas/sempre-voltam", opcoes)
  if (!Array.isArray(perguntas)) foraDoContrato()
  return perguntas.map((valor) => {
    const corpo = registro(valor)
    const negocio = corpo["negocio"] === null ? null : registro(corpo["negocio"])
    return {
      id: texto(corpo, "id"),
      titulo: texto(corpo, "titulo"),
      respostas: contagem(corpo, "respostas"),
      resumo: corpo["resumo"] === true,
      negocios: contagem(corpo, "negocios"),
      negocio:
        negocio === null
          ? null
          : {
              id: texto(negocio, "id"),
              nome: texto(negocio, "nome"),
              categoria: texto(negocio, "categoria"),
              foto: typeof negocio["foto"] === "string" ? negocio["foto"] : null,
            },
    }
  })
}
