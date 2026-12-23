import {
  AJUDA_CONTATO_MAXIMO,
  AJUDA_TEXTO_MAXIMO,
  AJUDA_TEXTO_MINIMO,
  ASSUNTOS_DE_AJUDA,
  type AssuntoDeAjuda,
  normalizarContatoDeAjuda,
  PedidoDeAjudaSchema,
} from "@bivaque/contracts/ajuda"
import { detectCpf } from "@bivaque/domain"

export { chaveDoEnvio, novaChaveDeAjuda } from "./chave"

export type CampoDoPedido = "assunto" | "texto" | "contato"
export type ErrosDoPedido = Readonly<Partial<Record<CampoDoPedido, string>>>
export type DadosDoPedido = Readonly<{
  assunto: AssuntoDeAjuda
  texto: string
  contato: string | null
}>
export type ResultadoDaValidacao =
  | Readonly<{ ok: true; dados: DadosDoPedido }>
  | Readonly<{ ok: false; erros: ErrosDoPedido; primeiro: CampoDoPedido }>

export const ID_DO_CAMPO: Readonly<Record<CampoDoPedido, string>> = {
  assunto: "ajuda-assunto",
  texto: "ajuda-texto",
  contato: "ajuda-contato",
}

export const ID_DO_ERRO_DO_ASSUNTO = "ajuda-assunto-erro"

/** Liga o grupo de rádios ao erro do assunto; sem erro, não aponta para nada. */
export function atributosDoErroDoAssunto(temErro: boolean): {
  "aria-describedby"?: string
  "aria-invalid"?: true
} {
  return temErro ? { "aria-describedby": ID_DO_ERRO_DO_ASSUNTO, "aria-invalid": true } : {}
}

const CHAVE_DE_VALIDACAO = "00000000-0000-4000-8000-000000000000"
const TELEFONE_SEM_DDD = "Escreva o telefone com o DDD entre parênteses."

export function ehAssuntoDeAjuda(valor: string): valor is AssuntoDeAjuda {
  return (ASSUNTOS_DE_AJUDA as readonly string[]).includes(valor)
}

export function campoDoPrimeiroErro(erros: ErrosDoPedido): CampoDoPedido | null {
  if (erros.assunto !== undefined) return "assunto"
  if (erros.texto !== undefined) return "texto"
  if (erros.contato !== undefined) return "contato"
  return null
}

/**
 * Valida o formulário com as mesmas regras do contrato do servidor. O
 * contato só entra quando não há sessão; o CPF no contato já é recusado pelo
 * `normalizarContatoDeAjuda`, incluindo dentro do e-mail.
 */
export function validarPedidoDeAjuda(
  entrada: Readonly<{
    assunto: string
    texto: string
    contato: string
    comConta: boolean
    contatoOpcional?: boolean
  }>,
): ResultadoDaValidacao {
  const texto = entrada.texto.trim()
  const contato = entrada.contato.trim()
  const erros: Partial<Record<CampoDoPedido, string>> = {}

  if (!ehAssuntoDeAjuda(entrada.assunto)) {
    erros.assunto = "Escolha sobre o que é."
  }
  if (texto.length < AJUDA_TEXTO_MINIMO) {
    erros.texto = "Conte um pouco mais, para a gente entender."
  } else if (texto.length > AJUDA_TEXTO_MAXIMO) {
    erros.texto = `Escreva até ${AJUDA_TEXTO_MAXIMO} caracteres.`
  }
  if (!entrada.comConta) {
    if (contato === "") {
      if (entrada.contatoOpcional !== true) {
        erros.contato = "Deixe um e-mail ou um telefone com DDD para respondermos."
      }
    } else if (detectCpf(contato) && !contato.includes("@")) {
      // A mesma frase do servidor para telefone que parece CPF (R3), antes de enviar.
      erros.contato = TELEFONE_SEM_DDD
    } else if (
      contato.length > AJUDA_CONTATO_MAXIMO ||
      normalizarContatoDeAjuda(contato) === null
    ) {
      erros.contato = "Escreva um e-mail ou um telefone com DDD."
    }
  }

  const primeiro = campoDoPrimeiroErro(erros)
  if (primeiro !== null) return { ok: false, erros, primeiro }

  const candidato = {
    assunto: entrada.assunto,
    texto,
    ...(entrada.comConta || contato === "" ? {} : { contato }),
    chave: CHAVE_DE_VALIDACAO,
  }
  const validado = PedidoDeAjudaSchema.safeParse(candidato)
  if (!validado.success) {
    const problemas: Partial<Record<CampoDoPedido, string>> = {}
    for (const problema of validado.error.issues) {
      const campo = problema.path[0]
      if (campo !== "assunto" && campo !== "texto" && campo !== "contato") continue
      if (problemas[campo] !== undefined) continue
      problemas[campo] =
        campo === "assunto"
          ? "Escolha sobre o que é."
          : campo === "texto"
            ? "Conte um pouco mais, para a gente entender."
            : "Escreva um e-mail ou um telefone com DDD."
    }
    const campo = campoDoPrimeiroErro(problemas)
    if (campo !== null) return { ok: false, erros: problemas, primeiro: campo }
    return {
      ok: false,
      erros: { texto: "Confira o que você escreveu e tente de novo." },
      primeiro: "texto",
    }
  }

  return {
    ok: true,
    dados: {
      assunto: validado.data.assunto,
      texto: validado.data.texto,
      contato: validado.data.contato ?? null,
    },
  }
}
