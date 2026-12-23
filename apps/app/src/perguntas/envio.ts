/**
 * Uma ação de escrita por vez. O segundo toque enquanto o primeiro está em
 * curso é ignorado, e o resultado diz se o servidor confirmou — quem chama só
 * limpa o texto quando `enviado`.
 */

export type ResultadoDoEnvio<T> =
  | Readonly<{ tipo: "enviado"; valor: T }>
  | Readonly<{ tipo: "ignorado" }>
  | Readonly<{ tipo: "falha"; falha: unknown }>

export type GuardaDeEnvio = Readonly<{
  ocupado(): boolean
  executar<T>(acao: () => Promise<T>): Promise<ResultadoDoEnvio<T>>
}>

const emCursoPorChave = new Set<string>()

/** Chave estável da trava: conta + ação + alvo (pergunta, resposta…). */
export function chaveDeEnvio(escopo: string, ...partes: readonly string[]): string {
  return ["envio", escopo, ...partes].join("|")
}

/**
 * Sem chave, a trava vive na instância (um componente). Com chave, vive fora do
 * componente: sair e voltar ao mesmo alvo não reabre um envio em curso.
 */
export function criarGuardaDeEnvio(chave?: string): GuardaDeEnvio {
  let emCurso = false
  const ocupado = () => (chave === undefined ? emCurso : emCursoPorChave.has(chave))
  return {
    ocupado,
    async executar<T>(acao: () => Promise<T>): Promise<ResultadoDoEnvio<T>> {
      if (ocupado()) return { tipo: "ignorado" }
      if (chave === undefined) emCurso = true
      else emCursoPorChave.add(chave)
      try {
        return { tipo: "enviado", valor: await acao() }
      } catch (falha) {
        return { tipo: "falha", falha }
      } finally {
        if (chave === undefined) emCurso = false
        else emCursoPorChave.delete(chave)
      }
    },
  }
}

/**
 * O texto do campo só sai quando o servidor confirmou; falha ou toque ignorado
 * mantêm tudo. Com o texto enviado, texto novo digitado depois fica.
 */
export function textoDepoisDoEnvio(
  texto: string,
  resultado: ResultadoDoEnvio<unknown>,
  enviado?: string,
): string {
  if (resultado.tipo !== "enviado") return texto
  return enviado === undefined || texto === enviado ? "" : texto
}
