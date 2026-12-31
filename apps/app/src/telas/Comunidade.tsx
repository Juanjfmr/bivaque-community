import { useLocation, useNavigate } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { CAMINHO_DAS_CONVERSAS } from "@/src/conversas/navegacao"
import { useCidadeSemDesapegos } from "@/src/desapegos/consulta"
import { lerFiltrosDosDesapegos, urlDosDesapegos } from "@/src/desapegos/filtros-url"
import { abrirAnunciar, irParaFiltrosDosDesapegos } from "@/src/desapegos/navegacao"
import {
  Botao,
  BotaoIcone,
  CampoBusca,
  Lado,
  ListaEDetalhe,
  Painel,
  Segmentado,
  useDisposicao,
  Vazio,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { useCidadeSemPerguntas, usePerguntas } from "@/src/perguntas/consulta"
import { lerFiltrosDaComunidade, urlDaComunidade } from "@/src/perguntas/filtros"
import { irParaFiltrosDaLista, irParaPerguntar } from "@/src/perguntas/navegacao"
import { useBairroDaConta } from "@/src/voce/consulta"
import { CriarFlutuante } from "./CriarFlutuante"
import { Desapegos, desapegosDisponiveis } from "./comunidade/Desapegos"
import { ListaDePerguntas } from "./comunidade/ListaDePerguntas"

/** A busca aberta no topo do celular; o texto mora na URL e a lista responde a ela. */
function BuscaDoTopo({
  id,
  rotulo,
  q,
  aoBuscar,
  aoFechar,
}: {
  id: string
  rotulo: string
  q: string
  aoBuscar: (q: string) => void
  aoFechar: () => void
}) {
  const [texto, setTexto] = useState(q)
  useEffect(() => {
    if (q !== texto.trim()) setTexto(q)
  }, [q, texto])
  const buscar = (valor: string) => {
    setTexto(valor)
    aoBuscar(valor.trim())
  }
  return (
    <div className="flex min-h-14 items-center gap-1">
      <BotaoIcone
        icone="arrow_back"
        rotulo="Fechar busca"
        onClick={() => {
          if (q !== "") buscar("")
          aoFechar()
        }}
        className="-ml-3"
      />
      <CampoBusca
        id={id}
        autoFocus={q === ""}
        valor={texto}
        onChange={buscar}
        rotulo={rotulo}
        placeholder={rotulo}
        className="min-w-0 flex-1"
      />
    </div>
  )
}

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
  const emDesapegos = filtros.aba === "desapegos"
  const lista = usePerguntas("todas", !emDesapegos && filtros.q === "")
  const vazia = useCidadeSemPerguntas(!emDesapegos && filtros.q === "")
  /* cidade que ainda não tem nada: sem duas listas vazias para alternar */
  const semNada = useCidadeSemDesapegos(vazia) && vazia
  const [buscaAberta, setBuscaAberta] = useState(false)
  const dosDesapegos = lerFiltrosDosDesapegos(localizacao.searchStr)
  const termo = emDesapegos ? dosDesapegos.q : filtros.q
  const buscando = !emColuna && (buscaAberta || termo !== "")
  const temPerguntas = lista.data !== undefined && !vazia
  const cidade = lista.data?.pages[0]?.cidade || (bairroDaConta.data?.cidade ?? "")
  const buscar = (q: string) => {
    const caminho = localizacao.pathname
    if (emDesapegos) {
      const novos = { ...dosDesapegos, q }
      void irParaFiltrosDosDesapegos({ navegar, aoLado: false, caminho, novos })
    } else {
      void irParaFiltrosDaLista({ navegar, aoLado: false, caminho, novos: { ...filtros, q } })
    }
  }
  const perguntar = () => {
    void irParaPerguntar({ navegar, origem: urlDaComunidade(filtros) })
  }
  const anunciar = () => {
    void abrirAnunciar({
      navegar,
      origem: urlDosDesapegos(dosDesapegos),
    })
  }
  const trocarAba = (valor: string) => {
    setBuscaAberta(false)
    void navegar({
      href: valor === "desapegos" ? "/comunidade?aba=desapegos" : "/comunidade",
      replace: true,
    })
  }

  const secoes =
    desapegosDisponiveis && !semNada ? (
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

  const topoDoCelular = (
    <header className="bg-background px-4 pt-1 pb-2 [@media(min-height:40rem)]:sticky [@media(min-height:40rem)]:top-0 [@media(min-height:40rem)]:z-20">
      {buscando ? (
        <BuscaDoTopo
          key={filtros.aba}
          id={emDesapegos ? "desapegos-busca" : "perguntas-busca"}
          rotulo={emDesapegos ? "Buscar desapego" : "Buscar pergunta"}
          q={termo}
          aoBuscar={buscar}
          aoFechar={() => setBuscaAberta(false)}
        />
      ) : (
        <div className="flex min-h-14 items-center gap-2">
          <div className="min-w-0 flex-1 wrap-break-word">
            <h1 className="disp text-titulo-2">Comunidade</h1>
            {cidade !== "" && (
              <p
                className={cn(
                  "text-muted-foreground",
                  temPerguntas || emDesapegos ? "text-legenda" : "text-corpo-p",
                )}
              >
                {temPerguntas || emDesapegos ? `Famílias de ${cidade}` : cidade}
              </p>
            )}
          </div>
          <BotaoIcone
            icone="chat"
            rotulo="Conversas"
            onClick={() => void navegar({ href: CAMINHO_DAS_CONVERSAS })}
          />
          {(emDesapegos || temPerguntas) && (
            <BotaoIcone
              icone="search"
              variante="tonal"
              rotulo="Buscar na Comunidade"
              onClick={() => setBuscaAberta(true)}
            />
          )}
        </div>
      )}
      {secoes !== null && <div className="pt-2">{secoes}</div>}
    </header>
  )

  return (
    <div className={emColuna ? "flex h-full min-h-0 flex-col" : "-mx-4 -mt-6 min-w-0"}>
      {emColuna ? (
        <header className="flex flex-none flex-wrap items-center gap-6 px-6 pt-6">
          <div className="min-w-0 flex-1">
            <h1 className="disp text-titulo-1">Comunidade</h1>
            <p className="mt-1 max-w-[62ch] text-corpo text-muted-foreground">
              {cidade === ""
                ? "Perguntas, respostas e desapegos de quem mora por aqui."
                : `Famílias de ${cidade}`}
            </p>
          </div>
          {secoes !== null && <div className="w-72 flex-none">{secoes}</div>}
          <BotaoIcone
            icone="chat"
            rotulo="Conversas"
            onClick={() => void navegar({ href: CAMINHO_DAS_CONVERSAS })}
          />
          {emDesapegos ? (
            <Botao icone="add" onClick={anunciar}>
              Anunciar desapego
            </Botao>
          ) : (
            temPerguntas && (
              <Botao icone="add" onClick={perguntar}>
                Fazer uma pergunta
              </Botao>
            )
          )}
        </header>
      ) : (
        topoDoCelular
      )}
      <div className={cn(emDesapegos && "pt-2", emColuna && "flex min-h-0 flex-1 flex-col pt-4")}>
        {desapegosDisponiveis && emDesapegos ? (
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
      {!buscando && (emDesapegos || temPerguntas) && <CriarFlutuante />}
    </div>
  )
}
