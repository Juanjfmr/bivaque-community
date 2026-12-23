import { Tabs } from "@base-ui/react/tabs"
import type { ComponentProps } from "react"
import { cn } from "../cn"

/* Abas dentro de uma tela (Minhas contribuições, Salvos). */

type Com<T> = Omit<T, "className"> & { className?: string | undefined }

export function Abas({ className, ...props }: Com<ComponentProps<typeof Tabs.Root>>) {
  return <Tabs.Root className={cn("flex flex-col", className)} {...props} />
}

export function AbasLista({
  className,
  children,
  ...props
}: Com<ComponentProps<typeof Tabs.List>>) {
  return (
    <Tabs.List
      className={cn("relative flex flex-wrap shadow-[inset_0_-1px_0_var(--bv-linha)]", className)}
      {...props}
    >
      {children}
      <Tabs.Indicator className="mov pointer-events-none absolute top-0 left-0 h-[3px] w-(--active-tab-width) translate-x-(--active-tab-left) translate-y-[calc(var(--active-tab-top)+var(--active-tab-height)-3px)] rounded-pilula bg-primary" />
    </Tabs.List>
  )
}

export function AbasGatilho({ className, ...props }: Com<ComponentProps<typeof Tabs.Tab>>) {
  return (
    <Tabs.Tab
      className={cn(
        "toque min-h-12 flex-auto px-3 py-2 wrap-break-word text-corpo-p font-semibold text-muted-foreground data-active:text-foreground",
        className,
      )}
      {...props}
    />
  )
}

export function AbasConteudo({ className, ...props }: Com<ComponentProps<typeof Tabs.Panel>>) {
  return <Tabs.Panel className={cn("pt-3", className)} {...props} />
}
