import { FolhaFalar } from "./FolhaFalar"

/** Ajuda aberta das telas da entrada: assunto "Não consigo entrar" já marcado. */
export function AjudaDaEntrada({ aberta, onFechar }: { aberta: boolean; onFechar: () => void }) {
  return <FolhaFalar aberta={aberta} onFechar={onFechar} assuntoInicial="entrar" />
}
