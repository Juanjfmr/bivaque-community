import { useLocation } from "@tanstack/react-router"
import { Fragment, lazy, type ReactNode, Suspense } from "react"
import { Esqueleto } from "@/src/ds"
import { caminhoDeEntrada, decidirAcesso, type RotaDaGuarda } from "@/src/sessao/guarda"
import { falhaDaSessaoSemDado, useSessao } from "@/src/sessao/useSessao"
import { Redirecionar } from "./Redirecionar"

// Estados de exceção da porta entram sob demanda: não pesam na abertura do app.
const ConviteParaEntrar = lazy(() =>
  import("./ConviteParaEntrar").then((modulo) => ({ default: modulo.ConviteParaEntrar })),
)
const ErroDeLeitura = lazy(() =>
  import("./ErroDeLeitura").then((modulo) => ({ default: modulo.ErroDeLeitura })),
)

const conteudoCarregando = (
  <div className="mx-auto w-full max-w-2xl px-4 pt-6">
    <Esqueleto variante="cartao" />
  </div>
)

function RolavelDaGuarda({ children }: { children: ReactNode }) {
  return <div className="h-full min-h-0 overflow-y-auto">{children}</div>
}

export function GuardaDeAba({ rota, children }: { rota: RotaDaGuarda; children: ReactNode }) {
  const sessao = useSessao()
  const localizacao = useLocation()
  const dados = sessao.data

  if (falhaDaSessaoSemDado(sessao)) {
    return (
      <RolavelDaGuarda>
        <Suspense fallback={conteudoCarregando}>
          <ErroDeLeitura erro={sessao.error} tentar={() => void sessao.refetch()} />
        </Suspense>
      </RolavelDaGuarda>
    )
  }
  if (dados === undefined) return <RolavelDaGuarda>{conteudoCarregando}</RolavelDaGuarda>

  const decisao = decidirAcesso(rota, dados, localizacao.searchStr)
  if (decisao.tipo === "ir-para-entrada") {
    return (
      <Redirecionar
        href={caminhoDeEntrada(localizacao.pathname, localizacao.searchStr, decisao.estado)}
      />
    )
  }
  if (decisao.tipo === "convite") {
    return (
      <RolavelDaGuarda>
        <Suspense fallback={conteudoCarregando}>
          <ConviteParaEntrar caminho={localizacao.pathname} busca={localizacao.searchStr} />
        </Suspense>
      </RolavelDaGuarda>
    )
  }
  return (
    <Fragment key={dados.estado === "visitante" ? "visitante" : dados.escopo}>{children}</Fragment>
  )
}
