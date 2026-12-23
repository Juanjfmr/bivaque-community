import { useLocation } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { Esqueleto } from "@/src/ds"
import { decidirAcesso, type RotaDaGuarda } from "@/src/sessao/guarda"
import { useSessao } from "@/src/sessao/useSessao"
import { ConviteParaEntrar } from "./ConviteParaEntrar"
import { ErroDeLeitura } from "./ErroDeLeitura"
import { Redirecionar } from "./Redirecionar"

export function GuardaDeAba({ rota, children }: { rota: RotaDaGuarda; children: ReactNode }) {
  const sessao = useSessao()
  const localizacao = useLocation()

  if (sessao.isError) {
    return <ErroDeLeitura erro={sessao.error} tentar={() => void sessao.refetch()} />
  }
  const dados = sessao.data
  if (dados === undefined) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-6">
        <Esqueleto variante="cartao" />
      </div>
    )
  }

  const decisao = decidirAcesso(rota, dados)
  if (decisao.tipo === "ir-para-entrada") {
    return <Redirecionar href={`/entrar/${decisao.estado}`} />
  }
  if (decisao.tipo === "convite") {
    return <ConviteParaEntrar caminho={localizacao.pathname} busca={localizacao.searchStr} />
  }
  return <>{children}</>
}
