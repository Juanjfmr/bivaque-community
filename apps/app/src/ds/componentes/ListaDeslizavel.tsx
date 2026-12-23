import { animate, type PanInfo, useMotionValue, useReducedMotion, useTransform } from "motion/react"
import * as m from "motion/react-m"
import { type ReactNode, useRef } from "react"
import { Movimento } from "../_primitivos/movimento"
import { MOVIMENTO } from "../tokens/movimento"
import { vibrar } from "../tokens/toque"
import { BotaoIcone } from "./BotaoIcone"
import { Icon, type NomeIcone } from "./Icon"

const LIMITE = -110

/** A ação falhou quando lança, rejeita ou devolve `false`. */
export async function executarAcao(acao: () => unknown) {
  try {
    return (await acao()) !== false
  } catch {
    return false
  }
}

/** Linha que desliza e revela uma ação (tirar dos salvos, arquivar). Tem sempre o botão equivalente. */
export function ListaDeslizavel({
  children,
  onAcao,
  rotulo = "Remover",
  icone = "delete",
  rotuloBotao,
}: {
  children: ReactNode
  /** devolver `false` (ou rejeitar) traz a linha de volta; quem chama avisa a pessoa */
  onAcao: () => unknown
  rotulo?: string
  icone?: NomeIcone
  /** nome acessível do botão, quando `rotulo` sozinho não basta */
  rotuloBotao?: string
}) {
  const x = useMotionValue(0)
  const reduz = useReducedMotion()
  const opacidade = useTransform(x, [-120, -40, 0], [1, 0.6, 0])
  const passou = useRef(false)
  const arrastou = useRef(false)
  const levar = (destino: number, transicao: typeof MOVIMENTO.sumir | typeof MOVIMENTO.entrada) =>
    reduz ? Promise.resolve(x.set(destino)) : animate(x, destino, transicao)
  const concluir = async () => {
    if (!(await executarAcao(onAcao))) await levar(0, MOVIMENTO.entrada)
  }
  return (
    <Movimento arrasto>
      <div className="relative overflow-hidden rounded-grande">
        <m.div
          style={{ opacity: opacidade }}
          className="absolute inset-0 flex items-center justify-end rounded-grande bg-destructive pr-6 text-background"
          aria-hidden="true"
        >
          <span className="flex flex-col items-center text-legenda font-semibold">
            <Icon name={icone} className="text-subtitulo" />
            {rotulo}
          </span>
        </m.div>
        <m.div
          drag="x"
          dragDirectionLock
          dragConstraints={{ left: -160, right: 0 }}
          dragElastic={{ left: 0.3, right: 0 }}
          dragMomentum={false}
          style={{ x, touchAction: "pan-y" }}
          onPointerDownCapture={() => {
            arrastou.current = false
          }}
          /* o fim de um arraste com o mouse não conta como clique no que está na linha */
          onClickCapture={(ev) => {
            if (!arrastou.current) return
            arrastou.current = false
            ev.preventDefault()
            ev.stopPropagation()
          }}
          onDragStart={() => {
            arrastou.current = true
          }}
          onDrag={() => {
            const p = x.get() < LIMITE
            if (p !== passou.current) {
              passou.current = p
              vibrar(p ? 12 : 4)
            }
          }}
          onDragEnd={(_: unknown, i: PanInfo) => {
            if (x.get() < LIMITE || i.velocity.x < -600) {
              void levar(-480, MOVIMENTO.sumir).then(concluir)
            } else void levar(0, MOVIMENTO.entrada)
          }}
          className="relative flex items-center bg-background"
        >
          <div className="min-w-0 flex-1">{children}</div>
          <BotaoIcone
            icone="close"
            rotulo={rotuloBotao ?? rotulo}
            onClick={() => void concluir()}
            className="text-muted-foreground"
          />
        </m.div>
      </div>
    </Movimento>
  )
}

export const LinhaDeslizavel = ListaDeslizavel
