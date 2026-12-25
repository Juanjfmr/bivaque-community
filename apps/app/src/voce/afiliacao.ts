import { detectCep, detectCpf } from "@bivaque/domain"
import type { AfiliacaoDaPessoa } from "@/lib/dados/voce"
import { forcaDoValor, LIMITE_DA_OM, SEM_FORCA, valorDaForca } from "@/lib/voce/afiliacao"

/** Força Armada e OM do próprio dono, com uma chave de exibição para cada uma. */
export type CamposDeAfilicao = Readonly<{
  forca: string
  om: string
  forcaVisivel: boolean
  omVisivel: boolean
}>

export function camposDeAfilicao(afiliacao: AfiliacaoDaPessoa): CamposDeAfilicao {
  return semChaveSemValor({
    forca: forcaDoValor(afiliacao.armedForce),
    om: afiliacao.om ?? "",
    forcaVisivel: afiliacao.armedForceVisible,
    omVisivel: afiliacao.omVisible,
  })
}

/** Campo vazio desliga a própria chave: preencher de novo depois nunca volta exibido. */
export function semChaveSemValor(campos: CamposDeAfilicao): CamposDeAfilicao {
  return {
    ...campos,
    forcaVisivel: campos.forcaVisivel && campos.forca !== SEM_FORCA,
    omVisivel: campos.omVisivel && campos.om.trim() !== "",
  }
}

export function validarOm(valor: string): string | null {
  const texto = valor.trim()
  if (texto.length > LIMITE_DA_OM) return `Use até ${LIMITE_DA_OM} caracteres na unidade.`
  if (detectCpf(texto)) return "A unidade não pode conter um CPF."
  if (detectCep(texto)) return "A unidade não pode conter um CEP."
  return null
}

/** O corpo do PUT: "nenhuma" e o texto vazio apagam a linha; as duas chaves vão sempre. */
export function dadosDeAfilicao(campos: CamposDeAfilicao): AfiliacaoDaPessoa {
  const { forca, om, forcaVisivel, omVisivel } = semChaveSemValor({
    ...campos,
    forca: forcaDoValor(campos.forca),
    om: campos.om.trim(),
  })
  return {
    armedForce: valorDaForca(forca),
    om: om === "" ? null : om,
    armedForceVisible: forcaVisivel,
    omVisible: omVisivel,
  }
}
