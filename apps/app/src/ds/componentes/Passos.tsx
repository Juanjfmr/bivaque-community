import { cn } from "../cn"

/** Indicador de passos: barras curtas que preenchem. */
export function Passos({
  total,
  atual,
  rotulo = "Progresso",
  className,
}: {
  total: number
  atual: number
  rotulo?: string
  className?: string
}) {
  return (
    <div
      className={cn("flex items-center gap-1", className)}
      role="progressbar"
      aria-label={rotulo}
      aria-valuenow={atual}
      aria-valuemin={1}
      aria-valuemax={total}
    >
      {Array.from({ length: total }, (_, i) => i + 1).map((i) => (
        <span key={i} className="relative h-1.5 w-7 overflow-hidden rounded-pilula bg-muted">
          <span
            className={cn(
              "mov absolute inset-0 origin-left rounded-pilula bg-primary",
              i > atual && "scale-x-0",
            )}
          />
        </span>
      ))}
    </div>
  )
}
