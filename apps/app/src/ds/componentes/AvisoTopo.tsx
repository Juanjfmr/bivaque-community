import { AnimatePresence, type PanInfo } from "motion/react"
import * as m from "motion/react-m"
import { useEffect, useRef, useState } from "react"
import { Movimento } from "../_primitivos/movimento"
import { MOVIMENTO } from "../tokens/movimento"
import { vibrar } from "../tokens/toque"
import { BotaoIcone } from "./BotaoIcone"
import { Icon, type NomeIcone } from "./Icon"

/** Aviso que desce do alto quando algo chega com o app aberto. Tocar abre; o botão Fechar (ou
 *  empurrar para cima) dispensa; sem toque, sai sozinho. Com o dedo, o mouse ou o foco em cima,
 *  o tempo para. `chave` vazia esconde. */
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
  const arrastou = useRef(false)
  const [focado, setFocado] = useState(false)
  const [tocado, setTocado] = useState(false)
  useEffect(() => {
    /* aviso novo (ou nenhum): o que segurava o anterior não vale mais */
    setFocado(false)
    setTocado(false)
    if (chave) vibrar(14)
  }, [chave])
  useEffect(() => {
    if (!chave || focado || tocado) return
    const t = window.setTimeout(() => sair.current(), 8000)
    return () => window.clearTimeout(t)
  }, [chave, focado, tocado])
  return (
    <Movimento arrasto>
      {/* a região viva fica sempre montada, para o leitor de tela anunciar o que entra */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-70 mx-auto max-w-md"
      >
        <AnimatePresence>
          {chave && (
            <m.div
              key={chave}
              className="ds-escuro pointer-events-auto flex items-center gap-1 rounded-folha bg-noite pr-1 text-noite-foreground shadow-elevacao-3"
              initial={{ opacity: 0, y: -96 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -96, transition: MOVIMENTO.sumir }}
              transition={MOVIMENTO.entrada}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.8, bottom: 0.1 }}
              onPointerEnter={() => setTocado(true)}
              onPointerDown={() => {
                arrastou.current = false
                setTocado(true)
              }}
              onPointerUp={(ev) => {
                if (ev.pointerType !== "mouse") setTocado(false)
              }}
              onPointerCancel={() => setTocado(false)}
              onPointerLeave={() => setTocado(false)}
              onFocus={() => setFocado(true)}
              onBlur={() => setFocado(false)}
              onDragStart={() => {
                arrastou.current = true
              }}
              onDragEnd={(_: unknown, i: PanInfo) => {
                if (i.offset.y < -24 || i.velocity.y < -300) sair.current()
              }}
            >
              <button
                type="button"
                onClick={() => {
                  if (!arrastou.current) onAbrir()
                }}
                className="toque flex min-w-0 flex-1 items-center gap-3 rounded-folha p-3 text-left -outline-offset-3"
              >
                <span className="grid size-11 flex-none place-items-center rounded-pilula bg-ceu text-ceu-foreground">
                  <Icon name={icone} fill />
                </span>
                <span className="min-w-0 flex-1 wrap-break-word">
                  <b className="block text-corpo font-semibold">{titulo}</b>
                  <span className="block text-corpo-p opacity-80">{texto}</span>
                </span>
              </button>
              <BotaoIcone
                icone="close"
                rotulo="Fechar"
                onClick={() => sair.current()}
                className="text-noite-foreground -outline-offset-3"
              />
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </Movimento>
  )
}
