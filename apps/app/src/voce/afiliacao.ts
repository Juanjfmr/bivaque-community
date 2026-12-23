import { detectCep, detectCpf } from "@bivaque/domain"
import { forcaDoValor, LIMITE_DA_OM, SEM_FORCA, valorDaForca } from "@/lib/voce/afiliacao"

/** Força Armada e OM: só o próprio dono vê, e o valor gravado volta como está. */
export type CamposDeAfilicao = Readonly<{ forca: string; om: string }>

export function camposDeAfilicao(
  afiliacao: Readonly<{ armedForce: string | null; om: string | null }>,
): CamposDeAfilicao {
  return { forca: forcaDoValor(afiliacao.armedForce), om: afiliacao.om ?? "" }
}

export function validarOm(valor: string): string | null {
  const texto = valor.trim()
  if (texto.length > LIMITE_DA_OM) return `Use até ${LIMITE_DA_OM} caracteres na OM.`
  if (detectCpf(texto)) return "A OM não pode conter um CPF."
  if (detectCep(texto)) return "A OM não pode conter um CEP."
  return null
}

/** O corpo do PUT: "nenhuma" e o texto vazio apagam a linha; nada de campo extra. */
export function dadosDeAfilicao(campos: CamposDeAfilicao): Readonly<{
  armedForce: string | null
  om: string | null
}> {
  const escolha = campos.forca === SEM_FORCA ? null : campos.forca
  const forca = forcaDoValor(escolha)
  const om = campos.om.trim()
  return { armedForce: valorDaForca(forca), om: om === "" ? null : om }
}
