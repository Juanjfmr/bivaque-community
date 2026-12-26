import { animate, type PanInfo, useMotionValue, useReducedMotion, useTransform } from "motion/react"
import * as m from "motion/react-m"
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react"
import { Movimento } from "../_primitivos/movimento"
import { MOVIMENTO } from "../tokens/movimento"
import { vibrar } from "../tokens/toque"
import { Carimbo } from "./Carimbo"
import { Icon } from "./Icon"
import { SeloB } from "./Selo"

/** Fração da largura que decide, medida onde o cartão pararia. */
const PONTO = 0.4

export type DirecaoDoCartao = "indicar" | "pular"

/** Para onde o cartão vai ao soltar: conta a posição e o embalo do dedo; no meio, volta. */
export function direcaoDoGesto(
  deslocado: number,
  velocidade: number,
  largura: number,
): DirecaoDoCartao | null {
  const fim = deslocado + velocidade * 0.3
  if (fim > largura * PONTO) return "indicar"
  if (fim < -largura * PONTO) return "pular"
  return null
}

/** Um cartão da pilha de indicar: direita indica e carimba, esquerda pula. A tela precisa ter
 *  os botões equivalentes; com movimento reduzido só eles decidem. */
export function CartaoIndicar({
  nome,
  detalhe,
  indicacoes,
  foto,
  semFoto,
  profundidade = 0,
  saida = null,
  aoDecidir,
  aoSair,
  aoAbrir,
}: {
  nome: string
  /** tipo e bairro, já escritos */
  detalhe: string
  /** quantas famílias indicam, já escrito */
  indicacoes: string
  foto?: string
  semFoto: ReactNode
  /** 0 é o da frente */
  profundidade?: 0 | 1 | 2
  saida?: DirecaoDoCartao | null
  aoDecidir: (direcao: DirecaoDoCartao) => void
  /** o cartão terminou de sair */
  aoSair: () => void
  aoAbrir: () => void
}) {
  const reduz = useReducedMotion() ?? false
  const caixa = useRef<HTMLDivElement>(null)
  const arrastou = useRef(false)
  const armadoRef = useRef(false)
  const [armado, setArmado] = useState(false)
  const [falhou, falhar] = useState(false)
  const x = useMotionValue(0)
  const largura = useCallback(() => caixa.current?.offsetWidth || 320, [])
  const giro = useTransform(x, (valor) => (reduz ? 0 : (valor / largura()) * 8))
  const quer = useTransform(x, (valor) => Math.min(1, Math.max(0, valor / (largura() * PONTO))))
  const naoQuer = useTransform(x, (valor) => Math.min(1, Math.max(0, -valor / (largura() * PONTO))))
  const topo = profundidade === 0 && saida === null
  const fim = useRef(aoSair)
  fim.current = aoSair

  useEffect(() => {
    if (saida === null) {
      x.set(0)
      return
    }
    const destino = reduz ? 0 : (saida === "indicar" ? 1.3 : -1.3) * largura()
    const voo = animate(x, destino, MOVIMENTO.entrada)
    void voo.then(() => fim.current())
    return () => voo.stop()
  }, [saida, reduz, x, largura])

  return (
    <Movimento arrasto>
      <m.div
        ref={caixa}
        inert={!topo}
        className="absolute inset-0"
        style={{ zIndex: saida === null ? 3 - profundidade : 4 }}
        initial={false}
        animate={{
          scale: 1 - profundidade * 0.04,
          y: profundidade * 16,
          opacity: saida !== null && reduz ? 0 : 1,
        }}
        transition={MOVIMENTO.mover}
      >
        <m.div
          drag={topo && !reduz ? "x" : false}
          dragDirectionLock
          dragMomentum={false}
          onPointerDown={() => {
            arrastou.current = false
          }}
          onDragStart={() => {
            arrastou.current = true
          }}
          onDrag={(_: unknown, info: PanInfo) => {
            const passou = info.offset.x > largura() * PONTO
            if (passou === armadoRef.current) return
            armadoRef.current = passou
            setArmado(passou)
            vibrar(passou ? 12 : 6)
          }}
          onDragEnd={(_: unknown, info: PanInfo) => {
            const direcao = direcaoDoGesto(info.offset.x, info.velocity.x, largura())
            armadoRef.current = false
            setArmado(false)
            if (direcao === null) void animate(x, 0, MOVIMENTO.mover)
            else aoDecidir(direcao)
          }}
          style={{ x, rotate: giro, touchAction: "pan-y" }}
          className="absolute inset-0 flex flex-col overflow-hidden rounded-folha bg-card shadow-[inset_0_0_0_1px_var(--bv-linha)] select-none"
        >
          <div className="relative min-h-0 flex-1 overflow-hidden bg-muted">
            {foto && !falhou ? (
              <img
                src={foto}
                alt=""
                draggable={false}
                decoding="async"
                onError={() => falhar(true)}
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              semFoto
            )}
            <m.span
              aria-hidden="true"
              style={{ opacity: naoQuer }}
              className="absolute top-4 right-4 inline-flex items-center gap-1 rounded-pilula bg-noite px-3 py-1 text-corpo font-semibold text-noite-foreground"
            >
              <Icon name="close" />
              Não usei
            </m.span>
            <span aria-hidden="true" className="absolute top-4 left-4 size-23">
              {armado || saida === "indicar" ? (
                <Carimbo batida={nome} tamanho={92} />
              ) : (
                <m.span style={{ opacity: quer }} className="absolute inset-0">
                  <SeloB forma="sol" className="size-full" />
                </m.span>
              )}
            </span>
          </div>
          <button
            type="button"
            aria-label={`Ver a página de ${nome}`}
            onClick={() => {
              if (!arrastou.current) aoAbrir()
            }}
            className="toque flex-none px-4 pt-3 pb-4 text-left"
          >
            <b className="disp line-clamp-2 text-titulo-3 wrap-break-word">{nome}</b>
            <span className="block text-corpo-p text-muted-foreground wrap-break-word">
              {detalhe}
            </span>
            <span className="mt-2 flex flex-wrap items-center gap-x-2 text-corpo-p font-medium">
              <SeloB forma="sol" className="size-5 flex-none" />
              <span>{indicacoes}</span>
              <span className="ml-auto inline-flex items-center font-semibold text-primary">
                Ver negócio
                <Icon name="chevron_right" />
              </span>
            </span>
          </button>
        </m.div>
      </m.div>
    </Movimento>
  )
}
