import { useEffect, useRef } from "react"
import { cn } from "../cn"
import { vibrar } from "../tokens/toque"
import { Icon, type NomeIcone } from "./Icon"

export type AbaNav = {
  id: string
  icone: NomeIcone
  rotulo: string
  /** quantidade de novidades na aba */
  novas?: number | undefined
}

/** Navegação principal: embaixo no celular, menu lateral em tela larga (a tela reserva `lg:pl-[var(--bv-largura-barra,7rem)]`). Tocar na aba atual é com quem usa (voltar ao topo).
 *  Troca repetida o dia todo: a pílula aparece na aba, sem deslizar. */
export function BarraNav({
  abas,
  atual,
  aoTrocar,
}: {
  abas: AbaNav[]
  atual: string
  aoTrocar: (id: string) => void
}) {
  const barra = useRef<HTMLElement>(null)
  /* quanto a barra ocupa embaixo, para o aviso rápido ficar acima dela */
  useEffect(() => {
    const nav = barra.current
    if (!nav) return
    const raiz = document.documentElement.style
    const medir = () => {
      const deitada = nav.offsetWidth > nav.offsetHeight
      raiz.setProperty("--bv-altura-barra", deitada ? `${nav.offsetHeight}px` : "0px")
    }
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(nav)
    return () => {
      observador.disconnect()
      raiz.removeProperty("--bv-altura-barra")
    }
  }, [])
  return (
    <nav
      ref={barra}
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-30 grid min-h-20 grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] bg-barra px-2 pt-3 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_var(--bv-linha)] lg:top-0 lg:right-auto lg:flex lg:w-28 lg:flex-col lg:justify-start lg:gap-2 lg:overflow-y-auto lg:pt-4 lg:shadow-[1px_0_0_var(--bv-linha)]"
    >
      {abas.map((a) => {
        const on = a.id === atual
        const novas = a.novas ?? 0
        return (
          <button
            key={a.id}
            type="button"
            aria-current={on ? "page" : undefined}
            onClick={() => {
              vibrar(6)
              aoTrocar(a.id)
            }}
            className={cn(
              "toque flex min-h-12 min-w-0 flex-col items-center gap-1 text-center text-legenda wrap-anywhere",
              on ? "font-bold text-foreground" : "font-medium text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "relative grid h-8 w-15 place-items-center rounded-grande",
                on && "bg-secondary",
              )}
            >
              <Icon name={a.icone} fill={on} className={cn(on && "text-primary")} />
              {novas > 0 && (
                <span
                  className="absolute top-0.5 right-3 size-2.5 rounded-pilula bg-fechado ring-2 ring-barra"
                  aria-hidden="true"
                />
              )}
            </span>
            {a.rotulo}
            {novas > 0 && (
              <span className="sr-only">, {novas === 1 ? "1 novidade" : `${novas} novidades`}</span>
            )}
          </button>
        )
      })}
    </nav>
  )
}
