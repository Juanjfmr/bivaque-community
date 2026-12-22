import { AnimatePresence } from "motion/react"
import * as m from "motion/react-m"
import type { ReactNode } from "react"
import { Movimento } from "../_primitivos/movimento"
import { cn } from "../cn"
import { MOVIMENTO } from "../tokens/movimento"
import { Botao } from "./Botao"
import { Icon, type NomeIcone } from "./Icon"

/** Pedido feito na hora em que ele ajuda: diz para que serve e aceita um não. */
export function Pedido({
  visivel,
  icone,
  titulo,
  texto,
  acao,
  onAcao,
  onDepois,
  depois = "Agora não",
  className,
}: {
  visivel: boolean
  icone: NomeIcone
  titulo: string
  texto: string
  /** rótulo do botão, ou o próprio controle que resolve o pedido */
  acao: ReactNode
  onAcao?: () => void
  onDepois: () => void
  depois?: string
  className?: string
}) {
  return (
    <Movimento>
      <AnimatePresence initial={false}>
        {visivel && (
          <m.section aria-label={titulo} exit={{ opacity: 0 }} transition={MOVIMENTO.sumir}>
            <div className={cn("flex items-start gap-3.5 rounded-folha bg-ceu/40 p-4", className)}>
              <Icon name={icone} fill className="mt-0.5 text-titulo-2 text-primary" />
              <div className="min-w-0 flex-1">
                <h2 className="text-subtitulo">{titulo}</h2>
                <p className="mt-0.5 text-corpo-p text-muted-foreground">{texto}</p>
                <div className="mt-3 flex flex-wrap items-center gap-1">
                  {typeof acao === "string" ? <Botao onClick={onAcao}>{acao}</Botao> : acao}
                  <Botao variante="texto" onClick={onDepois}>
                    {depois}
                  </Botao>
                </div>
              </div>
            </div>
          </m.section>
        )}
      </AnimatePresence>
    </Movimento>
  )
}
