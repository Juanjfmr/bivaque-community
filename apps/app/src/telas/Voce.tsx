import { useLocation, useRouter } from "@tanstack/react-router"
import { lazy, Suspense } from "react"
import { Esqueleto, Folha, FolhaCabecalho, useDisposicao } from "@/src/ds"
import { useSessao } from "@/src/sessao/useSessao"
import { ehSecaoDoVoce, opcaoDaUrl, tituloDaSecao } from "@/src/voce/opcoes"
import { LayoutDeVoce } from "./voce/LayoutDeVoce"
import { Opcao } from "./voce/Opcao"
import { Resumo } from "./voce/Resumo"
import { OpcaoNaFolha } from "./voce/TituloDaOpcao"

const ApagarConta = lazy(() =>
  import("./voce/ApagarConta").then((modulo) => ({ default: modulo.ApagarConta })),
)

/** `/apagar-conta`: a exclusão precisa ficar fora da guarda das abas. */
export function P() {
  return (
    <Suspense
      fallback={
        <main className="h-full overflow-y-auto bg-background">
          <div
            className="mx-auto grid w-full max-w-2xl gap-3 px-4 pt-6"
            role="status"
            aria-label="Carregando"
          >
            <Esqueleto variante="titulo" />
            <Esqueleto variante="cartao" />
          </div>
        </main>
      }
    >
      <ApagarConta />
    </Suspense>
  )
}

/**
 * Casca do Você (`/voce`): o resumo abre na raiz e cada opção é um `?opcao=`
 * que carrega só a sua tela. No celular ela é uma folha por cima do resumo; no
 * computador fica ao lado da lista de opções. Quem ainda não tem conta não tem
 * resumo para ficar atrás: a Ajuda abre como página.
 */
export function Voce() {
  const localizacao = useLocation()
  const router = useRouter()
  const { umaColuna } = useDisposicao()
  const temConta = useSessao().data?.estado === "conta"
  const opcao = opcaoDaUrl(localizacao.pathname, localizacao.searchStr)
  const secao = ehSecaoDoVoce(opcao) ? opcao : null

  if (umaColuna && (temConta || secao === null)) {
    /* volta para quem abriu; link direto cai no resumo */
    const fechar = () => {
      if (router.history.canGoBack()) router.history.back()
      else void router.navigate({ href: "/voce", replace: true })
    }
    return (
      <LayoutDeVoce>
        <div inert={secao !== null}>
          <Resumo />
        </div>
        {secao !== null && (
          <Folha aberta alta={secao === "contribuicoes"} onFechar={fechar}>
            <div
              key={secao}
              className="min-h-0 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]"
            >
              <FolhaCabecalho titulo={tituloDaSecao(secao)} />
              <OpcaoNaFolha value={true}>
                <Opcao nome={secao} />
              </OpcaoNaFolha>
            </div>
          </Folha>
        )}
      </LayoutDeVoce>
    )
  }
  return (
    <LayoutDeVoce comVoltar={secao !== null}>
      {secao === null ? <Resumo /> : <Opcao nome={secao} />}
    </LayoutDeVoce>
  )
}
