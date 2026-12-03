import { FalhaDaApi } from "@/lib/api/cliente"

/**
 * Validação e frases do formulário de indicação (V1-004). A regra de verdade é do banco (nome de
 * 2 a 80 caracteres, telefone com 10 a 15 dígitos); aqui só a frase certa no campo certo, antes
 * de gastar o envio.
 */

export const MENSAGEM_DO_NOME = "Escreva o nome do profissional (2 a 80 letras)."
export const MENSAGEM_DO_TELEFONE = "Escreva o telefone com DDD, por exemplo (92) 99999-0000."
export const MENSAGEM_DA_CATEGORIA = "Escolha a área em que ele atua."

/** Só os dígitos (e o `+` do código do país), como o banco normaliza. */
export function telefoneEmDigitos(valor: string): string {
  const limpo = valor.replace(/[\s().-]/g, "")
  return limpo
}

export function telefoneValido(valor: string): boolean {
  return /^\+?[0-9]{10,15}$/.test(telefoneEmDigitos(valor))
}

export type ErrosDaIndicacao = Readonly<{
  nome?: string
  telefone?: string
  categoria?: string
}>

export function errosDaIndicacao(
  nome: string,
  telefone: string,
  categoria: string,
): ErrosDaIndicacao {
  const aparado = nome.trim()
  return {
    ...(aparado.length < 2 || aparado.length > 80 ? { nome: MENSAGEM_DO_NOME } : {}),
    ...(telefoneValido(telefone) ? {} : { telefone: MENSAGEM_DO_TELEFONE }),
    ...(categoria === "" ? { categoria: MENSAGEM_DA_CATEGORIA } : {}),
  }
}

/** A frase de quando o servidor recusa a indicação: nunca o texto do banco. */
export function mensagemDaIndicacao(falha: unknown): string {
  if (falha instanceof FalhaDaApi) {
    if (falha.mensagem !== null && falha.status !== 503) return falha.mensagem
    if (falha.codigo === "rede") return "Sem conexão. Confira a internet e tente de novo."
    if (falha.codigo === "sem-sessao") return "Entre na sua conta para indicar."
  }
  return "Não foi possível criar a indicação agora. Tente de novo em instantes."
}

/** A frase do link da confirmação, para quem abre sem conta. */
export function mensagemDoLink(falha: unknown): string {
  if (falha instanceof FalhaDaApi) {
    if (falha.codigo === "limite")
      return "Muitas tentativas. Aguarde alguns minutos e tente de novo."
    if (falha.codigo === "rede") return "Sem conexão. Confira a internet e tente de novo."
    // Telefone recusado e conta sem escrita têm frase pronta do servidor; o resto, a genérica.
    if (
      (falha.motivoDoServidor === "telefone-invalido" ||
        falha.motivoDoServidor === "conta-sem-escrita") &&
      falha.mensagem !== null
    )
      return falha.mensagem
  }
  return "Não foi possível responder agora. Tente de novo em instantes."
}

/** "+5592955550001" como a pessoa lê: "(92) 95555-0001". Fora do padrão brasileiro, devolve o texto. */
export function telefoneParaTela(telefone: string): string {
  const partes = /^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(telefone)
  return partes === null ? telefone : `(${partes[1]}) ${partes[2]}-${partes[3]}`
}

export function linkAbsoluto(caminho: string): string {
  return new URL(caminho, window.location.origin).href
}
