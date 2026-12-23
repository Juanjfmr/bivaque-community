import { Switch as Base } from "@base-ui/react/switch"
import type { ComponentProps } from "react"
import { cn } from "../cn"

export type PropsInterruptor = Omit<ComponentProps<typeof Base.Root>, "className"> & {
  className?: string | undefined
}

/** Liga/desliga em ajustes e preferências. */
export function Interruptor({ className, ...props }: PropsInterruptor) {
  return (
    <Base.Root
      className={cn(
        "group relative grid size-12 flex-none items-center rounded-pilula data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="flex h-7 w-12 items-center rounded-pilula bg-contorno px-0.5 group-data-checked:bg-primary">
        <Base.Thumb className="mov block size-6 rounded-pilula bg-white shadow-elevacao-1 data-checked:translate-x-5" />
      </span>
    </Base.Root>
  )
}
