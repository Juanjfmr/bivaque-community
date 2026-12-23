import { AnimatePresence } from "motion/react"
import * as m from "motion/react-m"
import type { ReactNode } from "react"
import { Movimento } from "../_primitivos/movimento"
import { MOVIMENTO } from "../tokens/movimento"
import { BotaoIcone } from "./BotaoIcone"
import { Icon } from "./Icon"

export type Novidade = {
  id: string
  visual: ReactNode
  rotulo: string
  titulo: string
  detalhe: string
  onAbrir: () => void
}

/** O que mudou desde a última visita. Cada linha sai depois de aberta. */
export function Novidades({
  itens,
  onFechar,
  titulo = "Desde a sua última visita",
}: {
  itens: Novidade[]
  onFechar: () => void
  titulo?: string
}) {
  return (
    <Movimento>
      <section aria-label={titulo} className="pt-6">
        <div className="flex items-center justify-between pr-2 pl-4">
          <h2 className="disp text-titulo-3">{titulo}</h2>
          <BotaoIcone icone="close" rotulo="Já vi as novidades" onClick={onFechar} />
        </div>
        <div className="px-4">
          <AnimatePresence initial={false}>
            {itens.map((n) => (
              <m.div key={n.id} exit={{ opacity: 0 }} transition={MOVIMENTO.sumir}>
                <button
                  type="button"
                  onClick={n.onAbrir}
                  className="toque flex w-full items-center gap-3 rounded-grande py-2 text-left"
                >
                  <span className="relative size-16 flex-none">
                    <span className="grid size-full place-items-center overflow-hidden rounded-grande bg-muted">
                      {n.visual}
                    </span>
                    <span
                      className="absolute -top-1 -right-1 size-3.5 rounded-pilula bg-primary ring-3 ring-background"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    <span className="block text-corpo-p font-semibold text-primary">
                      {n.rotulo}
                    </span>
                    <b className="text-corpo font-semibold wrap-anywhere">{n.titulo}</b>
                    <span className="block wrap-anywhere text-corpo-p text-muted-foreground">
                      {n.detalhe}
                    </span>
                  </span>
                  <Icon name="chevron_right" className="text-muted-foreground" />
                </button>
              </m.div>
            ))}
          </AnimatePresence>
        </div>
      </section>
    </Movimento>
  )
}
