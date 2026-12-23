import { type InfiniteData, useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate } from "@tanstack/react-router"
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
  quandoDoAviso,
  telaDaLeitura,
} from "@/src/avisos/estado"
import { comAvisosLidos } from "@/src/avisos/lista"
import { mensagemDaFalha } from "@/src/conversas/estado"
import { CAMINHO_DAS_CONVERSAS } from "@/src/conversas/navegacao"
import {
  Botao,
  Esqueleto,
  Estado,
  Icon,
  LinhaAjuste,
  Lista,
  type NomeIcone,
  TEXTOS,
  useAvisos,
} from "@/src/ds"
import { escopoDaConta } from "@/src/sessao/cache"
import { caminhoDeEntrada } from "@/src/sessao/guarda"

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
  report_resolved: "verified_user",
  admission_rejected: "verified_user",
  verification_decision: "verified_user",
  moderation_decision: "warning",
  account_suspension: "warning",
  provider_suggestion_reviewed: "storefront",
}

function descricaoDoAviso(aviso: AvisoRecebido): string {
  const quando = quandoDoAviso(aviso.criadaEm)
  const total = aviso.total > 1 ? `${aviso.total} avisos` : ""
  return [quando, total].filter((parte) => parte !== "").join(" · ")
}

function MarcaDeNaoLido() {
  return (
    <>
      <span className="size-2.5 flex-none rounded-pilula bg-primary" aria-hidden="true" />
      <span className="sr-only">Não lida</span>
    </>
  )
}

function LinhaDeAviso({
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
  const icone = ICONE_DO_TIPO[aviso.tipo] ?? "notifications"
  const descricao = descricaoDoAviso(aviso)
  if (destino !== null) {
    return (
      <div data-aviso={aviso.id} data-destino={destino.nome}>
        <LinhaAjuste
          icone={icone}
          titulo={aviso.texto}
          desc={descricao}
          onClick={() => aoAbrir(aviso)}
          direita={
            <span className="ml-auto flex flex-none items-center gap-2">
              {!aviso.lida && <MarcaDeNaoLido />}
              <Icon name="chevron_right" className="text-muted-foreground" />
            </span>
          }
        />
      </div>
    )
  }
  return (
    <div
      data-aviso={aviso.id}
      data-destino="sem-tela"
      className="flex min-h-14 min-w-0 flex-wrap items-start gap-3 px-4 py-3"
    >
      <Icon name={icone} className="mt-0.5 text-primary" />
      <div className="min-w-0 flex-[1_1_8rem]">
        <b className="block text-corpo font-semibold wrap-break-word">{aviso.texto}</b>
        {descricao !== "" && (
          <span className="block text-corpo-p text-muted-foreground">{descricao}</span>
        )}
      </div>
      <div className="ml-auto flex flex-none flex-col items-end gap-1">
        {!aviso.lida && (
          <span className="flex items-center gap-2">
            <MarcaDeNaoLido />
          </span>
        )}
        {!aviso.lida && (
          <Botao
            variante="texto"
            tamanho="p"
            icone="done"
            carregando={marcando}
            onClick={() => aoMarcar(aviso)}
          >
            Marcar como lida
          </Botao>
        )}
      </div>
    </div>
  )
}

/**
 * Avisos (`/avisos`): a lista do servidor, marcar um grupo ou todos como lidos
 * e abrir o destino que ele devolve — só quando a tela existe no app novo.
 * Destino sem tela (evento, grupo, publicação, pedido, chamados, guia) aparece
 * sem link, nunca como botão morto.
 */
export function Avisos() {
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
        <Lista variante="linhas" className="mt-3">
          {lista.avisos.map((aviso) => (
            <LinhaDeAviso
              key={aviso.id}
              aviso={aviso}
              marcando={marcandoGrupo === aviso.grupo}
              aoAbrir={abrir}
              aoMarcar={marcarComoLida}
            />
          ))}
        </Lista>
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
    <div className="-mx-4 min-w-0 pb-4">
      <header className="flex flex-wrap items-start justify-between gap-2 px-4 pt-2">
        <div className="min-w-0">
          <h1 className="disp text-titulo-1">Avisos</h1>
          <p className="mt-1 text-corpo text-muted-foreground">
            O que aconteceu na cidade enquanto você estava fora.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Botao
            variante="tonal"
            tamanho="p"
            icone="chat"
            onClick={() => void navegar({ href: CAMINHO_DAS_CONVERSAS })}
          >
            Conversas
          </Botao>
          {lista !== null && naoLidos > 0 && (
            <Botao
              variante="tonal"
              tamanho="p"
              icone="done_all"
              carregando={marcandoTodas}
              onClick={marcarTodas}
            >
              Marcar todas como lidas
            </Botao>
          )}
        </div>
      </header>
      {conteudo}
    </div>
  )
}
