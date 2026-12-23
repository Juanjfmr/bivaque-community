import { useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import { useEffect, useMemo, useRef, useState } from "react"
import { rotaPorNome } from "@/lib/navegacao/rotas"
import {
  Botao,
  BotaoIcone,
  CampoBusca,
  Chip,
  classeDaLista,
  Esqueleto,
  Estado,
  LinhaAjuste,
  Lista,
  TEXTOS,
  useDisposicao,
  useRolagemGuardada,
  useTeclado,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import {
  CATEGORIAS_DO_GUIA_EM_ORDEM,
  iconeDaCategoriaDoGuia,
  rotuloDaCategoriaDoGuia,
} from "@/src/guia/categorias"
import { juntarGuia, useGuia } from "@/src/guia/consulta"
import { estadoDaFalha } from "@/src/guia/falha"
import {
  buscaDoRoteador,
  FILTROS_DO_GUIA_VAZIOS,
  type FiltrosDoGuia,
  LIMITE_DO_TERMO,
  lerFiltrosDaLocalizacao,
  temFiltroAtivo,
  urlDoGuia,
} from "@/src/guia/filtros"
import {
  buscaComFormulario,
  destinoDosFiltrosDoGuia,
  estadoComLinhaAcionada,
  estadoComOrigemDaLista,
  estadoDentroDoFormulario,
  formularioAberto,
  moldeDoVerbete,
  PARAMETRO_DO_LUGAR,
  rotaDoGuia,
  veioDoFormulario,
} from "@/src/guia/navegacao"
import { chaveDaMemoria, consumirLinhaDaOrigem, guardarLinhaDaOrigem } from "@/src/guia/origem"
import { consumirFocoNaLinhaPorSeta, limparLinhaPorSeta } from "@/src/navegacao/teclado"
import { irParaPerguntar } from "@/src/perguntas/navegacao"
import { escopoDaConta } from "@/src/sessao/cache"
import { FalhaDeLeitura, SemConexao } from "./Estados"
import { FormularioDoLugar } from "./FormularioDoLugar"

/**
 * A lista do Guia da cidade: busca e categoria no endereço, páginas pelo
 * cursor e "Sugerir um lugar". No computador aparece também ao lado do
 * verbete (`aoLado`), com o mesmo recorte e a seta trocando de referência.
 */
export function ListaDeGuia({
  aoLado = false,
  aoFechar,
}: {
  aoLado?: boolean
  /** no computador, Esc fecha o verbete aberto ao lado */
  aoFechar?: (() => void) | undefined
}) {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const router = useRouter()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const escopo = escopoDaConta()
  const filtros = lerFiltrosDaLocalizacao(localizacao)
  const consulta = useGuia(filtros.termo, filtros.categoria)
  const [texto, setTexto] = useState(filtros.termo)
  const raiz = useRef<HTMLElement>(null)
  const [linhaParaFocar, setLinhaParaFocar] = useState<string | null>(null)
  const chaveMemoria = chaveDaMemoria(escopo, filtros)
  const rolagem = useRolagemGuardada(`guia:${chaveMemoria}`, localizacao.pathname)
  const prefixo = "/guia/"
  const idDaRota =
    aoLado && localizacao.pathname.startsWith(prefixo)
      ? decodeURIComponent(localizacao.pathname.slice(prefixo.length))
      : ""

  const semAcesso = consulta.isError && estadoDaFalha(consulta.error) === "sem-permissao"
  const erroDeAcesso = semAcesso ? consulta.error : null
  const juntada = useMemo(
    () => (semAcesso || consulta.data === undefined ? null : juntarGuia(consulta.data.pages)),
    [semAcesso, consulta.data],
  )
  const pausada = juntada === null && !consulta.isError && consulta.fetchStatus === "paused"
  const carregando = !pausada && erroDeAcesso === null && juntada === null && consulta.isPending
  const erroGeral =
    erroDeAcesso ?? (consulta.isError && juntada === null && !pausada ? consulta.error : null)
  const erroDePagina = consulta.isFetchNextPageError && erroDeAcesso === null
  const erroReleitura =
    consulta.isError && juntada !== null && erroDeAcesso === null && !consulta.isFetchNextPageError
      ? consulta.error
      : null

  useEffect(() => {
    if (filtros.termo !== texto.trim()) setTexto(filtros.termo)
  }, [filtros.termo, texto])

  // biome-ignore lint/correctness/useExhaustiveDependencies: o consumo usa o recorte da chave
  useEffect(() => {
    if (juntada === null || aoLado) return
    const linha = consumirLinhaDaOrigem(escopo, filtros)
    if (linha !== null) setLinhaParaFocar(linha)
  }, [juntada, aoLado, escopo, chaveMemoria])

  // biome-ignore lint/correctness/useExhaustiveDependencies: repete quando a página seguinte chega
  useEffect(() => {
    if (linhaParaFocar === null) return
    const botao = raiz.current?.querySelector<HTMLButtonElement>(
      `[data-linha="${CSS.escape(linhaParaFocar)}"] button`,
    )
    if (botao !== null && botao !== undefined) {
      botao.focus({ preventScroll: true })
      setLinhaParaFocar(null)
      return
    }
    if (!consulta.hasNextPage && !consulta.isFetchingNextPage) setLinhaParaFocar(null)
  }, [linhaParaFocar, juntada, consulta.hasNextPage, consulta.isFetchingNextPage])

  const entradas = juntada?.entradas ?? []
  const idsDaLista = entradas.map((entrada) => entrada.id)

  const voltar = () => {
    const podeVoltar = router.history.canGoBack === undefined || router.history.canGoBack()
    if (podeVoltar) {
      router.history.back()
      return
    }
    void navegar({ href: "/" })
  }

  const irPara = (novos: FiltrosDoGuia) => {
    void navegar(
      destinoDosFiltrosDoGuia({
        idDoVerbete: aoLado ? idDaRota : undefined,
        busca: buscaDoRoteador(novos),
        aoLado,
      }),
    )
  }

  const abrir = (id: string, pelaSeta = false) => {
    const destino = rotaPorNome("verbete")?.caminho
    if (destino === undefined) return
    if (!pelaSeta) limparLinhaPorSeta()
    guardarLinhaDaOrigem(escopo, filtros, id)
    void navegar({
      to: destino,
      params: { id },
      search: buscaDoRoteador(filtros),
      ...(aoLado ? { replace: true } : {}),
      state: (anterior: unknown) =>
        aoLado ? estadoComLinhaAcionada(anterior, id) : estadoComOrigemDaLista(anterior, id),
    })
  }

  useTeclado(
    idsDaLista,
    idDaRota,
    abrir,
    aoLado && idDaRota !== "" ? aoFechar : undefined,
    emColuna,
  )

  useEffect(() => {
    if (idDaRota === "" || juntada === null || entradas.length === 0) return
    const linha = raiz.current?.querySelector<HTMLButtonElement>(
      `[data-linha="${CSS.escape(idDaRota)}"] button`,
    )
    if (linha === null || linha === undefined) return
    if (!consumirFocoNaLinhaPorSeta(idDaRota)) return
    linha.scrollIntoView({ block: "nearest" })
    linha.focus({ preventScroll: true })
  }, [idDaRota, juntada, entradas.length])

  const mudarTexto = (valor: string) => {
    const proximo = valor.slice(0, LIMITE_DO_TERMO)
    setTexto(proximo)
    irPara({ ...filtros, termo: proximo })
  }

  const limpar = () => {
    setTexto("")
    irPara(FILTROS_DO_GUIA_VAZIOS)
  }

  const sugestaoAberta =
    formularioAberto(localizacao.search, PARAMETRO_DO_LUGAR) ||
    formularioAberto(localizacao.searchStr, PARAMETRO_DO_LUGAR)

  const abrirSugestao = () => {
    const busca = buscaComFormulario(buscaDoRoteador(filtros), PARAMETRO_DO_LUGAR, true)
    if (aoLado && idDaRota !== "") {
      void navegar({
        to: moldeDoVerbete(),
        params: { id: idDaRota },
        search: busca,
        state: estadoDentroDoFormulario,
      })
      return
    }
    void navegar({ to: rotaDoGuia(), search: busca, state: estadoDentroDoFormulario })
  }

  const fecharSugestao = () => {
    const podeVoltar = router.history.canGoBack === undefined || router.history.canGoBack()
    if (veioDoFormulario(localizacao.state) && podeVoltar) {
      router.history.back()
      return
    }
    const busca = buscaDoRoteador(filtros)
    if (aoLado && idDaRota !== "") {
      void navegar({ to: moldeDoVerbete(), params: { id: idDaRota }, search: busca, replace: true })
      return
    }
    void navegar({ to: rotaDoGuia(), search: busca, replace: true })
  }

  const perguntarAsFamilias = () => {
    void irParaPerguntar({ navegar, origem: urlDoGuia(filtros) })
  }

  const temFiltro = temFiltroAtivo(filtros)
  const cidade = juntada?.cidade ?? ""
  const temCidade = cidade.trim() !== ""
  const temMais = consulta.hasNextPage && !erroDePagina
  const mostrarVazio =
    juntada !== null &&
    entradas.length === 0 &&
    !erroDePagina &&
    !consulta.hasNextPage &&
    !consulta.isFetching

  return (
    <section
      ref={raiz}
      aria-label="Guia da cidade"
      data-lista=""
      className={cn(
        "min-w-0",
        emColuna && cn("flex h-full min-h-0 flex-none flex-col", classeDaLista(disposicao)),
      )}
    >
      <div className={cn("px-4", emColuna && "flex-none px-0")}>
        {!emColuna && (
          <div className="flex items-center gap-2 px-2 pt-2">
            <BotaoIcone icone="arrow_back" rotulo="Voltar" onClick={voltar} />
          </div>
        )}
        {aoLado ? (
          <h2 className="disp text-titulo-2">Guia da cidade</h2>
        ) : (
          <h1 className="disp text-titulo-1">Guia da cidade</h1>
        )}
        <p className="mt-1 text-corpo text-muted-foreground">
          {cidade === "" ? "Referências úteis da cidade" : `Referências úteis de ${cidade}`}
        </p>
        {temCidade && (
          <Botao variante="tonal" icone="add" className="mt-3" onClick={abrirSugestao}>
            Sugerir um lugar
          </Botao>
        )}
        <CampoBusca
          id="guia-busca"
          valor={texto}
          onChange={mudarTexto}
          onLimpar={() => mudarTexto("")}
          rotulo="Buscar no Guia"
          placeholder="Buscar no Guia"
          className="mt-4"
        />
      </div>

      <div
        className={cn(
          "sem-barra flex gap-2 overflow-x-auto px-4 py-3",
          emColuna && "flex-none px-0 py-2",
        )}
        role="toolbar"
        aria-label="Categorias do Guia"
      >
        <Chip
          on={filtros.categoria === null}
          onClick={() => irPara({ ...filtros, categoria: null })}
        >
          Todas
        </Chip>
        {CATEGORIAS_DO_GUIA_EM_ORDEM.map((categoria) => (
          <Chip
            key={categoria}
            on={filtros.categoria === categoria}
            icone={iconeDaCategoriaDoGuia(categoria)}
            onClick={() =>
              irPara({
                ...filtros,
                categoria: filtros.categoria === categoria ? null : categoria,
              })
            }
          >
            {rotuloDaCategoriaDoGuia(categoria)}
          </Chip>
        ))}
      </div>

      <div
        ref={rolagem.ref}
        data-rolagem-lista=""
        onScroll={rolagem.onScroll}
        className={cn("min-w-0", emColuna && "min-h-0 flex-1 overflow-y-auto")}
      >
        {carregando && (
          <div className={cn("px-4", emColuna && "px-0")}>
            <Esqueleto variante="linha" />
            <Esqueleto variante="linha" />
            <Esqueleto variante="linha" />
          </div>
        )}

        {pausada && (
          <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
        )}

        {erroGeral !== null && (
          <FalhaDeLeitura
            erro={erroGeral}
            tentar={() => void consulta.refetch()}
            acao="lista"
            tituloSemPermissao="Não foi possível abrir o Guia"
            className="mx-auto max-w-2xl"
          />
        )}

        {erroReleitura !== null && (
          <div
            role="alert"
            className={cn(
              "flex flex-wrap items-center justify-between gap-2 px-4 pt-2",
              emColuna && "px-0",
            )}
          >
            <p className="text-corpo-p text-fechado">Não foi possível atualizar o Guia.</p>
            <Botao variante="texto" tamanho="p" onClick={() => void consulta.refetch()}>
              {TEXTOS.acoes.tentarDeNovo}
            </Botao>
          </div>
        )}

        {juntada !== null && (
          <>
            {temFiltro && (
              <div
                className={cn(
                  "flex flex-wrap items-center justify-end gap-2 px-4 pt-2",
                  emColuna && "px-0",
                )}
              >
                <Botao variante="texto" tamanho="p" onClick={limpar}>
                  {TEXTOS.acoes.limpar}
                </Botao>
              </div>
            )}

            {entradas.length > 0 && (
              <Lista variante="linhas" className={emColuna ? "mx-0 mt-2" : "mt-2"}>
                {entradas.map((entrada) => (
                  <div key={entrada.id} data-guia={entrada.id} data-linha={entrada.id}>
                    <LinhaAjuste
                      icone={iconeDaCategoriaDoGuia(entrada.categoria)}
                      titulo={entrada.nome}
                      desc={rotuloDaCategoriaDoGuia(entrada.categoria)}
                      atual={aoLado && idDaRota === entrada.id}
                      onClick={() => abrir(entrada.id)}
                    />
                  </div>
                ))}
              </Lista>
            )}

            {mostrarVazio && temFiltro && (
              <Estado
                tipo="vazio"
                ilustracao="busca"
                titulo="Nada encontrado no Guia"
                descricao="Tente outra palavra ou limpe o filtro. Você também pode perguntar às famílias."
                acao="Limpar filtro"
                onAcao={limpar}
                acaoSecundaria={
                  <Botao variante="texto" icone="forum" onClick={perguntarAsFamilias}>
                    {TEXTOS.acoes.perguntarAosVizinhos}
                  </Botao>
                }
                className="mx-auto max-w-2xl"
              />
            )}

            {mostrarVazio && !temFiltro && (
              <Estado
                tipo="vazio"
                ilustracao="busca"
                titulo="Nenhuma referência ainda"
                descricao={
                  temCidade
                    ? "Sugira um lugar útil da cidade para o Guia."
                    : "As referências da cidade da sua conta aparecem aqui."
                }
                {...(temCidade ? { acao: "Sugerir um lugar", onAcao: abrirSugestao } : {})}
                className="mx-auto max-w-2xl"
              />
            )}

            {erroDePagina && (
              <div role="alert" className={cn("px-4 pt-4", emColuna && "px-0")}>
                <p className="text-corpo-p text-fechado">
                  Não foi possível carregar mais referências. Tente de novo.
                </p>
                <Botao
                  variante="texto"
                  cheio
                  carregando={consulta.isFetchingNextPage}
                  textoCarregando="Carregando"
                  onClick={() => void consulta.fetchNextPage()}
                >
                  {TEXTOS.acoes.tentarDeNovo}
                </Botao>
              </div>
            )}

            {temMais && (
              <div className={cn("min-w-0 px-4 pt-4", emColuna && "px-0")}>
                <Botao
                  variante="texto"
                  cheio
                  carregando={consulta.isFetchingNextPage}
                  textoCarregando="Carregando"
                  onClick={() => void consulta.fetchNextPage()}
                >
                  Ver mais
                </Botao>
              </div>
            )}
          </>
        )}
      </div>

      <FormularioDoLugar aberta={sugestaoAberta} onFechar={fecharSugestao} />
    </section>
  )
}
