/**
 * Onde o rascunho do desapego fica no aparelho e como apagar tudo na saída da
 * conta. Separado do formulário porque a sessão carrega este arquivo na abertura
 * do app, e o formulário só entra quando a pessoa anuncia.
 */

export { apagarRascunhosDoDesapego, padrao } from "./rascunhosDaContaLimpeza"

export function chaveDe(escopo: string, id?: string): string {
  return `bivaque:desapego:${escopo}:${id ?? "novo"}`
}
