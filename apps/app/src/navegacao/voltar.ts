/** O Voltar do aparelho volta no histórico quando há para onde voltar; senão, sai. */
export function aoVoltarNoAparelho(
  podeVoltar: boolean,
  voltar: () => void,
  sair: () => void,
): void {
  if (podeVoltar) voltar()
  else sair()
}

/** De onde a Busca volta: a origem guardada; aberta direto pela URL, vai ao Explorar. */
export function destinoDeVoltaDaBusca(origem: unknown): string {
  if (typeof origem !== "string" || !origem.startsWith("/") || origem.startsWith("//")) return "/"
  return origem
}
