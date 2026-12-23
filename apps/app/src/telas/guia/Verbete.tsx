import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router"
import { type ReactNode, useEffect, useRef } from "react"
import {
  Botao,
  BotaoIcone,
  BotaoSalvar,
  Esqueleto,
  Estado,
  Etiqueta,
  Icon,
  Lado,
  LinkDeTexto,
  Lista,
  TEXTOS,
  useDisposicao,
  useRolagemGuardada,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { iconeDaCategoriaDoGuia, rotuloDaCategoriaDoGuia } from "@/src/guia/categorias"
import { useMinhasCorrecoes, useVerbete } from "@/src/guia/consulta"
import { mensagemDaFalha } from "@/src/guia/falha"
import { podeAbrirAtualizacao, podeRemoverDosSalvos, telaDoVerbete } from "@/src/guia/ficha"
import { buscaDoRoteador, lerFiltrosDaLocalizacao } from "@/src/guia/filtros"
import { ehIdDoGuia } from "@/src/guia/id"
import {
  buscaComFormulario,
  estadoDentroDoFormulario,
  formularioAberto,
  moldeDoVerbete,
  PARAMETRO_DA_ATUALIZACAO,
  rotaDoGuia,
  veioDaListaDoGuia,
  veioDoFormulario,
} from "@/src/guia/navegacao"
import { guardarLinhaDaOrigem } from "@/src/guia/origem"
import { chaveDaAtualizacao } from "@/src/guia/rascunho"
import { useAlternarSalvoDoGuia } from "@/src/guia/useSalvar"
import { siteSeguro, telefoneLigavel } from "@/src/guia/validacao"
import { consumirLinhaPorSeta } from "@/src/navegacao/teclado"
import { escopoDaConta } from "@/src/sessao/cache"
import { FalhaDeLeitura, SemConexao } from "./Estados"
import { FormularioDaAtualizacao } from "./FormularioDaAtualizacao"
import { ListaDeGuia } from "./ListaDeGuia"

/**
 * O verbete do Guia (`/guia/$id`): nome, categoria, descrição, contato que
 * abre com segurança, salvar quando a referência é da cidade da sessão, sugerir
 * atualização quando há artigo publicado e as próprias sugestões com decisão.
 * No computador a lista fica ao lado; no celular é tela própria com Voltar.
 */
export function Verbete() {
  const parametros = useParams({ strict: false }) as { id?: string }
  const id = typeof parametros.id === "string" ? parametros.id : ""
  const localizacao = useLocation()
  const navegar = useNavigate()
  const router = useRouter()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const escopo = escopoDaConta()
  const filtros = lerFiltrosDaLocalizacao(localizacao)
  const consulta = useVerbete(id)
  const dados = consulta.data
  const correcoes = useMinhasCorrecoes(id, dados?.podeSalvar === true)
  const alternarSalvo = useAlternarSalvoDoGuia()
  const caixa = useRef<HTMLDivElement>(null)
  const rolagem = useRolagemGuardada(`guia-verbete:${id}`, localizacao.pathname)
  const tela = telaDoVerbete({
    idValido: ehIdDoGuia(id),
    data: dados,
    isError: consulta.isError,
    error: consulta.error,
    fetchStatus: consulta.fetchStatus,
  })

  const entradaId = dados?.entrada.id ?? ""
  useEffect(() => {
    if (entradaId === "" || typeof document === "undefined") return
    if (consumirLinhaPorSeta(entradaId)) return
    const titulo = caixa.current?.querySelector<HTMLElement>("h1")
    if (titulo === null || titulo === undefined) return
    titulo.tabIndex = -1
    titulo.focus({ preventScroll: true })
  }, [entradaId])

  const voltarParaGuia = () => {
    void navegar({ to: rotaDoGuia(), search: buscaDoRoteador(filtros), replace: true })
  }

  const voltar = () => {
    if (id !== "") guardarLinhaDaOrigem(escopo, filtros, id)
    const origemAtualizada =
      (localizacao.state as { origemAtualizada?: unknown } | undefined)?.origemAtualizada === true
    if (!origemAtualizada && veioDaListaDoGuia(localizacao.state)) {
      router.history.back()
      return
    }
    voltarParaGuia()
  }

  const abertaAtualizacao =
    formularioAberto(localizacao.search, PARAMETRO_DA_ATUALIZACAO) ||
    formularioAberto(localizacao.searchStr, PARAMETRO_DA_ATUALIZACAO)
  const abrirAtualizacao = () => {
    void navegar({
      to: moldeDoVerbete(),
      params: { id },
      search: buscaComFormulario(buscaDoRoteador(filtros), PARAMETRO_DA_ATUALIZACAO, true),
      state: estadoDentroDoFormulario,
    })
  }
  const fecharAtualizacao = () => {
    const podeVoltar = router.history.canGoBack === undefined || router.history.canGoBack()
    if (veioDoFormulario(localizacao.state) && podeVoltar) {
      router.history.back()
      return
    }
    void navegar({
      to: moldeDoVerbete(),
      params: { id },
      search: buscaDoRoteador(filtros),
      replace: true,
    })
  }

  const naoEncontrada = (
    <Estado
      tipo="vazio"
      ilustracao="busca"
      titulo="Referência não encontrada"
      descricao="Ela pode ter saído do Guia ou não está mais disponível."
      acao="Voltar ao Guia"
      onAcao={voltarParaGuia}
      className="mx-auto max-w-2xl"
    />
  )

  let conteudo: ReactNode = (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6">
      <Esqueleto variante="titulo" className="mb-2" />
      <Esqueleto variante="texto" />
      <Esqueleto variante="cartao" className="mt-4" />
    </div>
  )

  if (tela.tipo === "id-invalido" || tela.tipo === "indisponivel") {
    conteudo = naoEncontrada
  } else if (tela.tipo === "sem-conexao") {
    conteudo = <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
  } else if (tela.tipo === "falha") {
    conteudo = (
      <FalhaDeLeitura
        erro={tela.erro}
        tentar={() => void consulta.refetch()}
        acao="verbete"
        tituloSemPermissao="Não foi possível abrir esta referência"
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela.tipo === "verbete") {
    const verbete = tela.verbete
    if (verbete.podeSalvar === false) {
      conteudo = (
        <Estado
          tipo="vazio"
          ilustracao="busca"
          titulo="Referência de outra cidade"
          descricao="Esta referência não faz parte do Guia da sua cidade."
          acao="Voltar ao Guia"
          onAcao={voltarParaGuia}
          acaoSecundaria={
            podeRemoverDosSalvos(verbete) ? (
              <Botao variante="texto" onClick={() => alternarSalvo(verbete.entrada.id, true)}>
                Remover dos salvos
              </Botao>
            ) : undefined
          }
          className="mx-auto max-w-2xl"
        />
      )
    } else {
      const entrada = verbete.entrada
      const telefone = telefoneLigavel(entrada.telefone)
      const site = siteSeguro(entrada.site)
      const correcoesDoVerbete = correcoes.data ?? []
      conteudo = (
        <div
          ref={caixa}
          className="mx-auto w-full max-w-2xl px-4 pt-4 pb-10 [&_h1:focus-visible]:outline-none"
        >
          {tela.aviso !== null && (
            <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-corpo-p text-fechado">
                Não foi possível atualizar esta referência.
              </p>
              <Botao
                variante="texto"
                tamanho="p"
                icone="refresh"
                onClick={() => void consulta.refetch()}
              >
                {TEXTOS.acoes.tentarDeNovo}
              </Botao>
            </div>
          )}

          <header className="flex items-start gap-2">
            <BotaoIcone icone="arrow_back" rotulo="Voltar para o Guia" onClick={voltar} />
            <h1 className="disp min-w-0 flex-1 text-titulo-1 wrap-break-word">{entrada.nome}</h1>
            {verbete.podeSalvar && (
              <BotaoSalvar
                salvo={entrada.salvo}
                aoAlternar={() => alternarSalvo(entrada.id, entrada.salvo)}
              />
            )}
          </header>

          <div className="mt-3">
            <Etiqueta tom="ceu" icone={iconeDaCategoriaDoGuia(entrada.categoria)}>
              {rotuloDaCategoriaDoGuia(entrada.categoria)}
            </Etiqueta>
          </div>

          {entrada.descricao.trim() !== "" && (
            <p className="mt-4 text-corpo-g break-words whitespace-pre-line">{entrada.descricao}</p>
          )}

          {(telefone !== null || site !== null) && (
            <section aria-label="Contato" className="mt-6 grid gap-3">
              <h2 className="disp text-titulo-2">Contato</h2>
              {telefone !== null && (
                <div className="grid gap-2 rounded-folha bg-card p-4">
                  <span className="flex min-w-0 items-center gap-2 text-corpo font-semibold">
                    <Icon name="smartphone" className="text-titulo-3 text-primary" />
                    <span className="num min-w-0 wrap-break-word">{entrada.telefone}</span>
                  </span>
                  <Botao
                    variante="tonal"
                    cheio
                    icone="smartphone"
                    onClick={() => {
                      if (telefone !== null) window.location.assign(telefone)
                    }}
                  >
                    Ligar
                  </Botao>
                </div>
              )}
              {site !== null && (
                <div className="grid gap-1 rounded-folha bg-card p-4">
                  <p className="text-corpo-p text-muted-foreground">
                    Abre em outra aba, fora do Bivaque.
                  </p>
                  <LinkDeTexto href={site} target="_blank" rel="noopener noreferrer">
                    Abrir site
                  </LinkDeTexto>
                </div>
              )}
            </section>
          )}

          {verbete.podeSugerir && (
            <section
              aria-label="Sobre esta referência"
              className="mt-6 grid gap-2 border-t border-linha pt-4"
            >
              <Botao variante="tonal" cheio icone="edit" onClick={abrirAtualizacao}>
                Sugerir atualização
              </Botao>
            </section>
          )}

          {correcoes.isError && (
            <div role="alert" className="mt-4 grid gap-1">
              <p className="text-corpo-p text-fechado">
                {mensagemDaFalha(correcoes.error, "correcoes")}
              </p>
              <Botao variante="texto" tamanho="p" onClick={() => void correcoes.refetch()}>
                {TEXTOS.acoes.tentarDeNovo}
              </Botao>
            </div>
          )}

          {correcoesDoVerbete.length > 0 && (
            <section aria-label="Minhas sugestões" className="mt-6 grid gap-2">
              <h2 className="disp text-titulo-2">Minhas sugestões</h2>
              <Lista variante="linhas" className="mx-0">
                {correcoesDoVerbete.map((item) => (
                  <div key={item.id} className="grid gap-1 px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="min-w-0 flex-[1_1_10rem] text-corpo wrap-break-word whitespace-pre-line">
                        {item.descricao}
                      </p>
                      <Etiqueta
                        tom={
                          item.status === "Aplicada"
                            ? "sucesso"
                            : item.status === "Rejeitada"
                              ? "perigo"
                              : "ceu"
                        }
                      >
                        {item.status}
                      </Etiqueta>
                    </div>
                    {item.decisao !== null && item.decisao.trim() !== "" && (
                      <p className="text-corpo-p text-muted-foreground wrap-break-word">
                        Resposta: {item.decisao}
                      </p>
                    )}
                  </div>
                ))}
              </Lista>
            </section>
          )}
        </div>
      )
    }
  }

  return (
    <div className={cn(emColuna ? "flex h-full min-h-0 gap-6 px-6 pt-4 pb-6" : "-mx-4 min-w-0")}>
      {emColuna && (
        <aside aria-label="Lista do Guia" className="flex min-h-0 min-w-0 flex-none flex-col">
          <ListaDeGuia aoLado aoFechar={voltar} />
        </aside>
      )}
      <Lado aberto className={cn("min-w-0", emColuna && "flex min-h-0 flex-1 flex-col")}>
        <div
          ref={rolagem.ref}
          onScroll={rolagem.onScroll}
          className={cn("min-w-0", emColuna && "min-h-0 flex-1 overflow-y-auto")}
        >
          {conteudo}
        </div>
      </Lado>
      <FormularioDaAtualizacao
        key={chaveDaAtualizacao(escopo, id)}
        verbeteId={id}
        aberta={podeAbrirAtualizacao(abertaAtualizacao, dados?.podeSugerir === true)}
        onFechar={fecharAtualizacao}
      />
    </div>
  )
}
