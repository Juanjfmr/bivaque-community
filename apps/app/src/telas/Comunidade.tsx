"use client"

import { MessagesSquare } from "lucide-react"
import { useEffect, useMemo, useState } from "react"

import { Botao } from "@/components/bivaque/botao"
import { CabecaDePagina } from "@/components/bivaque/cabeca-de-pagina"
import { ChipsDeFiltro, type ItemDeFiltro } from "@/components/bivaque/chips-de-filtro"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { EstadoDeErro } from "@/components/bivaque/estado-vazio"
import { Icone } from "@/components/bivaque/icone"
import { LinhaDePergunta } from "@/components/bivaque/linha-de-pergunta"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import {
  type FiltroDePerguntas,
  type ListaDePerguntas,
  lerPerguntas,
  TOPICOS_DAS_PERGUNTAS,
} from "@/lib/dados/perguntas"
import { lerDaLista, mudancaDaLista } from "@/lib/navegacao/listas"
import {
  useCargaDaLista,
  useEntradaDaTela,
  useNavegacao,
  useRolagemEFoco,
  useSobreposicaoDaEntrada,
} from "@/lib/navegacao/react"
import { useRolagemDaRaiz } from "@/src/casca/usar-rolagem-da-raiz"
import { useCasca } from "@/src/contexto/casca"
import { Perguntar } from "@/src/criar/Perguntar"
import { CAPAS_DE_AREA } from "@/src/editorial/acervo"
import { EstadoDeSessaoVencida, EstadoNegado } from "@/src/eventos/EstadosDeAcesso"
import { acessoNegado, foiAbortada, sessaoVencida } from "@/src/eventos/formulario"
import { Diretorio } from "@/src/grupos/Diretorio"
import { Vazio } from "@/src/pecas/pecas"
import { mensagemDaFalha } from "@/src/perguntas/estado"

/**
 * A Comunidade: as perguntas da cidade, do banco (F04 / ADR-20261105).
 *
 * O desenho não mudou — abas Indicações e Grupos, filtros Para ajudar, Resolvidas
 * e Minhas, contagem de resolvidas e lista de perguntas. Mudou de onde vem o
 * dado: `lib/dados/perguntas`, que fala com `/api/app/perguntas`, e por isso a
 * tela distingue carregando, vazio de verdade, falha recuperável, sessão vencida
 * e acesso negado. Banco fora não vira "ninguém perguntou nada".
 *
 * A criação usa a porta real do F03, com rascunho e revisão antes de publicar.
 */

const ABAS: readonly ItemDeFiltro[] = [
  { id: "ind", rotulo: "Indicações" },
  { id: "grp", rotulo: "Grupos" },
]

const FILTROS: readonly ItemDeFiltro[] = [
  { id: "help", rotulo: "Para ajudar" },
  { id: "ok", rotulo: "Resolvidas" },
  { id: "mine", rotulo: "Minhas" },
]

/** Filtro de tópico (ADR-20261107 item 5): a lista fechada, mais "todos". */
const TOPICOS: readonly ItemDeFiltro[] = [
  { id: "todos", rotulo: "Todos os tópicos" },
  ...TOPICOS_DAS_PERGUNTAS,
]

/** O filtro da tela vira o filtro do servidor: quem filtra é o banco. */
const FILTRO_DO_SERVIDOR: Readonly<Record<string, FiltroDePerguntas>> = {
  help: "ajuda",
  ok: "resolvidas",
  mine: "minhas",
}

/**
 * O vazio fala do filtro escolhido. Dizer "ninguém perguntou nada" em "Minhas"
 * seria mentira sobre a cidade; o vazio aponta o próximo passo de cada caso.
 */
const VAZIO_DA_COMUNIDADE: Readonly<Record<string, { titulo: string; texto: string }>> = {
  help: {
    titulo: "Ninguém esperando resposta",
    texto: "Você pode buscar uma indicação ou iniciar uma nova pergunta.",
  },
  ok: {
    titulo: "Nenhuma indicação resolvida ainda",
    texto: "Quando uma pergunta receber a resposta certa, ela fica guardada aqui.",
  },
  mine: {
    titulo: "Você ainda não perguntou nada",
    texto: "Peça uma indicação à cidade: quem já passou por isso responde.",
  },
}

export function Comunidade() {
  const [grupoExcluido] = useState(() => {
    const excluido = sessionStorage.getItem("grupo-excluido") === "sim"
    sessionStorage.removeItem("grupo-excluido")
    return excluido
  })
  const casca = useCasca()
  const navegacao = useNavegacao()
  const [lista, setLista] = useState<ListaDePerguntas | null>(null)
  const [erro, setErro] = useState<"falhou" | "sessao" | "negado" | null>(null)
  const [rodada, setRodada] = useState(0)
  // A aba e os filtros moram na entrada do histórico (NAV-001): voltar de uma
  // pergunta devolve a Comunidade como estava.
  const entrada = useEntradaDaTela()
  const [aba, setAba] = useState(() =>
    lerDaLista(entrada.filtros, "comunidade-aba", ["ind", "grp"], "ind"),
  )
  const [filtro, setFiltro] = useState(() =>
    lerDaLista(entrada.filtros, "comunidade-filtro", ["help", "ok", "mine"], "help"),
  )
  const [topico, setTopico] = useState(() =>
    lerDaLista(
      entrada.filtros,
      "comunidade-topico",
      TOPICOS.map((item) => item.id),
      "todos",
    ),
  )
  const guardar = (chave: string, valor: string) =>
    void navegacao.atualizar(mudancaDaLista(chave, valor))
  const [carregandoMais, setCarregandoMais] = useState(false)
  const [erroAoCarregarMais, setErroAoCarregarMais] = useState<string | null>(null)
  const { aberto: criandoPergunta, aoMudarAberto: setCriandoPergunta } =
    useSobreposicaoDaEntrada("perguntar")
  // Uma sessão de rede por tela: sair cancela a página que ainda estava a caminho.
  const [controle] = useState(() => new AbortController())

  // A lista só devolve a rolagem quando o dado chegou (NAV-001). Na aba Grupos
  // quem carrega é o Diretorio: a carga espera o aviso dele, não a aba.
  const [gruposProntos, setGruposProntos] = useState(false)
  const carga = useCargaDaLista(aba === "grp" ? gruposProntos : lista !== null || erro !== null)
  useRolagemEFoco(carga)
  useRolagemDaRaiz("comunidade", carga, `${aba}:${filtro}:${topico}`)

  useEffect(() => () => controle.abort(), [controle])

  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada é o pedido de "tentar de novo"
  useEffect(() => {
    const pedido = new AbortController()
    setLista(null)
    setErro(null)
    setErroAoCarregarMais(null)
    void lerPerguntas({
      filtro: FILTRO_DO_SERVIDOR[filtro] ?? "ajuda",
      topico: topico === "todos" ? undefined : topico,
      signal: pedido.signal,
    })
      .then((lidas) => {
        if (!pedido.signal.aborted) setLista(lidas)
      })
      .catch((falha: unknown) => {
        if (pedido.signal.aborted) return
        setErro(sessaoVencida(falha) ? "sessao" : acessoNegado(falha) ? "negado" : "falhou")
      })
    return () => pedido.abort()
  }, [filtro, topico, rodada])

  async function carregarMais() {
    if (lista === null || lista.proximo === null || carregandoMais) return
    setCarregandoMais(true)
    setErroAoCarregarMais(null)
    try {
      const proxima = await lerPerguntas({
        filtro: FILTRO_DO_SERVIDOR[filtro] ?? "ajuda",
        topico: topico === "todos" ? undefined : topico,
        depois: lista.proximo,
        signal: controle.signal,
      })
      setLista({
        perguntas: [...lista.perguntas, ...proxima.perguntas],
        proximo: proxima.proximo,
        cidade: proxima.cidade || lista.cidade,
        resolvidas: lista.resolvidas,
      })
    } catch (falha: unknown) {
      if (!foiAbortada(falha)) setErroAoCarregarMais(mensagemDaFalha(falha, "lista"))
    } finally {
      setCarregandoMais(false)
    }
  }

  const cidadeDaLista = lista?.cidade || casca.cidade

  const perguntas = useMemo(() => {
    const reais = (lista?.perguntas ?? []).map((pergunta) => ({
      id: pergunta.id,
      pergunta: pergunta.titulo,
      autor: pergunta.autor === "" ? "Alguém da cidade" : pergunta.autor,
      propria: pergunta.propria,
      tópico: pergunta.assunto,
      cidade: cidadeDaLista,
      respostas: pergunta.respostas,
      resolvida: pergunta.resolvida,
      // Origem dupla (RUN-178): a linha nasceu num grupo e a lista diz qual.
      origem: pergunta.grupo === null ? undefined : `Perguntada no grupo ${pergunta.grupo.nome}`,
    }))
    return reais
  }, [lista, cidadeDaLista])

  const carregando = lista === null && erro === null
  const resolvidas = lista?.resolvidas ?? 0

  return (
    <section data-tela="comunidade" className="grid min-w-0 gap-2">
      {grupoExcluido ? <p role="status">Grupo excluído.</p> : null}
      <CabecaDePagina
        titulo="Comunidade"
        subtitulo="O que a comunidade sabe fica disponível para quem chegar depois."
        acao={
          aba === "ind" ? (
            <Botao
              data-acao="perguntar"
              icone="edit_square"
              tom="preenchido"
              onClick={() => setCriandoPergunta(true)}
            >
              Perguntar
            </Botao>
          ) : undefined
        }
      />

      <img
        src={`${import.meta.env.BASE_URL}${CAPAS_DE_AREA[aba === "grp" ? "grupos" : "indicacoes"].src.slice(1)}`}
        alt={CAPAS_DE_AREA[aba === "grp" ? "grupos" : "indicacoes"].alt}
        loading="lazy"
        className="h-36 w-full rounded-2xl object-cover"
      />

      <div className="flex min-w-0 items-center justify-between gap-2">
        <ChipsDeFiltro
          itens={ABAS}
          valor={aba}
          aoEscolher={(nova) => {
            // Cada visita aos Grupos é uma leitura nova: a carga volta a esperar.
            setGruposProntos(false)
            setAba(nova)
            guardar("comunidade-aba", nova)
          }}
          rotulo="Seções da Comunidade"
          className="min-w-0 flex-1"
        />
      </div>

      <Dialog open={criandoPergunta} onOpenChange={setCriandoPergunta}>
        <DialogContent
          showCloseButton
          unstyled
          data-fluxo="perguntar"
          data-formulario="sim"
          className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[90svh] max-w-xl overflow-y-auto rounded-t-2xl border border-(--outline-variant) bg-(--surface-lowest) p-5 shadow-xl sm:inset-x-4 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:rounded-2xl"
        >
          <DialogTitle className="pr-12 text-xl">Pedir uma indicação</DialogTitle>
          <DialogDescription className="text-sm text-(--on-surface-variant)">
            Peça uma indicação à cidade da sua conta. Você revisa antes de publicar.
          </DialogDescription>
          {criandoPergunta ? (
            <Perguntar
              cidade={casca.cidade}
              aoCancelar={() => setCriandoPergunta(false)}
              aoSalvar={(id) =>
                void navegacao.irPara("pergunta", { parametros: { id }, replace: true })
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>

      {aba === "grp" ? (
        <Diretorio aoPronto={() => setGruposProntos(true)} />
      ) : erro === "sessao" ? (
        <EstadoDeSessaoVencida />
      ) : erro === "negado" ? (
        <EstadoNegado texto="Sua conta não tem acesso à comunidade desta cidade." />
      ) : erro === "falhou" ? (
        <EstadoDeErro aoTentar={() => setRodada((atual) => atual + 1)} />
      ) : carregando ? (
        <EsqueletoDeLista linhas={4} />
      ) : (
        <>
          <div className="flex min-w-0 items-center gap-3 rounded-2xl bg-(--secondary-container) px-4 py-3">
            <Icone nome="history_edu" className="size-6 shrink-0 text-(--primary)" />
            <span className="grid min-w-0 gap-0.5">
              <b className="text-[15px]">
                {resolvidas} {resolvidas === 1 ? "indicação resolvida" : "indicações resolvidas"}
              </b>
              <small className="text-(--on-surface-variant)">
                Busque uma resposta antes de perguntar.
              </small>
            </span>
          </div>

          {filtro === "help" && perguntas.length > 0 ? (
            <p className="flex min-w-0 items-center gap-2 text-sm text-(--on-surface-variant)">
              <Icone nome="volunteer_activism" className="size-5 shrink-0" />
              Perguntas sem resposta aparecem primeiro. Responder leva um minuto.
            </p>
          ) : null}

          <ChipsDeFiltro
            itens={FILTROS}
            valor={filtro}
            aoEscolher={(novo) => {
              setFiltro(novo)
              guardar("comunidade-filtro", novo)
            }}
            rotulo="Filtrar perguntas"
            className="min-w-0"
          />

          <div data-topicos="filtro-comunidade" className="min-w-0">
            <ChipsDeFiltro
              itens={TOPICOS}
              valor={topico}
              aoEscolher={(novo) => {
                setTopico(novo)
                guardar("comunidade-topico", novo)
              }}
              rotulo="Filtrar por tópico"
            />
          </div>

          {perguntas.length === 0 ? (
            <div data-estado="vazio">
              <Vazio
                icone={MessagesSquare}
                headingLevel="h2"
                titulo={
                  topico === "todos"
                    ? (VAZIO_DA_COMUNIDADE[filtro]?.titulo ?? "Nenhuma pergunta por aqui")
                    : "Nenhuma pergunta deste tópico"
                }
                descricao={
                  topico === "todos"
                    ? (VAZIO_DA_COMUNIDADE[filtro]?.texto ??
                      "Você pode buscar uma indicação ou iniciar uma nova pergunta.")
                    : "Troque o tópico ou faça a primeira pergunta sobre ele."
                }
                acao={
                  <Botao
                    tom="preenchido"
                    data-acao="acao-do-vazio"
                    onClick={() => setCriandoPergunta(true)}
                  >
                    Pedir indicação
                  </Botao>
                }
              />
            </div>
          ) : (
            <div className="grid min-w-0 gap-2">
              {perguntas.map((pergunta) => (
                <LinhaDePergunta
                  key={pergunta.id}
                  pergunta={pergunta}
                  onClick={() =>
                    void navegacao.irPara("pergunta", { parametros: { id: pergunta.id } })
                  }
                />
              ))}
            </div>
          )}

          {lista !== null && lista.proximo === null ? null : (
            <div className="grid justify-items-center gap-2 pt-2">
              {erroAoCarregarMais === null ? null : (
                <p role="alert" className="break-words text-sm text-(--destructive)">
                  {erroAoCarregarMais}
                </p>
              )}
              <Botao tom="tonal" disabled={carregandoMais} onClick={() => void carregarMais()}>
                {carregandoMais ? "Carregando…" : "Ver mais perguntas"}
              </Botao>
            </div>
          )}
        </>
      )}
    </section>
  )
}
