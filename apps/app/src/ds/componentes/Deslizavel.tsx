import { type PanInfo, useMotionValue, useTransform } from "motion/react"
import * as m from "motion/react-m"
import { type ReactNode, type RefObject, useRef, useState } from "react"
import { Movimento } from "../_primitivos/movimento"
import { cn } from "../cn"
import { vibrar } from "../tokens/toque"
import { Icon } from "./Icon"

const PONTO = 96

/** Deslizar a linha para a esquerda: a ação aparece por baixo, vibra ao passar do ponto e,
 *  ao soltar depois dele, salva ou tira dos salvos. A linha precisa ter o botão equivalente. */
export function Deslizavel({
  salvo,
  aoAlternar,
  children,
}: {
  salvo: boolean
  aoAlternar: () => void
  /** `arrastou.current` evita que o fim do gesto conte como toque */
  children: (arrastou: RefObject<boolean>) => ReactNode
}) {
  const x = useMotionValue(0)
  const arrastou = useRef(false)
  const armadoRef = useRef(false)
  const [armado, setArmado] = useState(false)
  const opacidade = useTransform(x, [-PONTO, -16, 0], [1, 0.85, 0])
  return (
    <Movimento arrasto>
      <div className="relative">
        <m.div
          aria-hidden="true"
          style={{ opacity: opacidade }}
          className={cn(
            "absolute inset-y-2 right-0 left-6 flex items-center justify-end gap-2 rounded-grande pr-4 text-corpo-p font-semibold",
            armado
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-secondary-foreground",
          )}
        >
          <Icon name="bookmark" fill={armado !== salvo} />
          {salvo ? "Tirar dos salvos" : "Salvar"}
        </m.div>
        <m.div
          drag="x"
          dragDirectionLock
          dragConstraints={{ left: -PONTO * 1.25, right: 0 }}
          dragElastic={{ left: 0.18, right: 0 }}
          dragSnapToOrigin
          dragTransition={{ bounceStiffness: 500, bounceDamping: 40 }}
          onDragStart={() => {
            arrastou.current = true
          }}
          onDrag={(_: unknown, i: PanInfo) => {
            const passa = i.offset.x <= -PONTO
            if (passa !== armadoRef.current) {
              armadoRef.current = passa
              setArmado(passa)
              vibrar(passa ? 12 : 6)
            }
          }}
          onDragEnd={() => {
            if (armadoRef.current) aoAlternar()
            armadoRef.current = false
            setArmado(false)
            window.setTimeout(() => {
              arrastou.current = false
            }, 80)
          }}
          style={{ x, touchAction: "pan-y" }}
          className="relative flex flex-wrap items-start bg-background"
        >
          {children(arrastou)}
        </m.div>
      </div>
    </Movimento>
  )
}
