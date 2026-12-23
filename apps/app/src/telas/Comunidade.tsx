import { useLocation, useNavigate } from "@tanstack/react-router"
import { lerFiltrosDosDesapegos, urlDosDesapegos } from "@/src/desapegos/filtros-url"
import { abrirAnunciar } from "@/src/desapegos/navegacao"
import { Botao, Segmentado } from "@/src/ds"
import { lerFiltrosDaComunidade, urlDaComunidade } from "@/src/perguntas/filtros"
import { irParaPerguntar } from "@/src/perguntas/navegacao"
import { Desapegos, desapegosDisponiveis } from "./comunidade/Desapegos"
import { ListaDePerguntas } from "./comunidade/ListaDePerguntas"

/**
 * Aba Comunidade: Perguntas e Desapegos, com a aba na URL (`?aba=desapegos`).
 * Enquanto a tela de Desapegos não existisse, aparecia só Perguntas; agora as
 * duas abas existem e a ação principal muda com a aba.
 */
export function Comunidade() {
  const navegar = useNavigate()
  const localizacao = useLocation()
  const filtros = lerFiltrosDaComunidade(localizacao.searchStr, desapegosDisponiveis)
  const perguntar = () => {
    void irParaPerguntar({ navegar, origem: urlDaComunidade(filtros) })
  }
  const anunciar = () => {
    void abrirAnunciar({
      navegar,
      origem: urlDosDesapegos(lerFiltrosDosDesapegos(localizacao.searchStr)),
    })
  }
  const trocarAba = (valor: string) => {
    void navegar({
      href: valor === "desapegos" ? "/comunidade?aba=desapegos" : "/comunidade",
      replace: true,
    })
  }

  return (
    <div className="-mx-4 min-w-0">
      <header className="flex flex-wrap items-end justify-between gap-2 px-4 pt-2">
        <div className="min-w-0">
          <h1 className="disp text-titulo-1">Comunidade</h1>
          <p className="mt-1 text-corpo text-muted-foreground">
            Perguntas, respostas e desapegos de quem mora por aqui.
          </p>
        </div>
        {filtros.aba === "desapegos" ? (
          <Botao icone="add" onClick={anunciar}>
            Anunciar desapego
          </Botao>
        ) : (
          <Botao icone="add" onClick={perguntar}>
            Fazer uma pergunta
          </Botao>
        )}
      </header>
      {desapegosDisponiveis && (
        <div className="px-4 pt-3">
          <Segmentado
            rotulo="Seções da Comunidade"
            ops={[
              ["perguntas", "Perguntas"],
              ["desapegos", "Desapegos"],
            ]}
            valor={filtros.aba}
            onChange={trocarAba}
          />
        </div>
      )}
      <div className="pt-4">
        {desapegosDisponiveis && filtros.aba === "desapegos" ? <Desapegos /> : <ListaDePerguntas />}
      </div>
    </div>
  )
}
