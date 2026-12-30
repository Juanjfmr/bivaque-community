import { cn } from "../cn"

/** Indicador de passos: barras curtas que preenchem. */
export function Passos({
  total,
  atual,
  rotulo = "Progresso",
  sobreCena = false,
  className,
}: {
  total: number
  atual: number
  rotulo?: string
  /** claras e na largura toda, para ficar em cima de uma cena escura */
  sobreCena?: boolean
  className?: string
}) {
  return (
    <div
      className={cn("flex items-center", sobreCena ? "gap-2" : "gap-1", className)}
      role="progressbar"
      aria-label={rotulo}
      aria-valuenow={atual}
      aria-valuemin={1}
      aria-valuemax={total}
    >
      {Array.from({ length: total }, (_, i) => i + 1).map((i) => (
        <span
          key={i}
          className={cn(
            "relative overflow-hidden rounded-pilula",
            sobreCena ? "h-1 flex-1 bg-noite-foreground/35" : "h-1.5 w-7 bg-muted",
          )}
        >
          <span
            className={cn(
              "mov absolute inset-0 origin-left rounded-pilula",
              sobreCena ? "bg-noite-foreground" : "bg-primary",
              i > atual && "scale-x-0",
            )}
          />
        </span>
      ))}
    </div>
  )
}
