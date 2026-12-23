import type { ComponentProps } from "react"
import { cn } from "../cn"

export function LinkDeTexto({ className, ...props }: ComponentProps<"a">) {
  return (
    <a
      {...props}
      className={cn(
        "toque flex min-h-12 items-center rounded-medio px-2 font-semibold text-primary underline",
        className,
      )}
    />
  )
}
