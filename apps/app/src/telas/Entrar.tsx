import { Capacitor } from "@capacitor/core"
import { useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate } from "@tanstack/react-router"
import { lazy, type ReactElement, Suspense, useEffect, useRef, useState } from "react"
import { Botao, ErroDoCampo, Esqueleto, Estado } from "@/src/ds"
import { mensagemDaFalha } from "@/src/entrada/respostas"
import { encerrarRespostas, esquecerRespostas } from "@/src/entrada/respostas-iniciais"
import { retornoValido } from "@/src/entrada/retorno"
import { FalhaDaEntrada } from "@/src/entrada/servidor"
import { navegacaoDoRetorno } from "@/src/sessao/entrada-destinos"
import { useConectado } from "@/src/sessao/rede"
import { sairDaContaNoApp } from "@/src/sessao/sair"
import { falhaDaSessaoSemDado, useSessao } from "@/src/sessao/useSessao"
import { ErroDeLeitura } from "./ErroDeLeitura"
import { Conta } from "./entrada/Conta"
import { EntradaAutenticada } from "./entrada/EntradaAutenticada"
import { MolduraDaEntrada } from "./entrada/MolduraDaEntrada"
import { PalcoDaEntrada } from "./entrada/PalcoDaEntrada"

// A folha da entrada entra sob demanda; depois de aberta uma vez, fica montada
// acima da troca de estado da tela para não ser desmontada no meio do envio.
const AjudaDaEntrada = lazy(() =>
  import("./ajuda/AjudaDaEntrada").then((modulo) => ({ default: modulo.AjudaDaEntrada })),
)

export function Entrar() {
  return (
    <PalcoDaEntrada>
      <PassoDaEntrada />
    </PalcoDaEntrada>
  )
}

/** Qual tela da entrada aparece agora, pelo que a sessão diz. */
export function PassoDaEntrada() {
  const sessao = useSessao()
  const localizacao = useLocation()
  const navegar = useNavigate()
  const cliente = useQueryClient()
  const conectado = useConectado()
  const [erroAoSair, setErroAoSair] = useState("")
  const [saindo, setSaindo] = useState(false)
  const [ajudaAberta, setAjudaAberta] = useState(false)
  const [ajudaCarregada, setAjudaCarregada] = useState(false)
  const busca = localizacao.search as Readonly<Record<string, unknown>>
  const redirect = retornoValido(typeof busca["redirect"] === "string" ? busca["redirect"] : null)
  const retorno = navegacaoDoRetorno(redirect, Capacitor.isNativePlatform())
  const dados = sessao.data
  const atualizar = () => sessao.refetch({ throwOnError: true })
  const estado = dados?.estado
  const escopo = dados?.estado === "conta" ? dados.escopo : ""
  const abriu = useRef(false)
  const naEntrada =
    localizacao.pathname === "/entrar" || localizacao.pathname.startsWith("/entrar/")

  useEffect(() => {
    if (!naEntrada || estado !== "conta" || abriu.current) return
    abriu.current = true
    // O pedido feito antes da conta abre o app já na resposta; um retorno na URL vale mais.
    const pedido = encerrarRespostas(escopo)
    if (retorno.completa) window.location.replace(retorno.href)
    else void navegar({ href: redirect === null && pedido ? pedido : retorno.href, replace: true })
  }, [naEntrada, estado, escopo, redirect, retorno.completa, retorno.href, navegar])

  async function sair() {
    setSaindo(true)
    setErroAoSair("")
    try {
      await sairDaContaNoApp(cliente)
      esquecerRespostas()
    } catch (falha) {
      setErroAoSair(mensagemDaFalha(falha, "Não foi possível sair da conta. Tente de novo."))
    } finally {
      setSaindo(false)
    }
  }

  const abrirAjuda = () => {
    setAjudaCarregada(true)
    setAjudaAberta(true)
  }
  const folhaDeAjuda = ajudaCarregada ? (
    <Suspense fallback={null}>
      <AjudaDaEntrada aberta={ajudaAberta} onFechar={() => setAjudaAberta(false)} />
    </Suspense>
  ) : null
  const comFolha = (tela: ReactElement): ReactElement =>
    folhaDeAjuda === null ? (
      tela
    ) : (
      <>
        {tela}
        {folhaDeAjuda}
      </>
    )

  if (!dados && !conectado && !saindo) {
    return comFolha(
      <MolduraDaEntrada
        passo="sem-conexao"
        ajuda
        aoAbrirAjuda={abrirAjuda}
        titulo="Sem conexão"
        descricao="Volte à internet para continuar sua entrada."
      >
        <Botao cheio onClick={() => void sessao.refetch()}>
          Tentar de novo
        </Botao>
      </MolduraDaEntrada>,
    )
  }

  if (falhaDaSessaoSemDado(sessao)) {
    if (sessao.error instanceof FalhaDaEntrada && sessao.error.status === 403) {
      return comFolha(
        <MolduraDaEntrada
          passo="permissao"
          ajuda
          aoAbrirAjuda={abrirAjuda}
          titulo="Acesso à entrada"
        >
          <Estado
            tipo="sem-permissao"
            titulo="Não foi possível acessar esta etapa"
            acao="Tentar de novo"
            onAcao={() => void sessao.refetch()}
          />
        </MolduraDaEntrada>,
      )
    }
    return comFolha(
      <MolduraDaEntrada passo="erro" ajuda aoAbrirAjuda={abrirAjuda} titulo="Vamos tentar de novo?">
        <ErroDeLeitura erro={sessao.error} tentar={() => void sessao.refetch()} />
      </MolduraDaEntrada>,
    )
  }

  if (!dados || estado === "conta" || saindo) {
    return comFolha(
      <MolduraDaEntrada
        passo="carregando"
        titulo={saindo ? "Saindo da conta" : "Carregando sua entrada"}
      >
        <Esqueleto variante="cartao" />
      </MolduraDaEntrada>,
    )
  }

  if (dados.estado === "visitante") {
    const erroGoogle = busca["erro"] === "provedor"
    return comFolha(
      <Conta
        key={redirect ?? ""}
        redirect={redirect}
        erroGoogle={erroGoogle}
        conectado={conectado}
      />,
    )
  }

  if (dados.estado !== "entrada") return null
  if (erroAoSair)
    return comFolha(
      <MolduraDaEntrada passo="erro-saida" ajuda aoAbrirAjuda={abrirAjuda} titulo="Sair da conta">
        <ErroDoCampo>{erroAoSair}</ErroDoCampo>
        <Botao disabled={!conectado} onClick={() => void sair()}>
          Tentar de novo
        </Botao>
        <Botao variante="texto" onClick={() => setErroAoSair("")}>
          Continuar na entrada
        </Botao>
      </MolduraDaEntrada>,
    )

  return comFolha(
    <EntradaAutenticada
      key={dados.escopo}
      escopo={dados.escopo}
      progresso={dados.progresso}
      conectado={conectado}
      atualizar={atualizar}
      concluir={async () => {
        await atualizar()
      }}
      sair={() => void sair()}
    />,
  )
}
