import { useLocation } from "@tanstack/react-router"
import { Fragment, type ReactNode } from "react"
import { Esqueleto } from "@/src/ds"
import { caminhoDeEntrada, decidirAcesso, type RotaDaGuarda } from "@/src/sessao/guarda"
import { falhaDaSessaoSemDado, useSessao } from "@/src/sessao/useSessao"
import { ConviteParaEntrar } from "./ConviteParaEntrar"
import { ErroDeLeitura } from "./ErroDeLeitura"
import { Redirecionar } from "./Redirecionar"

export function GuardaDeAba({ rota, children }: { rota: RotaDaGuarda; children: ReactNode }) {
  const sessao = useSessao()
  const localizacao = useLocation()
  const dados = sessao.data

  if (falhaDaSessaoSemDado(sessao)) {
    return <ErroDeLeitura erro={sessao.error} tentar={() => void sessao.refetch()} />
  }
  if (dados === undefined) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-6">
        <Esqueleto variante="cartao" />
      </div>
    )
  }

  const decisao = decidirAcesso(rota, dados)
  if (decisao.tipo === "ir-para-entrada") {
    return (
      <Redirecionar
        href={caminhoDeEntrada(localizacao.pathname, localizacao.searchStr, decisao.estado)}
      />
    )
  }
  if (decisao.tipo === "convite") {
    return <ConviteParaEntrar caminho={localizacao.pathname} busca={localizacao.searchStr} />
  }
  return (
    <Fragment key={dados.estado === "visitante" ? "visitante" : dados.escopo}>{children}</Fragment>
  )
}
