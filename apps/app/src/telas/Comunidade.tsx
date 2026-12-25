import { useLocation, useNavigate } from "@tanstack/react-router"
import { CAMINHO_DAS_CONVERSAS } from "@/src/conversas/navegacao"
import { lerFiltrosDosDesapegos, urlDosDesapegos } from "@/src/desapegos/filtros-url"
import { abrirAnunciar } from "@/src/desapegos/navegacao"
import {
  Botao,
  BotaoIcone,
  Lado,
  ListaEDetalhe,
  Painel,
  Segmentado,
  useDisposicao,
  Vazio,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { usePerguntas } from "@/src/perguntas/consulta"
import { lerFiltrosDaComunidade, urlDaComunidade } from "@/src/perguntas/filtros"
import { irParaPerguntar } from "@/src/perguntas/navegacao"
import { useBairroDaConta } from "@/src/voce/consulta"
import { Desapegos, desapegosDisponiveis } from "./comunidade/Desapegos"
import { ListaDePerguntas } from "./comunidade/ListaDePerguntas"

/**
 * Aba Comunidade: Perguntas e Desapegos, com a aba na URL (`?aba=desapegos`).
 * No computador a lista fica ao lado do detalhe; sem item aberto, o painel ao
 * lado diz para escolher uma pergunta.
 */
export function Comunidade() {
  const navegar = useNavigate()
  const localizacao = useLocation()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const filtros = lerFiltrosDaComunidade(localizacao.searchStr, desapegosDisponiveis)
  const bairroDaConta = useBairroDaConta()
  const lista = usePerguntas(filtros.filtro, filtros.aba !== "desapegos" && filtros.q === "")
  /* lista vazia já tem o botão no meio da tela: o do topo sairia repetido */
  const semPerguntas =
    filtros.q === "" &&
    filtros.filtro !== "resolvidas" &&
    lista.data?.pages.every((pagina) => pagina.perguntas.length === 0) === true
  const cidade = bairroDaConta.data?.cidade ?? ""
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

  const secoes = desapegosDisponiveis ? (
    <Segmentado
      rotulo="Seções da Comunidade"
      ops={[
        ["perguntas", "Perguntas"],
        ["desapegos", "Desapegos"],
      ]}
      valor={filtros.aba}
      onChange={trocarAba}
    />
  ) : null

  return (
    <div className={emColuna ? "flex h-full min-h-0 flex-col" : "-mx-4 min-w-0"}>
      <header
        className={
          emColuna
            ? "flex flex-none flex-wrap items-center gap-6 px-6 pt-6"
            : "flex flex-wrap items-end justify-between gap-2 px-4 pt-2"
        }
      >
        <div className={cn("min-w-0", emColuna && "flex-1")}>
          <h1 className="disp text-titulo-1">Comunidade</h1>
          <p className="mt-1 max-w-[62ch] text-corpo text-muted-foreground">
            {cidade === ""
              ? "Perguntas, respostas e desapegos de quem mora por aqui."
              : `Famílias de ${cidade}`}
          </p>
        </div>
        {emColuna && secoes !== null && <div className="w-72 flex-none">{secoes}</div>}
        <BotaoIcone
          icone="chat"
          rotulo="Conversas"
          onClick={() => void navegar({ href: CAMINHO_DAS_CONVERSAS })}
        />
        {filtros.aba === "desapegos" ? (
          <Botao icone="add" onClick={anunciar}>
            Anunciar desapego
          </Botao>
        ) : (
          !semPerguntas && (
            <Botao icone="add" onClick={perguntar}>
              Fazer uma pergunta
            </Botao>
          )
        )}
      </header>
      {!emColuna && secoes !== null && <div className="flex-none px-4 pt-3">{secoes}</div>}
      <div className={cn("pt-4", emColuna && "flex min-h-0 flex-1 flex-col")}>
        {desapegosDisponiveis && filtros.aba === "desapegos" ? (
          <Desapegos />
        ) : (
          <ListaEDetalhe className={cn(emColuna && "min-h-0 flex-1 px-6 pb-6")}>
            <ListaDePerguntas />
            <Lado aberto={false} className="min-w-0">
              <Painel className="flex h-full min-h-0 flex-1 flex-col bg-card">
                <Vazio
                  icone="forum"
                  titulo="Escolha uma pergunta"
                  texto="A conversa abre aqui, ao lado da lista."
                />
              </Painel>
            </Lado>
          </ListaEDetalhe>
        )}
      </div>
    </div>
  )
}
