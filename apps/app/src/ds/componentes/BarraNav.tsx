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

/** Barra de navegação de baixo. Tocar na aba atual é com quem usa (voltar ao topo).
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
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-20 flex min-h-20 justify-around bg-barra px-2 pt-3 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_var(--bv-linha)]"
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
              "toque flex min-w-0 flex-1 flex-col items-center gap-1 text-legenda",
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
