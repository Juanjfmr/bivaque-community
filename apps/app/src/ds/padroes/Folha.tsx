import { Drawer } from "@base-ui/react/drawer"
import { createContext, type ReactNode, useContext, useState } from "react"
import { cn } from "../cn"
import { Botao } from "../componentes/Botao"
import { Icon } from "../componentes/Icon"

type Ponto = string | number | null

const PONTOS = [0.55, 0.94]
/* a alça vira botão quando a folha tem dois pontos de parada */
const Ajuste = createContext<{ ampliada: boolean; alternar: () => void } | null>(null)

/** Uma folha de baixo para tudo (filtros, ajustes, criar). Puxar para baixo fecha. */
export function Folha({
  aberta,
  onFechar,
  ajustavel,
  alta,
  cheia,
  ponto,
  onPontoChange,
  noComputador = "centro",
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
  /** em tela larga: diálogo no centro ou painel do lado direito */
  noComputador?: "centro" | "lado"
  children: ReactNode
}) {
  const [interno, setInterno] = useState<Ponto>(0.55)
  const atual = ponto !== undefined ? ponto : interno
  const mudar = (p: Ponto) => {
    setInterno(p)
    onPontoChange?.(p)
  }
  return (
    <Drawer.Root
      open={aberta}
      onOpenChange={(o) => {
        if (o) return
        setInterno(0.55)
        onFechar()
      }}
      /* sempre controlado: a mesma folha pode abrir ajustável ou não */
      {...(ajustavel ? { snapPoints: PONTOS } : {})}
      snapPoint={ajustavel ? atual : null}
      onSnapPointChange={mudar}
    >
      <Drawer.Portal>
        <Drawer.Backdrop className="ds-veu z-50" data-paradas={ajustavel || undefined} />
        <Drawer.Viewport
          className={cn(
            "fixed inset-0 z-50 flex items-end justify-center",
            noComputador === "centro" ? "lg:items-center" : "lg:items-stretch lg:justify-end",
          )}
        >
          <Drawer.Popup
            className={cn(
              "ds-folha flex w-full max-w-xl flex-col overflow-hidden bg-popover text-corpo shadow-elevacao-3",
              cheia ? "h-dvh" : "max-h-[calc(100dvh-2.75rem)] rounded-t-folha",
              (alta || ajustavel) && !cheia && "h-[calc(100dvh-2.75rem)]",
              /* parada em 55%: o que fica abaixo da tela vira recuo, e o fim continua à vista */
              ajustavel && "pb-(--drawer-snap-point-offset) lg:pb-0",
              noComputador === "centro"
                ? "ds-folha-centro lg:h-auto lg:max-h-[calc(100dvh-4rem)] lg:rounded-folha"
                : "ds-folha-lado lg:h-dvh lg:max-h-dvh lg:max-w-md lg:rounded-none",
            )}
          >
            <Drawer.Content className="flex min-h-0 flex-1 flex-col">
              <Ajuste.Provider
                value={
                  ajustavel
                    ? {
                        ampliada: atual === 0.94,
                        alternar: () => mudar(atual === 0.94 ? 0.55 : 0.94),
                      }
                    : null
                }
              >
                {children}
              </Ajuste.Provider>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

/** Alça visual do topo da folha. */
export function FolhaAlca() {
  const ajuste = useContext(Ajuste)
  if (ajuste) {
    return (
      <button
        type="button"
        aria-label={ajuste.ampliada ? "Reduzir folha" : "Ampliar folha"}
        onClick={ajuste.alternar}
        className="toque mx-auto grid min-h-12 w-24 flex-none place-items-center rounded-pilula lg:hidden"
      >
        <span className="h-1 w-8 rounded-pilula bg-contorno" />
      </button>
    )
  }
  return (
    <div
      className="mx-auto mt-2 mb-3 h-1 w-8 flex-none rounded-pilula bg-contorno lg:invisible"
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
    <div className="sticky top-0 z-20 flex-none bg-popover">
      <FolhaAlca />
      <div className="flex items-center gap-2 pr-3 pb-1 pl-6">
        <Drawer.Title className="disp min-w-0 flex-1 text-titulo-2 text-balance wrap-break-word">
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
