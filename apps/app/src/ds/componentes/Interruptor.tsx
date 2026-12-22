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
        "relative inline-flex h-7 w-12 flex-none items-center rounded-pilula bg-contorno px-0.5 before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-[''] data-checked:bg-primary data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <Base.Thumb className="mov block size-6 rounded-pilula bg-white shadow-elevacao-1 data-checked:translate-x-5" />
    </Base.Root>
  )
}
