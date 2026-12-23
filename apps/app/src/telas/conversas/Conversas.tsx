import { useLocation, useNavigate } from "@tanstack/react-router"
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
import { abrirConversa, caminhoDosDesapegos } from "@/src/conversas/navegacao"
import { Esqueleto, Estado, TEXTOS } from "@/src/ds"
import { caminhoDeEntrada } from "@/src/sessao/guarda"
import { AvisoDeFalha, SemConexao } from "./Estados"
import { ListaDeConversas, VerMaisConversas } from "./ListaDeConversas"

/**
 * A caixa de conversas (`/conversas`): nome público, última mensagem, hora e
 * não lida; paginação por cursor e vazio que leva aos Desapegos.
 */
export function Conversas() {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const consulta = useCaixaDeConversas()
  const esconder = escondeDadosPorPermissao(consulta)
  const caixaBruta = consulta.data === undefined ? null : juntarCaixa(consulta.data.pages)
  const caixa = esconder ? null : caixaBruta
  const erroGeral = caixa === null && consulta.isError ? consulta.error : null
  const pausada = caixa === null && !consulta.isError && pausadaSemDado(consulta)
  const carregando = caixa === null && !consulta.isError && !pausada
  const erroReleitura = caixa !== null && avisaComDados(consulta) ? consulta.error : null
  const erroPagina = caixa !== null && consulta.isFetchNextPageError ? consulta.error : null

  const irParaDesapegos = () => {
    void navegar({ href: caminhoDosDesapegos() })
  }
  const abrir = (id: string) => {
    void abrirConversa({ navegar, id })
  }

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
    <div className="-mx-4 min-w-0 pb-4">
      <header className="px-4 pt-2">
        <h1 className="disp text-titulo-1">Conversas</h1>
        <p className="mt-1 text-corpo text-muted-foreground">
          Suas conversas sobre anúncios e assuntos da comunidade.
        </p>
      </header>
      {conteudo}
    </div>
  )
}
