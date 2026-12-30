import { Menu as Base } from "@base-ui/react/menu"
import type { ReactNode } from "react"
import { cn } from "../cn"

export const MenuRaiz = Base.Root
export const MenuGatilho = Base.Trigger

/** Escurece a tela atrás do menu do botão Criar. */
export function MenuFundo() {
  return (
    <Base.Portal>
      <Base.Backdrop className="fixed inset-0 z-40 bg-veu" />
    </Base.Portal>
  )
}

/** Caixa do menu: nasce do gatilho e devolve o foco a ele. */
export function MenuCaixa({
  children,
  className,
  lado = "bottom",
  alinhamento = "end",
  rotulo,
}: {
  children: ReactNode
  className?: string
  lado?: "top" | "bottom" | "left" | "right"
  alinhamento?: "start" | "center" | "end"
  rotulo?: string
}) {
  return (
    <Base.Portal>
      <Base.Positioner side={lado} align={alinhamento} sideOffset={8} className="z-60">
        <Base.Popup
          aria-label={rotulo}
          className={cn(
            "ds-flutuante min-w-[min(12rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] rounded-grande bg-popover p-1 shadow-elevacao-3",
            className,
          )}
        >
          {children}
        </Base.Popup>
      </Base.Positioner>
    </Base.Portal>
  )
}

export const CLASSE_ITEM_MENU =
  "flex min-h-12 w-full cursor-default items-center gap-3 rounded-medio px-3 text-left text-corpo select-none data-highlighted:bg-muted data-disabled:opacity-50"

export const MenuItem = Base.Item
export const MenuGrupo = Base.Group
export const MenuRotulo = Base.GroupLabel
export const MenuRadioGrupo = Base.RadioGroup
export const MenuRadioItem = Base.RadioItem
export const MenuRadioMarca = Base.RadioItemIndicator
export const MenuDivisor = Base.Separator
