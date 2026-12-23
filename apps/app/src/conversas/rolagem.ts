/** Margem do fim em que a pessoa ainda está acompanhando a conversa. */
export const MARGEM_DO_FIM = 96

/** A caixa de rolagem está perto da última mensagem? */
export function pertoDoFim(
  caixa: Readonly<{ scrollTop: number; clientHeight: number; scrollHeight: number }>,
  margem = MARGEM_DO_FIM,
): boolean {
  return caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight <= margem
}

/**
 * A rolagem só desce sozinha quando a pessoa já estava no fim ou quando ela
 * mesma mandou a mensagem. Quem está lendo as antigas continua onde estava.
 */
export function deveAcompanhar(perto: boolean, minha: boolean): boolean {
  return minha || perto
}
