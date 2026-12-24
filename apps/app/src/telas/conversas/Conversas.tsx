import { useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { juntarCaixa, useCaixaDeConversas } from "@/src/conversas/consulta"
import {
  acaoDePermissao,
  avisaComDados,
  escondeDadosPorPermissao,
  estadoDaFalha,
  mensagemDaFalha,
  pausadaSemDado,
} from "@/src/conversas/estado"
import { caminhoDaConversa, caminhoDosDesapegos } from "@/src/conversas/navegacao"
import {
  BotaoIcone,
  classeDaLista,
  Esqueleto,
  Estado,
  Lado,
  ListaEDetalhe,
  Painel,
  TEXTOS,
  useDisposicao,
  useRolagemGuardada,
  useTeclado,
  Vazio,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { limparLinhaPorSeta } from "@/src/navegacao/teclado"
import { caminhoDeEntrada } from "@/src/sessao/guarda"
import { AvisoDeFalha, SemConexao } from "./Estados"
import { ListaDeConversas, VerMaisConversas } from "./ListaDeConversas"
import { estadoComOrigemDaCaixa } from "./origem"

/**
 * A caixa de conversas (`/conversas`): nome público, última mensagem, hora e
 * não lida; paginação por cursor e vazio que leva aos Desapegos.
 */
export function Conversas() {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const router = useRouter()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const voltar = () => {
    const podeVoltar = router.history.canGoBack === undefined || router.history.canGoBack()
    if (podeVoltar) router.history.back()
    else void navegar({ href: "/comunidade", replace: true })
  }
  const consulta = useCaixaDeConversas()
  const esconder = escondeDadosPorPermissao(consulta)
  const caixaBruta = consulta.data === undefined ? null : juntarCaixa(consulta.data.pages)
  const caixa = esconder ? null : caixaBruta
  const erroGeral = caixa === null && consulta.isError ? consulta.error : null
  const pausada = caixa === null && !consulta.isError && pausadaSemDado(consulta)
  const carregando = caixa === null && !consulta.isError && !pausada
  const erroReleitura = caixa !== null && avisaComDados(consulta) ? consulta.error : null
  const erroPagina = caixa !== null && consulta.isFetchNextPageError ? consulta.error : null
  const rolagem = useRolagemGuardada("conversas:caixa", localizacao.pathname)

  const irParaDesapegos = () => {
    void navegar({ href: caminhoDosDesapegos() })
  }
  const abrir = (id: string, pelaSeta = false) => {
    if (!pelaSeta) limparLinhaPorSeta()
    const caminho = caminhoDaConversa(id)
    if (caminho === null) return
    void navegar({
      href: caminho,
      state: (anterior: unknown) => estadoComOrigemDaCaixa(anterior),
    })
  }
  useTeclado(caixa?.conversas.map((conversa) => conversa.id) ?? [], "", abrir, undefined, emColuna)

  let conteudo: ReactNode = null
  if (carregando) {
    conteudo = (
      <div className="grid gap-2 px-4 pt-3" role="status" aria-label="Carregando conversas">
        <Esqueleto variante="linha" />
        <Esqueleto variante="linha" />
        <Esqueleto variante="linha" />
      </div>
    )
  } else if (pausada) {
    conteudo = <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
  } else if (erroGeral !== null) {
    if (esconder || estadoDaFalha(erroGeral) === "sem-permissao") {
      const acao = acaoDePermissao(erroGeral)
      conteudo = (
        <Estado
          tipo="sem-permissao"
          titulo="Não foi possível abrir suas conversas"
          descricao={mensagemDaFalha(erroGeral, "caixa")}
          acao={acao === "entrar" ? TEXTOS.acoes.entrar : "Ver desapegos"}
          onAcao={() => {
            if (acao === "entrar") {
              void navegar({
                href: caminhoDeEntrada(localizacao.pathname, localizacao.searchStr),
              })
            } else {
              irParaDesapegos()
            }
          }}
          className="mx-auto max-w-2xl"
        />
      )
    } else if (estadoDaFalha(erroGeral) === "sem-conexao") {
      conteudo = <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
    } else {
      conteudo = (
        <Estado
          tipo="erro"
          titulo="Não carregou"
          descricao={mensagemDaFalha(erroGeral, "caixa")}
          acao={TEXTOS.acoes.tentarDeNovo}
          onAcao={() => void consulta.refetch()}
          className="mx-auto max-w-2xl"
        />
      )
    }
  } else if (caixa !== null && caixa.conversas.length === 0) {
    const temMais = consulta.hasNextPage
    conteudo = (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Nenhuma conversa ainda"
        descricao={
          temMais
            ? "Carregue mais conversas para continuar procurando."
            : "Quando você tiver interesse em um desapego, a conversa com quem anunciou aparece aqui."
        }
        acao={temMais ? "Ver mais conversas" : "Ver desapegos"}
        onAcao={temMais ? () => void consulta.fetchNextPage() : irParaDesapegos}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (caixa !== null) {
    conteudo = (
      <>
        {erroReleitura !== null && (
          <AvisoDeFalha
            texto={mensagemDaFalha(erroReleitura, "caixa")}
            tentar={() => void consulta.refetch()}
            className="px-4 pt-3"
          />
        )}
        <ListaDeConversas conversas={caixa.conversas} aoAbrir={abrir} className="mt-3" />
        {erroPagina !== null && (
          <p role="alert" className="px-4 pt-3 text-corpo-p text-fechado">
            Não foi possível carregar mais conversas.
          </p>
        )}
        {(consulta.hasNextPage || erroPagina !== null) && (
          <VerMaisConversas
            rotulo={consulta.hasNextPage ? "Ver mais conversas" : TEXTOS.acoes.tentarDeNovo}
            carregando={consulta.isFetchingNextPage}
            aoVerMais={() => void consulta.fetchNextPage()}
          />
        )}
      </>
    )
  }

  return (
    <ListaEDetalhe
      className={emColuna ? "h-full min-h-0 gap-6 px-6 pt-4 pb-6" : "-mx-4 min-w-0 pb-4"}
    >
      <section
        aria-label="Conversas"
        data-lista=""
        className={cn(
          "min-w-0",
          emColuna && cn("flex h-full min-h-0 flex-none flex-col", classeDaLista(disposicao)),
        )}
      >
        <header className={cn("px-4 pt-2", emColuna && "flex-none px-0 pt-0 pb-2")}>
          <div className="flex items-center gap-1">
            {!emColuna && <BotaoIcone icone="arrow_back" rotulo="Voltar" onClick={voltar} />}
            <h1 className="disp min-w-0 text-titulo-1">Conversas</h1>
          </div>
          <p className="mt-1 text-corpo text-muted-foreground">
            Suas conversas sobre anúncios e assuntos da comunidade.
          </p>
        </header>
        <div
          ref={rolagem.ref}
          data-rolagem-lista=""
          onScroll={rolagem.onScroll}
          className={cn("min-w-0", emColuna && "min-h-0 flex-1 overflow-y-auto")}
        >
          {conteudo}
        </div>
      </section>
      <Lado aberto={false} className="min-w-0">
        <Painel className="flex h-full min-h-0 flex-1 flex-col bg-card">
          <Vazio
            icone="chat"
            titulo="Escolha uma conversa"
            texto="As mensagens abrem aqui, ao lado da lista."
          />
        </Painel>
      </Lado>
    </ListaEDetalhe>
  )
}
