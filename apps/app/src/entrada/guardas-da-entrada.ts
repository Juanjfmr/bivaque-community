/**
 * Guardas puras das interações da entrada enxuta (ENTRA-001).
 *
 * Vivem fora dos componentes para que a regra — e não um texto de fonte — seja
 * testada em `apps/app/tests`: só se chega à Início depois do DELETE 200, um
 * toque repetido durante a limpeza não a atropela, 503 mantém o passo e abre
 * nova tentativa, e o código de seis casas não é enviado duas vezes por Enter
 * seguido de clique (ou cola seguida de clique).
 */

export type EstadoDoEncerramento = "idle" | "em-curso" | "feito" | "falhou"

export function iniciarEncerramento(estado: EstadoDoEncerramento): EstadoDoEncerramento {
  // "em-curso" é a guarda de concorrência; "feito" é idempotente.
  return estado === "em-curso" || estado === "feito" ? estado : "em-curso"
}

export function concluirEncerramento(estado: EstadoDoEncerramento): EstadoDoEncerramento {
  return estado === "em-curso" ? "feito" : estado
}

export function falharEncerramento(estado: EstadoDoEncerramento): EstadoDoEncerramento {
  return estado === "em-curso" ? "falhou" : estado
}

export function podeAvancarAposEncerramento(estado: EstadoDoEncerramento): boolean {
  return estado === "feito"
}

export function podeTentarEncerramentoNovamente(estado: EstadoDoEncerramento): boolean {
  return estado === "falhou" || estado === "idle"
}

export type SituacaoDoCodigo = "idle" | "enviando" | "enviado" | "erro"

/**
 * `ultimo` é o código já submetido nesta montagem. O mesmo valor não volta a
 * ser enviado por Enter + clique; um código diferente (cola ou edição) pode.
 */
export function deveEnviarCodigo(
  situacao: SituacaoDoCodigo,
  digitos: string,
  ultimo: string | null,
): boolean {
  return digitos.length === 6 && situacao !== "enviando" && digitos !== ultimo
}

export function registrarEnvioDeCodigo(situacao: SituacaoDoCodigo): SituacaoDoCodigo {
  return situacao === "enviando" ? situacao : "enviando"
}

export function registrarResultadoDoCodigo(sucesso: boolean): SituacaoDoCodigo {
  return sucesso ? "enviado" : "erro"
}
