import { cn } from "../cn"
import escudo from "../imagens/escudo.svg"

/** O escudo com o sinal de certo, nas cores do protótipo. Só decora. */
export function Escudo({ className }: { className?: string }) {
  return <img src={escudo} alt="" className={cn("block", className)} />
}
