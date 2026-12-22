import { Tooltip } from "@base-ui/react/tooltip"
import type { ReactNode } from "react"
import { cn } from "../cn"

/* Dica curta: no computador aparece ao passar o mouse ou focar; no toque, o nome acessível basta. */

export const Dica = Tooltip.Root
export const DicaGatilho = Tooltip.Trigger
export const ProvedorDica = Tooltip.Provider

export function DicaConteudo({
  children,
  lado = "top",
  className,
}: {
  children: ReactNode
  lado?: "top" | "bottom" | "left" | "right"
  className?: string
}) {
  return (
    <Tooltip.Portal>
      <Tooltip.Positioner side={lado} sideOffset={6} className="z-70">
        <Tooltip.Popup
          className={cn(
            "ds-flutuante max-w-64 rounded-pequeno bg-foreground px-3 py-1.5 text-rotulo font-medium text-background",
            className,
          )}
        >
          {children}
        </Tooltip.Popup>
      </Tooltip.Positioner>
    </Tooltip.Portal>
  )
}
