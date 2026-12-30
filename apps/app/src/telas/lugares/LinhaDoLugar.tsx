import type { LugarDaLista } from "@/lib/dados/lugares"
import { iconeDoLugar, resumoDoLugar } from "@/src/busca/locais"
import { AreaToque, Icon } from "@/src/ds"

/** Um lugar da lista oficial: tipo, bairro e o que faz, com o que a pessoa procurou primeiro. */
export function LinhaDoLugar({
  lugar,
  termo,
  escolhida,
  aoAbrir,
}: {
  lugar: LugarDaLista
  termo: string
  /** a especialidade ou etapa do filtro */
  escolhida?: string
  aoAbrir: () => void
}) {
  return (
    <AreaToque onClick={aoAbrir} className="flex items-center gap-3 rounded-grande py-3">
      <span className="grid size-14 flex-none place-items-center rounded-grande bg-secondary text-secondary-foreground">
        <Icon name={iconeDoLugar(lugar)} />
      </span>
      <span className="min-w-0 flex-1 wrap-break-word">
        <b className="line-clamp-2 text-corpo font-semibold">{lugar.nome}</b>
        <span className="block text-corpo-p text-muted-foreground">
          {[lugar.tipo + (lugar.sus ? " do SUS" : ""), lugar.bairro].filter(Boolean).join(", ")}
        </span>
        {lugar.faz.length > 0 && (
          <span className="block truncate text-corpo-p text-muted-foreground">
            {resumoDoLugar(lugar, termo, escolhida)}
          </span>
        )}
      </span>
      <Icon name="chevron_right" className="text-muted-foreground" />
    </AreaToque>
  )
}

/** De onde veio a lista. A fonte é a que cada lugar trouxe, nunca escrita à mão. */
export function AvisoDaFonte({ fontes, className }: { fontes: string; className: string }) {
  return (
    <p className={`flex items-start gap-2 text-corpo-p text-muted-foreground ${className}`}>
      <Icon name="info" className="flex-none text-primary" />
      <span className="min-w-0">
        Lista oficial: {fontes}. Os lugares ainda não confirmaram os dados nem o telefone: ligue
        antes de ir.
      </span>
    </p>
  )
}
