import { useLocation } from "@tanstack/react-router"
import { lazy, Suspense } from "react"
import { Esqueleto } from "@/src/ds"
import { ehSecaoDoVoce, opcaoDaUrl } from "@/src/voce/opcoes"
import { LayoutDeVoce } from "./voce/LayoutDeVoce"
import { Opcao } from "./voce/Opcao"
import { Resumo } from "./voce/Resumo"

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
 * que carrega só a sua tela, com a lista de opções ao lado no computador.
 */
export function Voce() {
  const localizacao = useLocation()
  const opcao = opcaoDaUrl(localizacao.pathname, localizacao.searchStr)
  const secao = ehSecaoDoVoce(opcao) ? opcao : null
  return (
    <LayoutDeVoce comVoltar={secao !== null}>
      {secao === null ? <Resumo /> : <Opcao nome={secao} />}
    </LayoutDeVoce>
  )
}
