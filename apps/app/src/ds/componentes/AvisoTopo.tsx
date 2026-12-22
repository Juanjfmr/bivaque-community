import { AnimatePresence, type PanInfo } from "motion/react"
import * as m from "motion/react-m"
import { useEffect, useRef } from "react"
import { Movimento } from "../_primitivos/movimento"
import { MOVIMENTO } from "../tokens/movimento"
import { vibrar } from "../tokens/toque"
import { Icon, type NomeIcone } from "./Icon"

/** Aviso que desce do alto quando algo chega com o app aberto. Tocar abre; empurrar para cima dispensa;
 *  sem toque, sai sozinho. `chave` vazia esconde. */
export function AvisoTopo({
  chave,
  icone,
  titulo,
  texto,
  onAbrir,
  onSair,
}: {
  chave: string
  icone: NomeIcone
  titulo: string
  texto: string
  onAbrir: () => void
  onSair: () => void
}) {
  const sair = useRef(onSair)
  useEffect(() => {
    sair.current = onSair
  })
  useEffect(() => {
    if (!chave) return
    vibrar(14)
    const t = window.setTimeout(() => sair.current(), 8000)
    return () => window.clearTimeout(t)
  }, [chave])
  return (
    <Movimento arrasto>
      <AnimatePresence>
        {chave && (
          <m.div
            key={chave}
            role="status"
            className="fixed inset-x-3 top-[max(10px,env(safe-area-inset-top))] z-70"
            initial={{ opacity: 0, transform: "translateY(-96px)" }}
            animate={{ opacity: 1, transform: "translateY(0px)" }}
            exit={{ opacity: 0, transform: "translateY(-96px)", transition: MOVIMENTO.sumir }}
            transition={MOVIMENTO.entrada}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.8, bottom: 0.1 }}
            onDragEnd={(_: unknown, i: PanInfo) => {
              if (i.offset.y < -24 || i.velocity.y < -300) sair.current()
            }}
          >
            <button
              type="button"
              onClick={onAbrir}
              className="toque flex w-full items-center gap-3 rounded-folha bg-noite p-3.5 text-left text-noite-foreground shadow-elevacao-3"
            >
              <span className="grid size-11 flex-none place-items-center rounded-pilula bg-ceu text-ceu-foreground">
                <Icon name={icone} fill />
              </span>
              <span className="min-w-0 flex-1">
                <b className="block text-corpo font-semibold">{titulo}</b>
                <span className="line-clamp-2 text-corpo-p opacity-80 wrap-anywhere">{texto}</span>
              </span>
              <Icon name="chevron_right" className="opacity-70" />
            </button>
          </m.div>
        )}
      </AnimatePresence>
    </Movimento>
  )
}
