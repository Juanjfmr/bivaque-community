/** O Voltar do aparelho volta no histórico quando há para onde voltar; senão, sai. */
export function aoVoltarNoAparelho(
  podeVoltar: boolean,
  voltar: () => void,
  sair: () => void,
): void {
  if (podeVoltar) voltar()
  else sair()
}
