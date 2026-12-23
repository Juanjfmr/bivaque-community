import { useLocation, useNavigate } from "@tanstack/react-router"
import { Botao } from "@/src/ds"
import { lerFiltrosDaComunidade, urlDaComunidade } from "@/src/perguntas/filtros"
import { irParaPerguntar } from "@/src/perguntas/navegacao"
import { ListaDePerguntas } from "./comunidade/ListaDePerguntas"

/** Aba Comunidade: por enquanto só Perguntas. */
export function Comunidade() {
  const navegar = useNavigate()
  const localizacao = useLocation()
  const filtros = lerFiltrosDaComunidade(localizacao.searchStr)
  const perguntar = () => {
    void irParaPerguntar({ navegar, origem: urlDaComunidade(filtros) })
  }

  return (
    <div className="-mx-4 min-w-0">
      <header className="flex flex-wrap items-end justify-between gap-2 px-4 pt-2">
        <div className="min-w-0">
          <h1 className="disp text-titulo-1">Comunidade</h1>
          <p className="mt-1 text-corpo text-muted-foreground">
            Perguntas e respostas de quem mora por aqui.
          </p>
        </div>
        <Botao icone="add" onClick={perguntar}>
          Fazer uma pergunta
        </Botao>
      </header>
      <div className="pt-4">
        <ListaDePerguntas />
      </div>
    </div>
  )
}
