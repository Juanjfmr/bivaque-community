import { Checkbox as Base } from "@base-ui/react/checkbox"
import type { ComponentProps } from "react"
import { cn } from "../cn"
import { Icon } from "./Icon"

export type PropsCheckbox = Omit<ComponentProps<typeof Base.Root>, "className"> & {
  className?: string | undefined
}

/** Caixa de seleção. A área de toque passa de 44 px pelo `before`. */
export function Checkbox({ className, ...props }: PropsCheckbox) {
  return (
    <Base.Root
      className={cn(
        "toque relative grid size-5 flex-none place-items-center rounded-pequeno border-2 border-contorno bg-background before:absolute before:-inset-3 before:content-[''] data-checked:border-primary data-checked:bg-primary data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <Base.Indicator className="text-primary-foreground">
        <Icon name="check" className="text-corpo-p" />
      </Base.Indicator>
    </Base.Root>
  )
}
