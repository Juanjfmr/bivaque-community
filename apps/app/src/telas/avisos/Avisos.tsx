import { type InfiniteData, useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import { type ReactNode, useEffect, useRef, useState } from "react"
import {
  type AvisoRecebido,
  type ListaDeAvisos,
  marcarGrupoLido,
  marcarTodosLidos,
} from "@/lib/dados/avisos"
import { chaveDosAvisos, juntarAvisos, useListaDeAvisos } from "@/src/avisos/consulta"
import { caminhoDoAviso } from "@/src/avisos/destino"
import {
  acaoDePermissao,
  escondeDadosPorPermissao,
  estadoDaFalha,
  mensagemDoAviso,
  pausadaSemDado,
  telaDaLeitura,
} from "@/src/avisos/estado"
import { comAvisosLidos, gruposDosAvisos } from "@/src/avisos/lista"
import { descontarDoSino } from "@/src/avisos/sino"
import { mensagemDaFalha } from "@/src/conversas/estado"
import { CAMINHO_DAS_CONVERSAS } from "@/src/conversas/navegacao"
import { voltarDaTela } from "@/src/desapegos/navegacao"
import {
  AreaToque,
  Botao,
  BotaoIcone,
  Esqueleto,
  Estado,
  Folha,
  FolhaCabecalho,
  Icon,
  type NomeIcone,
  NumeroAnimado,
  TEXTOS,
  useAvisos,
  useDisposicao,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { escopoDaConta } from "@/src/sessao/cache"
import { caminhoDeEntrada } from "@/src/sessao/guarda"
import { Explorar } from "@/src/telas/explorar/Explorar"

const ICONE_DO_TIPO: Readonly<Record<string, NomeIcone>> = {
  comment: "forum",
  group_admission: "groups",
  group_post: "groups",
  invitation_accepted: "family_restroom",
  event_rsvp: "event",
  event_change: "event",
  event_reminder: "event",
  event_invite: "event",
  direct_message: "chat_bubble",
  recommendation_reply: "forum",
  recommendation_request: "forum",
  service_request: "build",
  listing_alert: "sell",
  wanted_item: "chair",
  report_resolved: "verified_user",
  admission_rejected: "verified_user",
  verification_decision: "verified_user",
  moderation_decision: "warning",
  account_suspension: "warning",
  provider_suggestion_reviewed: "storefront",
}

/** Os lembretes são um tipo só; o alvo, terceira parte do grupo, diz do que falam. */
const ICONE_DO_LEMBRETE: Readonly<Record<string, NomeIcone>> = {
  provider: "thumb_up",
  listing: "event",
  moving_plan: "local_shipping",
}

function iconeDoAviso({ tipo, grupo }: AvisoRecebido): NomeIcone {
  const icone =
    tipo === "reminder" ? ICONE_DO_LEMBRETE[grupo.split("|")[2] ?? ""] : ICONE_DO_TIPO[tipo]
  return icone ?? "notifications"
}

function TextoDoAviso({ aviso }: { aviso: AvisoRecebido }) {
  return (
    <span className="min-w-0 flex-1">
      <span
        className={cn(
          "block text-corpo wrap-break-word first-letter:uppercase",
          !aviso.lida && "font-semibold",
        )}
      >
        {aviso.texto}
      </span>
      {aviso.assunto !== null && (
        <span className="line-clamp-2 text-corpo-p wrap-break-word">{aviso.assunto}</span>
      )}
      {aviso.total > 1 && (
        <span className="block text-corpo-p text-muted-foreground">{aviso.total} avisos</span>
      )}
    </span>
  )
}

/** Não lido: um cartão que abre o destino (quando há tela) e o botão de marcar ao lado. */
function CartaoDeAviso({
  aviso,
  marcando,
  aoAbrir,
  aoMarcar,
}: {
  aviso: AvisoRecebido
  marcando: boolean
  aoAbrir: (aviso: AvisoRecebido) => void
  aoMarcar: (aviso: AvisoRecebido) => void
}) {
  const destino = caminhoDoAviso(aviso.destino)
  const conteudo = (
    <>
      <span className="grid size-10 flex-none place-items-center rounded-pilula bg-secondary text-primary">
        <Icon name={iconeDoAviso(aviso)} />
      </span>
      <span className="sr-only">Não lida.</span>
      <TextoDoAviso aviso={aviso} />
    </>
  )
  const classe = "flex min-w-0 flex-1 items-start gap-3 p-4 pr-1 text-left"
  return (
    <div
      data-aviso={aviso.id}
      data-destino={destino?.nome ?? "sem-tela"}
      className="flex min-w-0 items-center rounded-folha bg-card pr-1"
    >
      {destino === null ? (
        <div className={classe}>{conteudo}</div>
      ) : (
        <AreaToque className={cn("rounded-folha", classe)} onClick={() => aoAbrir(aviso)}>
          {conteudo}
        </AreaToque>
      )}
      <BotaoIcone
        icone="check"
        rotulo={["Marcar como lida", aviso.texto, aviso.assunto].filter(Boolean).join(" · ")}
        aria-busy={marcando || undefined}
        disabled={marcando}
        className="text-primary"
        onClick={() => aoMarcar(aviso)}
      />
    </div>
  )
}

/** Já lido: uma linha simples; sem tela no app, só o texto. */
function LinhaJaLida({
  aviso,
  aoAbrir,
}: {
  aviso: AvisoRecebido
  aoAbrir: (aviso: AvisoRecebido) => void
}) {
  const destino = caminhoDoAviso(aviso.destino)
  const conteudo = (
    <>
      <Icon name={iconeDoAviso(aviso)} className="flex-none text-muted-foreground" />
      <TextoDoAviso aviso={aviso} />
    </>
  )
  const classe = "flex min-h-14 w-full items-center gap-3 py-3 text-left"
  return (
    <div data-aviso={aviso.id} data-destino={destino?.nome ?? "sem-tela"}>
      {destino === null ? (
        <div className={classe}>{conteudo}</div>
      ) : (
        <AreaToque className={classe} onClick={() => aoAbrir(aviso)}>
          {conteudo}
          <Icon name="chevron_right" className="flex-none text-muted-foreground" />
        </AreaToque>
      )}
    </div>
  )
}

/**
 * O conteúdo dos Avisos: os não lidos em Hoje, Ontem e Antes, os lidos no fim,
 * marcar um grupo ou todos como lidos e abrir o destino que ele devolve — só quando a tela existe no app novo.
 * Destino sem tela (evento, grupo, publicação, pedido, chamados) aparece
 * sem link, nunca como botão morto.
 */
export function CaixaDeAvisos({
  cabecalho,
  aoIrParaConversas,
}: {
  cabecalho?: ReactNode
  /** na folha, Conversas fica no fim, ao lado das preferências */
  aoIrParaConversas?: () => void
}) {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const avisar = useAvisos()
  const consulta = useListaDeAvisos()
  const montado = useRef(true)
  const gruposEmCurso = useRef(new Set<string>())
  const todasEmCurso = useRef(false)
  const [marcandoGrupo, setMarcandoGrupo] = useState<string | null>(null)
  const [marcandoTodas, setMarcandoTodas] = useState(false)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const esconder = escondeDadosPorPermissao(consulta)
  const lista = esconder ? null : juntarAvisos(consulta.data?.pages ?? [])
  const erroGeral = lista === null && consulta.isError ? consulta.error : null
  const pausada = lista === null && !consulta.isError && pausadaSemDado(consulta)
  const carregando = lista === null && !consulta.isError && !pausada
  const erroReleitura = lista !== null && consulta.isError && !esconder ? consulta.error : null
  const erroPagina = lista !== null && consulta.isFetchNextPageError ? consulta.error : null

  const aplicar = (atualizados: number, alvo: Parameters<typeof comAvisosLidos>[1]) => {
    cliente.setQueryData<InfiniteData<ListaDeAvisos>>(chaveDosAvisos(escopo), (dados) =>
      dados === undefined ? dados : comAvisosLidos(dados, alvo, atualizados),
    )
    void descontarDoSino(cliente, escopo, atualizados)
  }

  const marcarComoLida = (aviso: AvisoRecebido) => {
    if (aviso.lida || gruposEmCurso.current.has(aviso.grupo)) return
    gruposEmCurso.current.add(aviso.grupo)
    setMarcandoGrupo(aviso.grupo)
    void marcarGrupoLido(aviso.grupo)
      .then((atualizados) => {
        aplicar(atualizados, { tipo: "grupo", grupo: aviso.grupo })
      })
      .catch((falha: unknown) => {
        if (montado.current) avisar({ texto: mensagemDoAviso(falha, "marcar"), tipo: "erro" })
      })
      .finally(() => {
        gruposEmCurso.current.delete(aviso.grupo)
        if (montado.current) {
          setMarcandoGrupo((atual) => (atual === aviso.grupo ? null : atual))
        }
      })
  }

  const marcarTodas = () => {
    if (todasEmCurso.current) return
    todasEmCurso.current = true
    setMarcandoTodas(true)
    void marcarTodosLidos()
      .then((atualizados) => {
        aplicar(atualizados, { tipo: "todas" })
      })
      .catch((falha: unknown) => {
        if (montado.current) {
          avisar({ texto: mensagemDoAviso(falha, "marcar-todas"), tipo: "erro" })
        }
      })
      .finally(() => {
        todasEmCurso.current = false
        if (montado.current) setMarcandoTodas(false)
      })
  }

  const abrir = (aviso: AvisoRecebido) => {
    if (!aviso.lida) marcarComoLida(aviso)
    const destino = caminhoDoAviso(aviso.destino)
    if (destino !== null) void navegar({ href: destino.caminho })
  }

  const naoLidos = lista?.naoLidos ?? 0
  const lidos = lista?.avisos.filter((aviso) => aviso.lida) ?? []
  const tela = telaDaLeitura(consulta)
  let conteudo: ReactNode = null
  if (carregando || tela === "carregando") {
    conteudo = (
      <div className="grid gap-2 px-4 pt-3" role="status" aria-label="Carregando avisos">
        <Esqueleto variante="linha" />
        <Esqueleto variante="linha" />
      </div>
    )
  } else if (pausada || tela === "sem-conexao") {
    conteudo = (
      <Estado
        tipo="sem-conexao"
        titulo={TEXTOS.estados.semConexao}
        descricao="Confira a internet e tente de novo."
        acao={TEXTOS.acoes.tentarDeNovo}
        onAcao={() => void consulta.refetch()}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (erroGeral !== null) {
    if (esconder || estadoDaFalha(erroGeral) === "sem-permissao") {
      const semSessao = acaoDePermissao(erroGeral) === "entrar"
      conteudo = (
        <Estado
          tipo="sem-permissao"
          titulo="Não foi possível abrir seus avisos"
          descricao={mensagemDaFalha(erroGeral, "avisos")}
          acao={semSessao ? TEXTOS.acoes.entrar : "Ir para o início"}
          onAcao={() =>
            void navegar({
              href: semSessao ? caminhoDeEntrada(localizacao.pathname, localizacao.searchStr) : "/",
            })
          }
          className="mx-auto max-w-2xl"
        />
      )
    } else {
      conteudo = (
        <Estado
          tipo="erro"
          titulo="Não carregou"
          descricao={mensagemDaFalha(erroGeral, "avisos")}
          acao={TEXTOS.acoes.tentarDeNovo}
          onAcao={() => void consulta.refetch()}
          className="mx-auto max-w-2xl"
        />
      )
    }
  } else if (lista !== null && lista.avisos.length === 0) {
    conteudo = (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Nenhum aviso ainda"
        descricao="Quando alguém comentar, responder ou mandar uma mensagem para você, o aviso aparece aqui."
        acao="Explorar a cidade"
        onAcao={() => void navegar({ href: "/" })}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (lista !== null) {
    conteudo = (
      <>
        {erroReleitura !== null && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
            <p className="text-corpo-p text-fechado">{mensagemDaFalha(erroReleitura, "avisos")}</p>
            <Botao variante="texto" tamanho="p" onClick={() => void consulta.refetch()}>
              {TEXTOS.acoes.tentarDeNovo}
            </Botao>
          </div>
        )}
        {naoLidos > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-x-2 px-4 pt-3">
            <p className="text-corpo-p text-muted-foreground">
              <NumeroAnimado valor={naoLidos} /> {naoLidos === 1 ? "não lida" : "não lidas"}
            </p>
            <Botao
              variante="texto"
              tamanho="p"
              icone="done_all"
              className="-mr-3"
              carregando={marcandoTodas}
              onClick={marcarTodas}
            >
              Marcar todas como lidas
            </Botao>
          </div>
        ) : (
          <p role="status" className="flex items-center gap-3 px-4 py-3 text-corpo font-semibold">
            <Icon name="done_all" className="text-primary" />
            <span>Tudo em dia</span>
          </p>
        )}
        {gruposDosAvisos(lista.avisos).map(({ dia, avisos }) => (
          <section key={dia} aria-label={dia} className="px-4">
            <h2 className="mt-3 mb-2 text-corpo font-semibold">{dia}</h2>
            <div className="grid gap-2">
              {avisos.map((aviso) => (
                <CartaoDeAviso
                  key={aviso.id}
                  aviso={aviso}
                  marcando={marcandoGrupo === aviso.grupo}
                  aoAbrir={abrir}
                  aoMarcar={marcarComoLida}
                />
              ))}
            </div>
          </section>
        ))}
        {lidos.length > 0 && (
          <section aria-label="Já lidas" className="px-4">
            <h2 className="mt-6 mb-1 text-corpo font-semibold">Já lidas</h2>
            <div className="divide-y divide-linha">
              {lidos.map((aviso) => (
                <LinhaJaLida key={aviso.id} aviso={aviso} aoAbrir={abrir} />
              ))}
            </div>
          </section>
        )}
        {erroPagina !== null && (
          <p role="alert" className="px-4 pt-3 text-corpo-p text-fechado">
            Não foi possível carregar mais avisos.
          </p>
        )}
        {(consulta.hasNextPage || erroPagina !== null) && (
          <div className="px-4 pt-3">
            <Botao
              variante="texto"
              cheio
              carregando={consulta.isFetchingNextPage}
              textoCarregando="Carregando"
              onClick={() => void consulta.fetchNextPage()}
            >
              {consulta.hasNextPage ? "Ver mais avisos" : TEXTOS.acoes.tentarDeNovo}
            </Botao>
          </div>
        )}
      </>
    )
  }

  return (
    <>
      {cabecalho}
      {conteudo}
      {(lista !== null || aoIrParaConversas !== undefined) && (
        <div className="flex flex-wrap justify-center gap-x-2 px-4 pt-3">
          {aoIrParaConversas !== undefined && (
            <Botao variante="texto" icone="chat" onClick={aoIrParaConversas}>
              Conversas
            </Botao>
          )}
          <Botao
            variante="texto"
            icone="tune"
            onClick={() => void navegar({ href: "/voce?opcao=avisos" })}
          >
            Preferências de aviso
          </Botao>
        </div>
      )}
    </>
  )
}

/**
 * Avisos (`/avisos`): no celular, uma folha alta por cima do Explorar; no
 * computador, uma página.
 */
export function Avisos() {
  const navegar = useNavigate()
  const router = useRouter()
  const localizacao = useLocation()
  const { umaColuna } = useDisposicao()
  const irParaConversas = () => void navegar({ href: CAMINHO_DAS_CONVERSAS })
  if (umaColuna) {
    const { origem } = localizacao.state as { origem?: unknown }
    return (
      <>
        <div inert>
          <Explorar />
        </div>
        <Folha aberta alta onFechar={() => void voltarDaTela(router, origem, "/")}>
          <FolhaCabecalho titulo="Notificações" />
          <div className="min-h-0 min-w-0 overflow-y-auto overscroll-contain pb-4">
            <CaixaDeAvisos aoIrParaConversas={irParaConversas} />
          </div>
        </Folha>
      </>
    )
  }
  return (
    <div className="-mx-4 min-w-0 pb-4">
      <CaixaDeAvisos
        cabecalho={
          <header className="flex flex-wrap items-start justify-between gap-2 px-4 pt-2">
            <div className="min-w-0">
              <h1 className="disp text-titulo-1">Notificações</h1>
              <p className="mt-1 text-corpo text-muted-foreground">
                O que aconteceu na cidade enquanto você estava fora.
              </p>
            </div>
            <Botao variante="tonal" tamanho="p" icone="chat" onClick={irParaConversas}>
              Conversas
            </Botao>
          </header>
        }
      />
    </div>
  )
}
