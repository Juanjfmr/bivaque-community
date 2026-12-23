import { Progress } from "@base-ui/react/progress"
import type { CSSProperties } from "react"
import { cn } from "../cn"

/** Progresso em barra (passos de uma tarefa) ou em anel (cartão grande). */
export function Progresso({
  valor,
  variante = "barra",
  rotulo,
  className,
}: {
  valor: number
  variante?: "barra" | "anel"
  rotulo?: string
  className?: string
}) {
  const pct = Math.max(0, Math.min(100, valor))
  if (variante === "anel") {
    return (
      <svg aria-hidden="true" viewBox="0 0 44 44" className={cn("size-14 -rotate-90", className)}>
        <circle
          cx="22"
          cy="22"
          r="18"
          stroke="currentColor"
          strokeOpacity=".15"
          strokeWidth="4"
          fill="none"
        />
        <circle
          cx="22"
          cy="22"
          r="18"
          pathLength="100"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
          strokeDasharray="100"
          strokeDashoffset={100 - pct}
          opacity={pct ? 1 : 0}
        />
      </svg>
    )
  }
  return (
    <Progress.Root value={pct} aria-label={rotulo ?? "Progresso"} className={className}>
      <Progress.Track className="relative h-2 overflow-hidden rounded-pilula bg-muted">
        {/* escala em vez de largura: só transform anima */}
        <Progress.Indicator
          render={(props) => (
            <div
              {...props}
              className="mov absolute inset-0 origin-left scale-x-(--parte) rounded-pilula bg-primary"
              style={{ "--parte": pct / 100 } as CSSProperties}
            />
          )}
        />
      </Progress.Track>
    </Progress.Root>
  )
}
