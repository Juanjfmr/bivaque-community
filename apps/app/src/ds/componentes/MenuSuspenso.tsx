import type { ComponentProps, ReactNode } from "react"
import {
  CLASSE_ITEM_MENU,
  MenuCaixa,
  MenuDivisor,
  MenuGatilho,
  MenuGrupo,
  MenuItem,
  MenuRadioGrupo,
  MenuRadioItem,
  MenuRadioMarca,
  MenuRaiz,
  MenuRotulo,
} from "../_primitivos/menu"
import { cn } from "../cn"
import { Icon } from "./Icon"

/* Menu suspenso (escolher ordenação, ações de um item). */

export const MenuSuspenso = MenuRaiz
export const MenuSuspensoGatilho = MenuGatilho
export const MenuSuspensoConteudo = MenuCaixa
export const MenuSuspensoGrupo = MenuGrupo
export const MenuSuspensoRadioGrupo = MenuRadioGrupo

type Com<T> = Omit<T, "className"> & { className?: string | undefined }

export function MenuSuspensoItem({ className, ...props }: Com<ComponentProps<typeof MenuItem>>) {
  return <MenuItem className={cn(CLASSE_ITEM_MENU, className)} {...props} />
}

export function MenuSuspensoRotulo({ children }: { children: ReactNode }) {
  return (
    <MenuRotulo className="px-3 py-2 text-legenda font-semibold text-muted-foreground">
      {children}
    </MenuRotulo>
  )
}

export function MenuSuspensoRadioItem({
  className,
  children,
  ...props
}: Com<ComponentProps<typeof MenuRadioItem>>) {
  return (
    <MenuRadioItem
      className={cn(CLASSE_ITEM_MENU, "justify-between", className)}
      closeOnClick
      {...props}
    >
      <span>{children}</span>
      <span className="grid size-6 place-items-center text-primary">
        <MenuRadioMarca>
          <Icon name="check" />
        </MenuRadioMarca>
      </span>
    </MenuRadioItem>
  )
}

export function MenuSuspensoDivisor() {
  return <MenuDivisor className="my-1 h-px bg-linha" />
}
