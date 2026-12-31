import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import type { Negocio } from "@/lib/dados/negocios"
import { caminhoComParametros, type NomeDeRota } from "@/lib/navegacao/rotas"
import {
  AreaToque,
  BarraAcao,
  Botao,
  BotaoIcone,
  BotaoSalvar,
  Esqueleto,
  Estado,
  Icon,
  type ItemMenu,
  Lado,
  Menu,
  Selo,
  SeloB,
  StatusLinha,
  TEXTOS,
  useAvisos,
  useDisposicao,
  usePassou,
  useRolagemGuardada,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { criarReleituraUnica } from "@/src/meu-negocio/acoes"
import { compartilharTexto } from "@/src/navegacao/compartilhar"
import { consumirLinhaPorSeta } from "@/src/navegacao/teclado"
import { statusDaPausa } from "@/src/negocios/atendimento"
import { useRegistrarChamada } from "@/src/negocios/chamada"
import { useNegocio } from "@/src/negocios/consulta"
import { type ContatoDaFicha, contatosDaFicha, linkDoWhatsApp } from "@/src/negocios/contato"
import { descricaoDaFalha } from "@/src/negocios/falha"
import {
  type AcaoDaFicha,
  acoesDaFicha,
  ehDonaDaFicha,
  fichaVazia,
  semMarcaDeAssumir,
  telaDaFicha,
  textoParaCompartilhar,
  veioParaAssumir,
} from "@/src/negocios/ficha"
import { buscaDoRoteador, lerFiltrosDaLocalizacao } from "@/src/negocios/filtros"
import { ehIdDeNegocio } from "@/src/negocios/id"
import { acaoDeIndicar, juntarIndicacoes, useIndicacoes } from "@/src/negocios/indicacoes"
import { veioDaLista } from "@/src/negocios/origem"
import { useAlternarSalvo } from "@/src/negocios/useSalvar"
import { useSessao } from "@/src/sessao/useSessao"
import { FolhaFaltaUmPasso } from "@/src/telas/voce/FaltaUmPasso"
import { useFaltaUmPasso } from "@/src/voce/falta-um-passo"
import { CapaDaFicha, ComoAtende, Info, OndeEQuando, OQueFaz, Resumo } from "./BlocosDaFicha"
import { FalhaDeLeitura, SemConexao } from "./FalhaDeLeitura"
import {
  FolhaDaCorrecao,
  FolhaDeAssumir,
  FolhaDeRemocao,
  FolhaDoNegocio,
  FolhaDoRelato,
} from "./Folhas"
import { type FolhaDaIndicacaoAberta, SecaoDeIndicacao, VozesDasFamilias } from "./Indicacao"
import { ListaDeNegocios } from "./Lista"
import { MontarMensagem, useMensagem } from "./MontarMensagem"
import { OutrosNegocios } from "./OutrosNegocios"

const carregarCompartilhar = () => import("./Compartilhar")
const Compartilhar = lazy(carregarCompartilhar)

const SEM_TELEFONE = "Este negócio ainda não informou telefone."

type FolhaAberta = "negocio" | "relato" | AcaoDaFicha["folha"] | null

export function PreviaDaFicha({
  negocio,
  estadoDoContato = "pronto",
  aoFalharImagem,
}: {
  negocio: Negocio
  /** A conta ainda não foi lida ou falhou: não vira "não informou telefone". */
  estadoDoContato?: "pronto" | "carregando" | "indisponivel"
  aoFalharImagem?: () => void
}) {
  const contatos = contatosDaFicha(negocio)
  return (
    <div className="min-w-0">
      <CapaDaFicha negocio={negocio} aoFalharImagem={aoFalharImagem} />

      <div className="mx-auto max-w-2xl px-4 pt-6 pb-10 [&>:first-child]:mt-0">
        <StatusLinha
          st={statusDaPausa(negocio.pausa, negocio.categoria)}
          className="mb-3 block text-corpo"
        />
        <Resumo negocio={negocio} />
        <ComoAtende modos={negocio.modos} />
        <OQueFaz servicos={negocio.servicos} comDono />
        <OndeEQuando negocio={negocio} />

        <section aria-label="Falar com o negócio" className="mt-10">
          <h2 className="disp text-titulo-2 leading-7">Falar com o negócio</h2>
          {contatos.length === 0 ? (
            <p className="mt-2 text-corpo text-muted-foreground">
              {estadoDoContato === "carregando"
                ? "Carregando o contato..."
                : estadoDoContato === "indisponivel"
                  ? "Não foi possível mostrar o contato agora."
                  : SEM_TELEFONE}
            </p>
          ) : (
            contatos.map((contato) => (
              <Info
                key={contato.telefone}
                icone={contato.tipo === "whatsapp" ? "chat" : "smartphone"}
                rotulo="Telefone"
                detalhe={
                  contato.tipo === "whatsapp"
                    ? "As famílias podem chamar neste número pelo WhatsApp."
                    : "As famílias podem ligar para este número."
                }
              >
                <span className="num">{contato.visivel}</span>
              </Info>
            ))
          )}
        </section>
      </div>
    </div>
  )
}

/** Botões sobre a capa; quando ela sai da tela, viram barra com o nome do negócio. */
function TopoDaFicha({
  nome,
  solido,
  voltar,
  compartilhar,
  itens,
}: {
  nome: string
  solido: boolean
  voltar: () => void
  compartilhar: () => void
  itens: ItemMenu[]
}) {
  const botao = {
    variante: solido ? ("texto" as const) : ("vidro" as const),
    className: cn("pointer-events-auto", !solido && "shadow-[0_2px_10px_var(--bv-sombra)]"),
  }
  return (
    <div className="pointer-events-none sticky top-0 z-20 h-0">
      <div
        className={cn(
          "flex h-16 items-center gap-2 px-3",
          solido && "pointer-events-auto bg-background shadow-[0_1px_0_var(--bv-linha)]",
        )}
      >
        <BotaoIcone {...botao} icone="arrow_back" rotulo="Voltar" onClick={voltar} />
        <span
          aria-hidden="true"
          className={cn(
            "mov disp min-w-0 flex-1 truncate text-subtitulo",
            !solido && "translate-y-1.5 opacity-0",
          )}
        >
          {nome}
        </span>
        <BotaoIcone {...botao} icone="share" rotulo="Compartilhar" onClick={compartilhar} />
        <div className={cn("rounded-pilula bg-background", botao.className)}>
          <Menu itens={itens} />
        </div>
      </div>
    </div>
  )
}

function FichaDoNegocio({
  negocio,
  voltar,
  abrirOutro,
  entrar,
  cuidar,
  aoFalharImagem,
  assumindo,
  aoAbrirFolha,
}: {
  aoAbrirFolha: () => void
  /** veio de "Qual é o seu negócio?": já abre em "É seu negócio?" */
  assumindo: boolean
  /** as fotos carregam ao passar; URL vencida relê a ficha uma vez */
  aoFalharImagem: () => void
  negocio: Negocio
  voltar: () => void
  abrirOutro: (id: string) => void
  entrar: () => void
  cuidar: () => void
}) {
  const alternarSalvo = useAlternarSalvo()
  const avisar = useAvisos()
  const sessao = useSessao()
  const visitante = sessao.data?.estado === "visitante"
  const nivelQueFalta = useFaltaUmPasso()
  const [folha, setFolha] = useState<FolhaAberta>(
    assumindo && !ehDonaDaFicha(negocio) ? "negocio" : null,
  )
  const [indicando, setIndicando] = useState<FolhaDaIndicacaoAberta>(null)
  const [compartilhando, setCompartilhando] = useState<"nunca" | "aberta" | "fechada">("nunca")
  const [fimDaCapa, solido] = usePassou()
  const caixa = useRef<HTMLDivElement>(null)
  const mensagem = useMensagem(negocio)
  const dona = ehDonaDaFicha(negocio)
  // Visitante sem conta nunca vê nem disca o contato: a ficha fica só com os dados públicos.
  const contatos = visitante ? [] : contatosDaFicha(negocio)
  const principal = contatos.find((contato) => contato.tipo === "whatsapp") ?? contatos[0]
  const temOutroContato = contatos.length > 1
  const indicacoes = useIndicacoes(negocio.id)
  const indicacao = acaoDeIndicar(juntarIndicacoes(indicacoes.data?.pages ?? []))
  const vazia = fichaVazia(negocio)

  // O foco entra no título da ficha ao abrir; trocando pela seta, fica na linha da lista.
  useEffect(() => {
    if (typeof document === "undefined") return
    if (consumirLinhaPorSeta(negocio.id)) return
    const titulo = caixa.current?.querySelector<HTMLElement>("h1")
    if (titulo === null || titulo === undefined) return
    titulo.tabIndex = -1
    titulo.focus({ preventScroll: true })
  }, [negocio.id])

  // A marca serve uma vez: recarregar ou voltar a esta página não reabre a folha.
  const consumirMarca = useRef(aoAbrirFolha)
  useEffect(() => {
    if (assumindo) consumirMarca.current()
  }, [assumindo])

  const registrarChamada = useRegistrarChamada()
  const chamar = (contato: ContatoDaFicha) => {
    if (!dona) registrarChamada(negocio.id)
    const link =
      contato.tipo === "whatsapp"
        ? linkDoWhatsApp(contato.telefone, dona ? "" : mensagem.texto)
        : null
    if (link === null) window.location.assign(contato.href)
    else window.open(link, "_blank", "noopener,noreferrer")
  }
  const copiar = async (texto: string, feito: string, falhou: string) => {
    try {
      await navigator.clipboard.writeText(texto)
      avisar({ texto: feito })
    } catch {
      avisar({ texto: `${falhou} ${texto}`, tipo: "erro" })
    }
  }
  /* a folha só carrega no toque; se ela não vier, vai direto o texto */
  const compartilhar = () =>
    carregarCompartilhar().then(
      () => setCompartilhando("aberta"),
      () => compartilharTexto(negocio.nome, textoParaCompartilhar(negocio), avisar),
    )
  const acoes = acoesDaFicha(negocio)
  const itens: ItemMenu[] = [
    { icone: "share", rotulo: "Compartilhar", aoEscolher: () => void compartilhar() },
    ...(principal === undefined
      ? []
      : [
          {
            icone: "content_copy" as const,
            rotulo: "Copiar telefone",
            aoEscolher: () =>
              void copiar(principal.visivel, "Telefone copiado.", "Não deu para copiar:"),
          },
        ]),
    ...(dona || visitante
      ? []
      : [
          {
            icone: "edit" as const,
            rotulo: "Corrigir informação",
            aoEscolher: () => setFolha("corrigir"),
          },
          {
            icone: "flag" as const,
            rotulo: "Relatar um problema",
            aoEscolher: () => setFolha("relato"),
          },
        ]),
  ]

  return (
    <div ref={caixa} className="min-w-0 [&_h1:focus-visible]:outline-none">
      <TopoDaFicha
        nome={negocio.nome}
        solido={solido}
        voltar={voltar}
        compartilhar={() => void compartilhar()}
        itens={itens}
      />
      <div className="relative">
        <CapaDaFicha negocio={negocio} aoFalharImagem={aoFalharImagem} />
        {/* passou daqui, os botões do topo viram barra */}
        <span ref={fimDaCapa} aria-hidden="true" className="absolute bottom-18 left-0 size-px" />
      </div>

      <div className="mx-auto max-w-2xl px-4 pt-6 pb-12 [&>section:first-child]:mt-0">
        {dona && (
          <AreaToque
            onClick={cuidar}
            className="mb-3 inline-flex w-auto items-center gap-1 rounded-pilula px-1 text-primary"
          >
            <Selo tipo="dono" />
            <Icon name="edit" className="text-subtitulo" />
            <span className="sr-only">Editar a página</span>
          </AreaToque>
        )}
        <StatusLinha
          st={statusDaPausa(negocio.pausa, negocio.categoria)}
          className="mb-3 block text-corpo"
        />
        <VozesDasFamilias negocioId={negocio.id} abrir={() => setIndicando("quem")} />
        <Resumo negocio={negocio} />
        <ComoAtende modos={negocio.modos} vila={negocio.vila} />
        <OQueFaz servicos={negocio.servicos} comDono={negocio.reivindicado} />
        {!dona && principal?.tipo === "whatsapp" && <MontarMensagem m={mensagem} />}
        {visitante && (
          <p className="mt-10 text-corpo text-muted-foreground">
            Entre na sua conta para ver o contato deste negócio.
          </p>
        )}
        {!visitante && contatos.length === 0 && (
          <p className="mt-10 text-corpo text-muted-foreground">{SEM_TELEFONE}</p>
        )}
        <OndeEQuando negocio={negocio} vila={negocio.vila}>
          {temOutroContato
            ? contatos.map((contato) => (
                <Info
                  key={contato.telefone}
                  icone={contato.tipo === "whatsapp" ? "chat" : "smartphone"}
                  rotulo="Telefone"
                  detalhe={contato.rotulo}
                  onClick={() => chamar(contato)}
                >
                  <span className="num">{contato.visivel}</span>
                </Info>
              ))
            : undefined}
        </OndeEQuando>

        <SecaoDeIndicacao
          negocioId={negocio.id}
          negocioNome={negocio.nome}
          folha={indicando}
          setFolha={setIndicando}
        />

        {!dona && !visitante && <OutrosNegocios negocio={negocio} abrir={abrirOutro} />}

        <div className="mt-10 border-t border-linha pt-2">
          <AreaToque
            onClick={() => (dona ? cuidar() : setFolha("negocio"))}
            className={cn(
              "flex items-center gap-3",
              vazia && !dona ? "mt-3 rounded-folha bg-ceu/40 px-4 py-4" : "rounded-grande py-3",
            )}
          >
            <Icon name="storefront" className="text-titulo-2 text-primary" />
            <span className="min-w-0 flex-1">
              <b className="block text-corpo font-semibold">
                {dona ? "Meu negócio" : "É seu negócio?"}
              </b>
              <span className="block text-corpo-p text-muted-foreground">
                {dona
                  ? "Completar a página"
                  : vazia
                    ? "Coloque fotos, horário e o que você faz em poucos minutos"
                    : "Assumir, corrigir ou remover o negócio"}
              </span>
            </span>
            <Icon name="chevron_right" className="text-muted-foreground" />
          </AreaToque>
          {dona && (
            <Botao variante="texto" className="-ml-4" onClick={() => setFolha("remover")}>
              <span className="text-destructive">Pedir remoção</span>
            </Botao>
          )}
          <p className="mt-2 text-rotulo font-normal text-muted-foreground">
            Página do negócio.{" "}
            {negocio.reivindicado
              ? "Informações do dono do negócio."
              : vazia
                ? TEXTOS.ajuda.poucaInformacao
                : "Confirme as informações com o negócio."}
          </p>
        </div>
      </div>

      <BarraAcao rotulo="Falar com o negócio">
        <BotaoSalvar
          salvo={negocio.salvo}
          aoAlternar={() => alternarSalvo(negocio.id, negocio.salvo)}
          className="size-13 shadow-[inset_0_0_0_1px_var(--bv-linha)]"
        />
        {visitante ? (
          <Botao className="min-h-13 min-w-0 shrink grow" onClick={entrar}>
            Entrar para falar
          </Botao>
        ) : principal !== undefined ? (
          <Botao
            variante="principal"
            icone={principal.tipo === "whatsapp" ? "chat" : "smartphone"}
            className="min-h-13 min-w-0 shrink grow"
            onClick={() => chamar(principal)}
          >
            {solido ? (principal.tipo === "whatsapp" ? "Chamar" : "Ligar") : principal.rotulo}
          </Botao>
        ) : (
          <Botao disabled className="min-h-13 min-w-0 shrink grow">
            Sem telefone
          </Botao>
        )}
        {solido && indicacao !== null && (
          <Botao
            variante="tonal"
            className="mov min-h-13 px-3 starting:translate-y-3 starting:opacity-0"
            onClick={() => setIndicando(indicacao)}
          >
            <SeloB forma="sol" className="size-6" />
            {indicacao === "editar" ? "Editar" : "Indicar"}
          </Botao>
        )}
      </BarraAcao>

      {compartilhando !== "nunca" && (
        <Suspense>
          <Compartilhar
            aberta={compartilhando === "aberta"}
            onFechar={() => setCompartilhando("fechada")}
            negocio={negocio}
          />
        </Suspense>
      )}
      <FolhaDoNegocio
        aberta={folha === "negocio"}
        onFechar={() => setFolha(null)}
        nome={negocio.nome}
        acoes={acoes}
        escolher={setFolha}
      />
      <FolhaDoRelato
        aberta={folha === "relato"}
        onFechar={() => setFolha(null)}
        negocioId={negocio.id}
        aoEnviar={() => {
          setFolha(null)
          avisar({ texto: "Relato enviado para análise." })
        }}
      />
      <FolhaDaCorrecao
        aberta={folha === "corrigir"}
        onFechar={() => setFolha(null)}
        negocioId={negocio.id}
        nome={negocio.nome}
        aoVoltar={() => setFolha("negocio")}
        aoEnviar={() => {
          setFolha(null)
          avisar({ texto: "Correção enviada para análise." })
        }}
      />
      {nivelQueFalta !== null && (
        <FolhaFaltaUmPasso
          aberta={folha === "assumir"}
          onFechar={() => setFolha(null)}
          acao="assumir"
          nivel={nivelQueFalta}
          depois={caminhoComParametros("negocio", { id: negocio.id }) ?? "/negocios"}
        />
      )}
      <FolhaDeAssumir
        aberta={folha === "assumir" && nivelQueFalta === null}
        onFechar={() => setFolha(null)}
        negocioId={negocio.id}
        nome={negocio.nome}
        aoVoltar={() => setFolha("negocio")}
        aoEnviar={() => {
          setFolha(null)
          avisar({ texto: "Pedido enviado. A equipe fala com você pelo contato informado." })
        }}
      />
      <FolhaDeRemocao
        aberta={folha === "remover"}
        onFechar={() => setFolha(null)}
        negocioId={negocio.id}
        nome={negocio.nome}
        aoVoltar={() => setFolha(dona ? null : "negocio")}
        aoEnviar={() => {
          setFolha(null)
          avisar({ texto: "Pedido enviado. A gente confere antes de tirar o negócio." })
        }}
      />
    </div>
  )
}

/** Ficha do negócio: no computador a lista fica ao lado; no celular é tela cheia com Voltar. */
export function Ficha() {
  const parametros = useParams({ strict: false }) as { id?: string }
  const id = typeof parametros.id === "string" ? parametros.id : ""
  const localizacao = useLocation()
  const navegar = useNavigate()
  const router = useRouter()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const filtros = lerFiltrosDaLocalizacao(localizacao)
  const rolagem = useRolagemGuardada(`negocio:${id}`, localizacao.pathname)
  const valido = ehIdDeNegocio(id)
  const consulta = useNegocio(id)
  const reler = useRef(consulta.refetch)
  reler.current = consulta.refetch
  const aoFalharImagem = useRef(criarReleituraUnica(() => void reler.current())).current
  const voltarDireto = () => {
    const caminho = caminhoComParametros("negocios")
    if (caminho !== null) {
      void navegar({ to: caminho, search: buscaDoRoteador(filtros), replace: true })
    }
  }
  const origemAtualizada =
    (localizacao.state as { origemAtualizada?: unknown } | undefined)?.origemAtualizada === true
  const voltar = () => {
    // Fechar/Esc voltam pelo histórico quando a ficha veio da lista e o filtro
    // não mudou (sem repetir a entrada); com filtro mudado ao lado, de Explorar,
    // da Busca ou link direto vão à lista de Negócios com os filtros atuais.
    if (!origemAtualizada && veioDaLista(localizacao.state)) {
      router.history.back()
      return
    }
    voltarDireto()
  }

  const irPara = (nome: NomeDeRota, params?: Readonly<Record<string, string>>) => {
    const caminho = caminhoComParametros(nome, params)
    if (caminho !== null) void navegar({ href: caminho })
  }

  const tela = telaDaFicha({
    idValido: valido,
    data: consulta.data,
    isError: consulta.isError,
    error: consulta.error,
    fetchStatus: consulta.fetchStatus,
  })

  let conteudo = (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6">
      <Esqueleto variante="foto" className="mb-4" />
      <Esqueleto variante="titulo" className="mb-2" />
      <Esqueleto variante="texto" />
    </div>
  )

  if (tela.tipo === "id-invalido") {
    conteudo = (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Negócio indisponível"
        descricao="Este negócio não existe ou não está mais disponível."
        acao="Ver negócios"
        onAcao={voltar}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela.tipo === "indisponivel") {
    conteudo = (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Negócio indisponível"
        descricao="Este negócio não está disponível ou saiu do ar."
        acao="Ver negócios"
        onAcao={voltar}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela.tipo === "falha") {
    conteudo = (
      <FalhaDeLeitura
        erro={tela.erro}
        tentar={() => void consulta.refetch()}
        acao="ficha"
        tituloSemPermissao="Não foi possível abrir este negócio"
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela.tipo === "sem-conexao") {
    conteudo = <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
  } else if (tela.tipo === "ficha") {
    conteudo = (
      <FichaDoNegocio
        key={tela.negocio.id}
        aoFalharImagem={aoFalharImagem}
        negocio={tela.negocio}
        voltar={voltar}
        abrirOutro={(outro) => irPara("negocio", { id: outro })}
        entrar={() => irPara("entrar")}
        cuidar={() => irPara("meu-negocio")}
        assumindo={veioParaAssumir(localizacao.state)}
        aoAbrirFolha={() =>
          void navegar({
            href: localizacao.href,
            replace: true,
            state: semMarcaDeAssumir as never,
          })
        }
      />
    )
  }

  return (
    <div
      className={cn(emColuna ? "flex h-full min-h-0 gap-6 px-6 pt-4 pb-6" : "-mx-4 -mt-6 min-w-0")}
    >
      {emColuna && (
        <aside aria-label="Lista de negócios" className="flex min-h-0 min-w-0 flex-none flex-col">
          <ListaDeNegocios aoLado aoFechar={voltar} />
        </aside>
      )}
      <Lado aberto className={cn("min-w-0", emColuna && "flex min-h-0 flex-1 flex-col")}>
        <div
          ref={rolagem.ref}
          onScroll={rolagem.onScroll}
          className={cn("min-w-0", emColuna && "min-h-0 flex-1 overflow-y-auto")}
        >
          {tela.tipo === "ficha" && tela.aviso !== null && (
            <div role="alert" className="mx-auto max-w-2xl px-4 pt-4">
              <p className="text-corpo-p text-fechado">
                Não foi possível atualizar o negócio. {descricaoDaFalha(tela.aviso)}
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
          {conteudo}
        </div>
      </Lado>
    </div>
  )
}
