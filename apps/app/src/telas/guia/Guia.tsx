import { Lado, ListaEDetalhe, Painel, useDisposicao, Vazio } from "@/src/ds"
import { ListaDeGuia } from "./ListaDeGuia"

/**
 * O Guia (`/guia`): no computador a lista fica numa coluna e a referência abre
 * ao lado, na rota própria do verbete; no celular é a lista sozinha.
 */
export function Guia() {
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  return (
    <ListaEDetalhe className={emColuna ? "h-full min-h-0 gap-6 px-6 pt-4 pb-6" : "min-w-0"}>
      <ListaDeGuia />
      <Lado aberto={false} className="min-w-0">
        <Painel className="flex h-full min-h-0 flex-1 flex-col bg-card">
          <Vazio
            icone="menu_book"
            titulo="Escolha uma referência"
            texto="A referência do Guia abre aqui, ao lado da lista."
          />
        </Painel>
      </Lado>
    </ListaEDetalhe>
  )
}
