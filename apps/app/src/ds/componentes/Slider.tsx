import { Slider as Base } from "@base-ui/react/slider"
import { cn } from "../cn"

/** Controle deslizante de um valor (distância, preço). */
export function Slider({
  valor,
  onChange,
  rotulo,
  min = 0,
  max = 100,
  passo = 1,
  disabled,
  className,
}: {
  valor: number
  onChange: (v: number) => void
  rotulo: string
  min?: number
  max?: number
  passo?: number
  disabled?: boolean
  className?: string
}) {
  return (
    <Base.Root
      value={valor}
      onValueChange={(v) => onChange(Array.isArray(v) ? (v[0] ?? min) : v)}
      min={min}
      max={max}
      step={passo}
      disabled={disabled ?? false}
      className={cn("data-disabled:opacity-50", className)}
    >
      <Base.Control className="flex h-12 touch-none items-center">
        <Base.Track className="h-1.5 w-full rounded-pilula bg-muted">
          <Base.Indicator className="rounded-pilula bg-primary" />
          <Base.Thumb
            aria-label={rotulo}
            className="size-6 rounded-pilula border-2 border-primary bg-background has-focus-visible:outline-3 has-focus-visible:outline-ring"
          />
        </Base.Track>
      </Base.Control>
    </Base.Root>
  )
}
