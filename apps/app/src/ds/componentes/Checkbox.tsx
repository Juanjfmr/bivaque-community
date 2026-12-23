import { Checkbox as Base } from "@base-ui/react/checkbox"
import type { ComponentProps } from "react"
import { cn } from "../cn"
import { Icon } from "./Icon"

export type PropsCheckbox = Omit<ComponentProps<typeof Base.Root>, "className"> & {
  className?: string | undefined
}

/** Caixa de seleção: desenho de 20 px dentro de uma área de toque de 48. */
export function Checkbox({ className, ...props }: PropsCheckbox) {
  return (
    <Base.Root
      className={cn(
        "toque group relative grid size-12 flex-none place-items-center rounded-pilula data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="grid size-5 place-items-center rounded-pequeno border-2 border-contorno bg-background group-data-checked:border-primary group-data-checked:bg-primary">
        <Base.Indicator className="grid place-items-center text-primary-foreground">
          <Icon name="check" className="size-4" />
        </Base.Indicator>
      </span>
    </Base.Root>
  )
}
