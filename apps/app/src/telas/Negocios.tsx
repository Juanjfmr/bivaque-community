import { Lado, ListaEDetalhe, Painel, useDisposicao, Vazio } from "@/src/ds"
import { ListaDeNegocios } from "./negocios/Lista"

/**
 * Aba Negócios (`/negocios`): no computador a lista fica numa coluna e a
 * página do negócio abre ao lado, na rota da ficha.
 */
export function Negocios() {
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  return (
    <ListaEDetalhe
      className={emColuna ? "h-full min-h-0 gap-6 px-6 pt-4 pb-6" : "-mx-4 -mt-6 min-w-0"}
    >
      <ListaDeNegocios />
      <Lado aberto={false} className="min-w-0">
        <Painel className="flex h-full min-h-0 flex-1 flex-col bg-card">
          <Vazio
            icone="storefront"
            titulo="Escolha um negócio"
            texto="A página do negócio abre aqui, ao lado da lista."
          />
        </Painel>
      </Lado>
    </ListaEDetalhe>
  )
}
