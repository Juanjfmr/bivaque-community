import type { LugarDaLista } from "@/lib/dados/lugares"
import { fontesDosLugares } from "@/src/busca/locais"
import { Botao } from "@/src/ds"
import { AvisoDaFonte, LinhaDoLugar } from "@/src/telas/lugares/LinhaDoLugar"

/** Saúde e escolas dentro de uma busca: os primeiros e o caminho para todos. */
export function LugaresDaBusca({
  lugares,
  total,
  termo,
  max,
  aoVerTodos,
  aoAbrir,
}: {
  lugares: readonly LugarDaLista[]
  /** quantos combinam ao todo: a busca traz só os primeiros */
  total: number
  termo: string
  max: number
  aoVerTodos: () => void
  aoAbrir: (id: string) => void
}) {
  return (
    <section aria-label="Saúde e escolas" className="px-4 pt-4">
      <h2 className="disp text-titulo-3 leading-7">Saúde e escolas</h2>
      <div className="divide-y divide-linha">
        {lugares.slice(0, max).map((lugar) => (
          <div key={lugar.id}>
            <LinhaDoLugar lugar={lugar} termo={termo} aoAbrir={() => aoAbrir(lugar.id)} />
          </div>
        ))}
      </div>
      {total > max && (
        <Botao variante="tonal" iconeDireita="arrow_forward" className="mt-2" onClick={aoVerTodos}>
          {`Ver os ${total.toLocaleString("pt-BR")} lugares`}
        </Botao>
      )}
      <AvisoDaFonte fontes={fontesDosLugares(lugares)} className="pt-3" />
    </section>
  )
}
