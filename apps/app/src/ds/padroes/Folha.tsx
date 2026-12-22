import { Drawer } from "@base-ui/react/drawer"
import type { ReactNode } from "react"
import { cn } from "../cn"
import { Botao } from "../componentes/Botao"
import { Icon } from "../componentes/Icon"

type Ponto = string | number | null

/** Uma folha de baixo para tudo (filtros, ajustes, criar). Puxar para baixo fecha. */
export function Folha({
  aberta,
  onFechar,
  ajustavel,
  alta,
  cheia,
  ponto,
  onPontoChange,
  children,
}: {
  aberta: boolean
  onFechar: () => void
  /** pontos de parada a 55% e 94% da altura */
  ajustavel?: boolean
  alta?: boolean
  /** ocupa a tela inteira */
  cheia?: boolean
  ponto?: Ponto
  onPontoChange?: (p: Ponto) => void
  children: ReactNode
}) {
  return (
    <Drawer.Root
      open={aberta}
      onOpenChange={(o) => {
        if (!o) onFechar()
      }}
      {...(ajustavel
        ? {
            snapPoints: [0.55, 0.94],
            ...(ponto !== undefined ? { snapPoint: ponto } : {}),
            ...(onPontoChange ? { onSnapPointChange: (p: Ponto) => onPontoChange(p) } : {}),
          }
        : {})}
    >
      <Drawer.Portal>
        <Drawer.Backdrop className="ds-veu z-50" />
        <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
          <Drawer.Popup
            className={cn(
              "ds-folha flex w-full max-w-xl flex-col overflow-hidden bg-popover text-corpo shadow-elevacao-3",
              cheia ? "h-dvh" : "max-h-[calc(100dvh-2.75rem)] rounded-t-folha",
              (alta || ajustavel) && !cheia && "h-[calc(100dvh-2.75rem)]",
            )}
          >
            <Drawer.Content className="flex min-h-0 flex-1 flex-col">{children}</Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

/** Alça visual do topo da folha. */
export function FolhaAlca() {
  return (
    <div
      className="mx-auto mt-2.5 mb-3 h-1 w-8 flex-none rounded-pilula bg-contorno"
      aria-hidden="true"
    />
  )
}

/** Fecha a folha sem precisar arrastar. */
export function FolhaFechar({ className }: { className?: string }) {
  return (
    <Drawer.Close
      aria-label="Fechar"
      className={cn("toque grid size-12 flex-none place-items-center rounded-pilula", className)}
    >
      <span className="grid size-9 place-items-center rounded-pilula bg-muted text-foreground">
        <Icon name="close" />
      </span>
    </Drawer.Close>
  )
}

/** Cabeçalho da folha: alça, título, fechar e ação opcional (Limpar). */
export function FolhaCabecalho({
  titulo,
  limpar,
  onLimpar,
  descricao,
}: {
  titulo: string
  /** há o que limpar */
  limpar?: boolean
  onLimpar?: () => void
  descricao?: string
}) {
  return (
    <div className="sticky top-0 z-20 flex-none bg-popover pt-px">
      <FolhaAlca />
      <div className="flex items-center gap-2 pr-3 pb-1 pl-6">
        <Drawer.Title className="disp min-w-0 flex-1 text-titulo-2 text-balance wrap-anywhere">
          {titulo}
        </Drawer.Title>
        {onLimpar && (
          <Botao
            variante="texto"
            tamanho="p"
            onClick={onLimpar}
            aria-hidden={!limpar}
            tabIndex={limpar ? 0 : -1}
            className={cn(!limpar && "invisible")}
          >
            Limpar
          </Botao>
        )}
        <FolhaFechar />
      </div>
      <Drawer.Description
        className={descricao ? "px-6 pb-2 text-corpo-p text-muted-foreground" : "sr-only"}
      >
        {descricao ?? titulo}
      </Drawer.Description>
    </div>
  )
}
