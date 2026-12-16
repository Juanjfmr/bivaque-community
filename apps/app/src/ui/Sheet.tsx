import { Drawer } from "@base-ui/react/drawer"
import { type ReactNode, useSyncExternalStore } from "react"
import { Icon } from "./Icon"

const LARGO = "(min-width: 768px)"

function useLargo(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const consulta = window.matchMedia(LARGO)
      consulta.addEventListener("change", avisar)
      return () => consulta.removeEventListener("change", avisar)
    },
    () => window.matchMedia(LARGO).matches,
    () => false,
  )
}

export type SheetProps = {
  aberto: boolean
  aoMudar: (aberto: boolean) => void
  titulo: string
  descricao?: string
  children: ReactNode
  /** Rodapé fixo com as ações (Button). */
  acoes?: ReactNode
}

/**
 * Folha: de baixo no celular (arrastar para fechar, alça visível, safe-area),
 * lateral a partir de 768 px. Foco preso, Esc e clique fora fecham.
 */
export function Sheet({ aberto, aoMudar, titulo, descricao, children, acoes }: SheetProps) {
  const largo = useLargo()
  return (
    <Drawer.Root open={aberto} onOpenChange={aoMudar} swipeDirection={largo ? "right" : "down"}>
      <Drawer.Portal>
        <Drawer.Backdrop className="bv-sheet__fundo" />
        <Drawer.Viewport className="bv-sheet__area" data-lado={largo ? "direita" : "baixo"}>
          <Drawer.Popup className="bv-sheet" data-lado={largo ? "direita" : "baixo"}>
            {largo ? null : <span className="bv-sheet__alca" aria-hidden="true" />}
            <Drawer.Content className="bv-sheet__conteudo">
              <header className="bv-sheet__topo">
                <Drawer.Title className="bv-h2">{titulo}</Drawer.Title>
                <Drawer.Close className="bv-icon-button" aria-label="Fechar">
                  <Icon nome="fechar" />
                </Drawer.Close>
              </header>
              {descricao ? (
                <Drawer.Description className="bv-body-sm bv-sheet__descricao">
                  {descricao}
                </Drawer.Description>
              ) : null}
              <div className="bv-sheet__corpo">{children}</div>
              {acoes ? <footer className="bv-sheet__acoes">{acoes}</footer> : null}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
