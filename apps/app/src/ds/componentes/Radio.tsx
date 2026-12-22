import { Radio as Base } from "@base-ui/react/radio"
import { RadioGroup as BaseGrupo } from "@base-ui/react/radio-group"
import type { ComponentProps } from "react"
import { cn } from "../cn"

export type PropsRadioGrupo = Omit<ComponentProps<typeof BaseGrupo>, "className"> & {
  className?: string | undefined
}

export function RadioGrupo({ className, ...props }: PropsRadioGrupo) {
  return <BaseGrupo className={cn("grid", className)} {...props} />
}

export type PropsRadio = Omit<ComponentProps<typeof Base.Root>, "className"> & {
  className?: string | undefined
}

/** Rádio (escolha única: ordenar, motivo de um aviso). */
export function Radio({ className, ...props }: PropsRadio) {
  return (
    <Base.Root
      className={cn(
        "toque relative grid size-5 flex-none place-items-center rounded-pilula border-2 border-contorno bg-background before:absolute before:-inset-3 before:content-[''] data-checked:border-primary data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <Base.Indicator className="size-2.5 rounded-pilula bg-primary" />
    </Base.Root>
  )
}

export const RadioItem = Radio
