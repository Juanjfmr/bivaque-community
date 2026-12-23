import { useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router"
import { type ReactNode, useEffect, useRef } from "react"
import { marcarConversaLida } from "@/lib/dados/conversas"
import { chaveDaCaixa, useConversa } from "@/src/conversas/consulta"
import {
  acaoDePermissao,
  avisaComDados,
  deveMarcarComoLida,
  escondeDadosPorPermissao,
  mensagemDaFalha,
  telaDaLeitura,
} from "@/src/conversas/estado"
import { voltarParaConversas } from "@/src/conversas/navegacao"
import { useTelaVisivel } from "@/src/conversas/visivel"
import { BotaoIcone, Esqueleto, Estado, TEXTOS } from "@/src/ds"
import { escopoDaConta } from "@/src/sessao/cache"
import { caminhoDeEntrada } from "@/src/sessao/guarda"
import { ConversaPainel } from "./ConversaPainel"
import { AvisoDeFalha, SemConexao } from "./Estados"
import { LateralDeConversas } from "./ListaDeConversas"

/**
 * A conversa (`/conversa/$id`): no computador a caixa fica ao lado; no celular
 * é tela cheia com Voltar. Abrir lê e marca como lida; a atualização é uma nova
 * consulta em intervalo moderado, só com a tela visível — nada de tempo real.
 */
export function Conversa() {
  const parametros = useParams({ strict: false }) as { id?: string }
  const id = typeof parametros.id === "string" ? parametros.id : ""
  const localizacao = useLocation()
  const navegar = useNavigate()
  const router = useRouter()
  const cliente = useQueryClient()
  const escopo = escopoDaConta()
  const visivel = useTelaVisivel()
  const consulta = useConversa(id)
  const tela = telaDaLeitura(consulta)
  const ultimaId = consulta.data?.mensagens.at(-1)?.id ?? ""
  const marcada = useRef("")

  // A conversa aberta (e cada mensagem nova que chega com a tela visível) fica
  // lida; ao voltar a ficar visível, marca o que chegou enquanto estava oculta.
  // A falha dessa marcação não tira a conversa da tela; o ponto de não lida
  // apenas continua até a próxima tentativa.
  useEffect(() => {
    if (id === "" || !deveMarcarComoLida(visivel, ultimaId, marcada.current)) return
    const alvo = ultimaId
    marcada.current = alvo
    void marcarConversaLida(id)
      .then(() => cliente.invalidateQueries({ queryKey: chaveDaCaixa(escopo) }))
      .catch(() => {
        if (marcada.current === alvo) marcada.current = ""
      })
  }, [id, ultimaId, visivel, cliente, escopo])

  const voltar = () => {
    void voltarParaConversas(router)
  }
  const entrar = () => {
    void navegar({ href: caminhoDeEntrada(localizacao.pathname, localizacao.searchStr) })
  }

  let conteudo: ReactNode = null
  if (id === "" || tela === "indisponivel") {
    conteudo = (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Conversa não encontrada"
        descricao="Ela pode ter sido removida ou não está mais disponível."
        acao="Ver conversas"
        onAcao={voltar}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela === "sem-permissao") {
    const acao = acaoDePermissao(consulta.error)
    conteudo = (
      <Estado
        tipo="sem-permissao"
        titulo="Não foi possível abrir esta conversa"
        descricao={mensagemDaFalha(consulta.error, "conversa")}
        acao={acao === "entrar" ? TEXTOS.acoes.entrar : "Ver conversas"}
        onAcao={acao === "entrar" ? entrar : voltar}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela === "sem-conexao") {
    conteudo = <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
  } else if (tela === "limite" || tela === "erro") {
    conteudo = (
      <Estado
        tipo="erro"
        titulo="Não carregou"
        descricao={mensagemDaFalha(consulta.error, "conversa")}
        acao={TEXTOS.acoes.tentarDeNovo}
        onAcao={() => void consulta.refetch()}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela === "carregando" || consulta.data === undefined) {
    conteudo = (
      <div className="mx-auto grid w-full max-w-2xl gap-3 px-4 pt-2">
        <Esqueleto variante="titulo" />
        <Esqueleto variante="cartao" />
      </div>
    )
  } else {
    const dados = consulta.data
    const aviso = avisaComDados(consulta) && !escondeDadosPorPermissao(consulta)
    conteudo = (
      <>
        {aviso && (
          <AvisoDeFalha
            texto={mensagemDaFalha(consulta.error, "conversa")}
            tentar={() => void consulta.refetch()}
            className="px-4 pt-3"
          />
        )}
        <ConversaPainel key={dados.conversa.id} dados={dados} voltar={voltar} />
      </>
    )
  }

  return (
    <div className="-mx-4 min-w-0 lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <aside className="hidden min-w-0 lg:sticky lg:top-0 lg:block lg:max-h-dvh lg:overflow-y-auto lg:border-r lg:border-linha">
        <LateralDeConversas selecionada={id} />
      </aside>
      <div className="min-w-0">
        {tela !== "dados" && (
          <header className="flex items-center gap-2 px-2 py-2">
            <BotaoIcone icone="arrow_back" rotulo="Voltar para as conversas" onClick={voltar} />
          </header>
        )}
        {conteudo}
      </div>
    </div>
  )
}
