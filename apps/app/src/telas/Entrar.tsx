import { useLocation, useNavigate } from "@tanstack/react-router"
import { type ReactNode, useEffect } from "react"
import { Botao, Esqueleto, Passos, TEXTOS } from "@/src/ds"
import { caminho, FLUXO_F01, type IdDaEtapa } from "@/src/entrada/estrutura/fluxo"
import { decidirAcesso, destinoDoRetorno, passoConhecido } from "@/src/sessao/guarda"
import { useSessao } from "@/src/sessao/useSessao"
import { ErroDeLeitura } from "./ErroDeLeitura"

const PASSOS: Readonly<Record<IdDaEtapa, { titulo: string; descricao: string }>> = {
  conta: { titulo: "Sua conta", descricao: "Entre para continuar." },
  vinculo: { titulo: "Seu vínculo", descricao: "Conte como você se relaciona com a cidade." },
  cidade: { titulo: "Sua cidade", descricao: "Escolha a cidade que você acompanha." },
  grupos: { titulo: "Grupos de interesse", descricao: "Escolha o que você quer acompanhar." },
  inicio: { titulo: "Tudo pronto", descricao: "Sua entrada foi concluída." },
}

function passoDaUrl(caminhoDaTela: string): string | null {
  return caminhoDaTela.startsWith("/entrar/") ? caminhoDaTela.slice("/entrar/".length) : null
}

function TelaDaEntrada({ voltar, children }: { voltar?: () => void; children: ReactNode }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto grid w-full max-w-md gap-4 px-4 pt-4 pb-10">
        {voltar !== undefined && (
          <Botao
            variante="texto"
            icone="arrow_back"
            className="justify-self-start"
            onClick={voltar}
          >
            Voltar
          </Botao>
        )}
        {children}
      </div>
    </div>
  )
}

export function Entrar() {
  const sessao = useSessao()
  const localizacao = useLocation()
  const navegar = useNavigate()
  const estadoNaUrl = passoDaUrl(localizacao.pathname)
  const conhecido = passoConhecido(estadoNaUrl)
  const redirect = (localizacao.search as Readonly<Record<string, unknown>>)["redirect"]
  const retorno = destinoDoRetorno(redirect)

  const dados = sessao.data
  let alvo: string | null = null
  if (dados !== undefined) {
    const decisao = decidirAcesso("entrar", dados)
    if (decisao.tipo === "ir-para-retorno") {
      alvo = retorno
    } else if (dados.estado === "entrada") {
      if (conhecido !== dados.passo) alvo = `/entrar/${dados.passo}`
    } else if (estadoNaUrl !== null && conhecido === null) {
      alvo = "/entrar"
    }
  }

  useEffect(() => {
    if (alvo !== null) void navegar({ href: alvo, replace: true })
  }, [alvo, navegar])

  if (sessao.isError) {
    return (
      <TelaDaEntrada>
        <ErroDeLeitura erro={sessao.error} tentar={() => void sessao.refetch()} />
      </TelaDaEntrada>
    )
  }

  if (dados === undefined || alvo !== null) {
    return (
      <TelaDaEntrada>
        <Esqueleto variante="titulo" />
        <Esqueleto variante="cartao" className="mt-4" />
      </TelaDaEntrada>
    )
  }

  if (dados.estado === "visitante") {
    return (
      <TelaDaEntrada voltar={() => void navegar({ href: retorno })}>
        <h1 className="disp text-titulo-1">Entrar no Bivaque</h1>
        <p className="text-corpo text-muted-foreground">{TEXTOS.ajuda.visitante}</p>
      </TelaDaEntrada>
    )
  }

  if (dados.estado !== "entrada") {
    return (
      <TelaDaEntrada>
        <Esqueleto variante="titulo" />
        <Esqueleto variante="cartao" className="mt-4" />
      </TelaDaEntrada>
    )
  }

  const passo = dados.passo
  const texto = PASSOS[passo]
  const lista = caminho(dados.progresso).filter(
    (id) => FLUXO_F01.find((etapa) => etapa.id === id)?.noProgresso === true,
  )
  const posicao = Math.max(1, lista.indexOf(passo) + 1)
  return (
    <TelaDaEntrada>
      <Passos
        total={Math.max(lista.length, posicao)}
        atual={posicao}
        rotulo="Progresso da entrada"
      />
      <h1 className="disp text-titulo-1">{texto.titulo}</h1>
      <p className="text-corpo text-muted-foreground">{texto.descricao}</p>
    </TelaDaEntrada>
  )
}
