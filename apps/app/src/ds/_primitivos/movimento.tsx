import { domAnimation, LazyMotion, MotionConfig } from "motion/react"
import type { ReactNode } from "react"

const comArrasto = () => import("./movimentoMax").then((m) => m.default)

/** Envolve o que usa `m.*`. `arrasto` carrega o `domMax` à parte, só quando há gesto. */
export function Movimento({ arrasto, children }: { arrasto?: boolean; children: ReactNode }) {
  return (
    <LazyMotion features={arrasto ? comArrasto : domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  )
}
