import { useLocation, useParams, useRouter } from "@tanstack/react-router"
import { useEffect, useRef } from "react"
import {
  BarraVoltar,
  classeDaLista,
  Esqueleto,
  Estado,
  Lado,
  useDisposicao,
  useRolagemGuardada,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { consumirLinhaPorSeta } from "@/src/navegacao/teclado"
import { usePergunta } from "@/src/perguntas/consulta"
import { mensagemDaFalha, telaDaLeitura } from "@/src/perguntas/estado"
import { voltarDaTela } from "@/src/perguntas/navegacao"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { Conversa } from "./Conversa"
import { AvisoDeFalha, SemConexao } from "./Estados"
import { ListaDePerguntas } from "./ListaDePerguntas"

/**
 * A pergunta (`/pergunta/$id`): daqui a pouco mais de 62,5rem a lista fica ao
 * lado, em coluna própria; abaixo disso é tela cheia com Voltar. A origem
 * guardada devolve a lista com os filtros, e cada coluna guarda a sua rolagem.
 */
export function Pergunta() {
  const parametros = useParams({ strict: false }) as { id?: string }
  const id = typeof parametros.id === "string" ? parametros.id : ""
  const localizacao = useLocation()
  const router = useRouter()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const estado = localizacao.state as { origem?: unknown; origemAtualizada?: unknown }
  const origem = estado.origem
  const origemAtualizada = estado.origemAtualizada === true
  const voltar = () => {
    // Com a lista ao lado, Fechar/Esc sempre vão à lista da mesma seção.
    void voltarDaTela(router, origem, emColuna || origemAtualizada)
  }
  const consulta = usePergunta(id)
  const tela = telaDaLeitura(consulta)
  const caixa = useRef<HTMLDivElement>(null)
  const rolagem = useRolagemGuardada(`pergunta:${id}`, localizacao.pathname)
  const idAberto = consulta.data?.pergunta.id ?? ""

  // O foco entra no título da pergunta ao abrir (teclado e leitor de tela);
  // trocando pela seta, fica na linha da lista.
  useEffect(() => {
    if (idAberto === "" || typeof document === "undefined") return
    if (consumirLinhaPorSeta(idAberto)) return
    const titulo = caixa.current?.querySelector<HTMLElement>("h1")
    if (titulo === null || titulo === undefined) return
    titulo.tabIndex = -1
    titulo.focus({ preventScroll: true })
  }, [idAberto])

  const mostraConversa = id !== "" && tela === "dados" && consulta.data !== undefined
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
        <Conversa
          key={consulta.data.pergunta.id}
          dados={consulta.data}
          origem={origem}
          voltar={voltar}
          emColuna={emColuna}
        />
      </>
    )
  }

  return (
    <div
      ref={caixa}
      className={
        emColuna
          ? "flex h-full min-h-0 gap-6 px-6 pt-4 pb-6"
          : /* a caixa de responder encosta embaixo: a folga da navegação sai da conta */
            "-mx-4 -mt-6 -mb-[calc(var(--bv-altura-barra,5rem)+1rem)] min-w-0"
      }
    >
      {emColuna && (
        <aside
          aria-label="Lista de perguntas"
          className={cn("flex min-h-0 min-w-0 flex-none flex-col", classeDaLista(disposicao))}
        >
          <ListaDePerguntas aoLado aoFechar={voltar} />
        </aside>
      )}
      <Lado aberto className="min-w-0">
        <div
          ref={rolagem.ref}
          onScroll={rolagem.onScroll}
          className={cn("min-w-0", emColuna && "min-h-0 flex-1 overflow-y-auto")}
        >
          {!mostraConversa && (
            <BarraVoltar
              icone={emColuna ? "close" : "arrow_back"}
              rotulo={emColuna ? "Fechar a pergunta" : "Voltar para as perguntas"}
              onVoltar={voltar}
            />
          )}
          {conteudo}
        </div>
      </Lado>
    </div>
  )
}
