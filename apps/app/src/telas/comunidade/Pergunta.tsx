import { useLocation, useParams, useRouter } from "@tanstack/react-router"
import { useEffect, useRef } from "react"
import { BotaoIcone, Esqueleto, Estado } from "@/src/ds"
import { usePergunta } from "@/src/perguntas/consulta"
import { mensagemDaFalha, telaDaLeitura } from "@/src/perguntas/estado"
import { voltarDaTela } from "@/src/perguntas/navegacao"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { Conversa } from "./Conversa"
import { AvisoDeFalha, SemConexao } from "./Estados"
import { ListaDePerguntas } from "./ListaDePerguntas"

/**
 * A pergunta (`/pergunta/$id`): no computador a lista fica ao lado; no celular
 * é tela cheia com Voltar. A origem guardada devolve a lista com os filtros, e
 * a rolagem é restaurada pela moldura das abas.
 */
export function Pergunta() {
  const parametros = useParams({ strict: false }) as { id?: string }
  const id = typeof parametros.id === "string" ? parametros.id : ""
  const localizacao = useLocation()
  const router = useRouter()
  const estado = localizacao.state as { origem?: unknown; origemAtualizada?: unknown }
  const origem = estado.origem
  const origemAtualizada = estado.origemAtualizada === true
  const voltar = () => {
    void voltarDaTela(router, origem, origemAtualizada)
  }
  const consulta = usePergunta(id)
  const tela = telaDaLeitura(consulta)
  const caixa = useRef<HTMLDivElement>(null)
  const idAberto = consulta.data?.pergunta.id ?? ""

  // O foco entra no título da pergunta ao abrir (teclado e leitor de tela).
  useEffect(() => {
    if (idAberto === "" || typeof document === "undefined") return
    const titulo = caixa.current?.querySelector<HTMLElement>("h1")
    if (titulo === null || titulo === undefined) return
    titulo.tabIndex = -1
    titulo.focus({ preventScroll: true })
  }, [idAberto])

  let conteudo = (
    <div className="mx-auto w-full max-w-2xl px-4 pt-2">
      <Esqueleto variante="titulo" className="mb-2" />
      <Esqueleto variante="texto" />
      <Esqueleto variante="cartao" className="mt-4" />
    </div>
  )

  if (id === "") {
    conteudo = (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Pergunta não encontrada"
        descricao="Ela pode ter sido excluída ou não está mais disponível."
        acao="Ver perguntas"
        onAcao={voltar}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela === "indisponivel") {
    conteudo = (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Pergunta não encontrada"
        descricao="Ela pode ter sido excluída ou não está mais disponível."
        acao="Ver perguntas"
        onAcao={voltar}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela === "sem-permissao") {
    conteudo = (
      <Estado
        tipo="sem-permissao"
        titulo="Não foi possível abrir esta pergunta"
        descricao={mensagemDaFalha(consulta.error, "pergunta")}
        acao="Ver perguntas"
        onAcao={voltar}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela === "sem-conexao") {
    conteudo = <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
  } else if (tela === "erro") {
    conteudo = <ErroDeLeitura erro={consulta.error} tentar={() => void consulta.refetch()} />
  } else if (tela === "dados" && consulta.data !== undefined) {
    conteudo = (
      <>
        {consulta.isError && (
          <AvisoDeFalha
            texto={mensagemDaFalha(consulta.error, "pergunta")}
            tentar={() => void consulta.refetch()}
            className="px-4 pt-3"
          />
        )}
        <Conversa key={consulta.data.pergunta.id} dados={consulta.data} origem={origem} />
      </>
    )
  }

  return (
    <div ref={caixa} className="-mx-4 min-w-0 lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <aside className="hidden min-w-0 lg:sticky lg:top-0 lg:block lg:max-h-dvh lg:overflow-y-auto lg:border-r lg:border-linha">
        <ListaDePerguntas aoLado />
      </aside>
      <div className="min-w-0">
        <header className="flex items-center gap-2 px-2 py-2">
          <BotaoIcone icone="arrow_back" rotulo="Voltar para as perguntas" onClick={voltar} />
        </header>
        {conteudo}
      </div>
    </div>
  )
}
