"use client"

import { useParams } from "@tanstack/react-router"
import { MessagesSquare } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { CabecaDePagina } from "@/components/bivaque/cabeca-de-pagina"
import { CartaoDePublicacao } from "@/components/bivaque/cartao-de-publicacao"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { Etiqueta } from "@/components/bivaque/etiqueta"
import { Icone } from "@/components/bivaque/icone"
import {
  buscarGrupo,
  type DetalheDoGrupo,
  lerPerguntasDoGrupo,
  type OrdemDoGrupo,
  type PerguntaDoGrupo,
  type PublicacaoCriada,
} from "@/lib/dados/grupos"
import { lerDaLista, mudancaDaLista } from "@/lib/navegacao/listas"
import {
  useCargaDaLista,
  useEntradaDaTela,
  useNavegacao,
  useRolagemEFoco,
} from "@/lib/navegacao/react"
import { useAcoesDaPublicacao } from "@/src/grupos/AcoesDaPublicacao"
import { ConviteEAvisos } from "@/src/grupos/ConviteEAvisos"
import { Escrever } from "@/src/grupos/Escrever"
import { EstadoDaLeitura } from "@/src/grupos/EstadoDaLeitura"
import {
  anuncioDaPublicacao,
  colocarNaLista,
  comPublicacaoRecente,
  retemOTopo,
} from "@/src/grupos/lista-do-grupo"
import { Participacao } from "@/src/grupos/Participacao"
import { Botao as BotaoPeca, Vazio } from "@/src/pecas/pecas"
import "@/src/grupos/grupo-coluna.css"
import { semConfirmacao } from "@/src/grupos/publicacao"
import { quandoDe } from "@/src/telas/comum"

/**
 * A primeira página como estava antes da primeira publicação desta visita; é
 * o cursor que a releitura depois de publicar usa. Vira `null` assim que a
 * lista deixa a página de cima, porque dali em diante o cursor não casa mais.
 */
type BaseParaPublicar = Readonly<{ ordem: OrdemDoGrupo; proximo: string | null }>

/** O que cada ordem mostra quando não há nada: o vazio fala da ordem, não do grupo. */
const VAZIO_DO_GRUPO: Readonly<Record<OrdemDoGrupo, { titulo: string; texto: string }>> = {
  recentes: {
    titulo: "Ainda sem publicações",
    texto: "Quando alguém escrever no grupo, o que importa aparece aqui.",
  },
  discutidas: {
    titulo: "Ainda sem publicações",
    texto: "Quando alguém escrever no grupo, o que importa aparece aqui.",
  },
  salvas: {
    titulo: "Nada salvo neste grupo",
    texto: "Use Salvar numa publicação do grupo para encontrá-la aqui.",
  },
  ocultadas: {
    titulo: "Nada oculto neste grupo",
    texto: "Ocultar esconde uma publicação só de você; o que você ocultar aparece aqui.",
  },
}

/**
 * Depois de publicar, a tela do grupo é a única dona do foco: vai para a
 * publicação nova quando ela está na página; senão volta ao botão que abriu a
 * folha. O foco de chegada (useRolagemEFoco) só age ao entrar na tela.
 */
function focarQuemAbriu() {
  document
    .querySelector<HTMLElement>('[data-acao="escrever-grupo"]')
    ?.focus({ preventScroll: true })
}

export function Grupo() {
  const { id = "" } = useParams({ strict: false }) as { id?: string }
  const navegacao = useNavegacao()
  const [dados, setDados] = useState<DetalheDoGrupo | null>(null)
  const [erro, setErro] = useState<unknown>(null)
  const [rodada, setRodada] = useState(0)
  // A ordem mora na entrada (NAV-001): abrir uma publicação e voltar devolve a
  // lista na mesma aba e na mesma posição.
  const entrada = useEntradaDaTela()
  const [ordem, setOrdem] = useState<OrdemDoGrupo>(
    () =>
      lerDaLista(
        entrada.filtros,
        "grupo-ordem",
        ["recentes", "discutidas", "salvas", "ocultadas"],
        "recentes",
      ) as OrdemDoGrupo,
  )
  const [mais, setMais] = useState(false)
  const [erroMais, setErroMais] = useState(false)
  // As perguntas do grupo vivem na própria linha do banco e são lidas por rota
  // separada: elas formam o bloco de cima do feed, sem mexer no cursor dos posts.
  const [perguntas, setPerguntas] = useState<readonly PerguntaDoGrupo[]>([])
  const [erroDasPerguntas, setErroDasPerguntas] = useState(false)
  const [controle] = useState(() => new AbortController())
  const paginaPendente = useRef<AbortController | null>(null)
  const geracaoDoGrupo = useRef(0)
  // A publicação que acabou de entrar: recebe o foco uma vez, depois que a
  // releitura termina. `carimbo` sobe a cada envio e reinicia o anúncio.
  const [recemPublicada, setRecemPublicada] = useState<{ id: string; carimbo: number } | null>(null)
  const [anuncio, setAnuncio] = useState("")
  // A publicação que ficou com o foco continua focável depois que a marca de
  // recém-publicada sai: sem isso o navegador tira o foco do cartão.
  const [focada, setFocada] = useState<string | null>(null)
  const baseParaPublicar = useRef<BaseParaPublicar | null>(null)
  const envios = useRef(0)
  const acoes = useAcoesDaPublicacao({
    admin: dados?.grupo.admin ?? false,
    dono: dados?.grupo.dono ?? false,
    fixada: dados?.grupo.fixada ?? null,
    aoMudar: ({ publicacao, fixada }) =>
      setDados((atual) =>
        atual
          ? {
              ...atual,
              grupo: { ...atual.grupo, fixada },
              publicacoes: atual.publicacoes
                .map((p) => (p.id === publicacao.id ? publicacao : p))
                .filter((p) =>
                  ordem === "ocultadas" ? p.oculta : !p.oculta && (ordem !== "salvas" || p.salva),
                ),
            }
          : atual,
      ),
  })
  // A lista só devolve a rolagem quando o dado chegou (NAV-001).
  const carga = useCargaDaLista(dados !== null || erro !== null)
  useRolagemEFoco(carga)
  useEffect(() => () => controle.abort(), [controle])
  useEffect(() => {
    if (recemPublicada === null || dados === null) return
    const alvo = document.getElementById(`publicacao-${recemPublicada.id}`)
    setAnuncio(anuncioDaPublicacao(dados.publicacoes, recemPublicada.id))
    setRecemPublicada(null)
    if (alvo === null) {
      focarQuemAbriu()
      return
    }
    setFocada(recemPublicada.id)
    // Rola e foca sem animação: é um deslocamento de contexto, não um gesto.
    alvo.focus({ preventScroll: true })
    alvo.scrollIntoView({ block: "nearest", behavior: "instant" })
  }, [recemPublicada, dados])
  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada repete a leitura
  useEffect(() => {
    geracaoDoGrupo.current += 1
    paginaPendente.current?.abort()
    paginaPendente.current = null
    setMais(false)
    setErroMais(false)
    const pedido = new AbortController()
    setDados(null)
    setErro(null)
    setPerguntas([])
    setErroDasPerguntas(false)
    void buscarGrupo(id, { ordem, signal: pedido.signal })
      .then((lidos) => {
        if (pedido.signal.aborted) return
        baseParaPublicar.current = { ordem, proximo: lidos.proximo }
        setDados(lidos)
      })
      .catch((falha: unknown) => {
        if (!pedido.signal.aborted) setErro(falha)
      })
    void lerPerguntasDoGrupo(id, { signal: pedido.signal })
      .then((lidas) => {
        if (!pedido.signal.aborted) setPerguntas(lidas)
      })
      .catch(() => {
        // A falha das perguntas não derruba o feed dos posts: o bloco diz que
        // não leu, em vez de aparecer vazio como se o grupo não perguntasse.
        if (!pedido.signal.aborted) setErroDasPerguntas(true)
      })
    return () => {
      pedido.abort()
      geracaoDoGrupo.current += 1
      paginaPendente.current?.abort()
      paginaPendente.current = null
    }
  }, [id, ordem, rodada])
  async function carregarMais() {
    if (!dados?.proximo || mais || paginaPendente.current !== null) return
    const pedido = new AbortController()
    paginaPendente.current = pedido
    const geracao = geracaoDoGrupo.current
    const cursor = dados.proximo
    setMais(true)
    setErroMais(false)
    try {
      const pagina = await buscarGrupo(id, {
        ordem,
        depois: cursor,
        signal: pedido.signal,
      })
      if (pedido.signal.aborted || geracao !== geracaoDoGrupo.current) return
      setDados((atual) => {
        if (pedido.signal.aborted || geracao !== geracaoDoGrupo.current) return atual
        if (atual === null || atual.proximo !== cursor) return atual
        return { ...pagina, publicacoes: [...atual.publicacoes, ...pagina.publicacoes] }
      })
      // A lista saiu da página de cima: o cursor guardado não faz mais sentido.
      baseParaPublicar.current = null
    } catch {
      if (!pedido.signal.aborted && geracao === geracaoDoGrupo.current) setErroMais(true)
    } finally {
      if (paginaPendente.current === pedido) paginaPendente.current = null
      if (geracao === geracaoDoGrupo.current) setMais(false)
    }
  }
  /**
   * A publicação saiu. A lista é atualizada por inteiro — sem tela de
   * carregamento — para o cartão novo já trazer o nome de quem escreveu e ser
   * o primeiro item; a publicação recebe o foco quando os dados chegam.
   */
  async function aoPublicar(criada: PublicacaoCriada) {
    envios.current += 1
    const envio = envios.current
    const geracao = geracaoDoGrupo.current
    const base = baseParaPublicar.current
    const colocada = await colocarNaLista(id, criada, base, base?.ordem ?? ordem, {
      signal: controle.signal,
    }).catch(() => null)
    if (controle.signal.aborted || geracao !== geracaoDoGrupo.current) return
    if (colocada === null) {
      // Nada foi conferido: o cartão entra no começo e a leitura diz o que houve.
      setDados((atual) =>
        atual === null
          ? atual
          : {
              ...atual,
              publicacoes: comPublicacaoRecente(atual.publicacoes, criada.publicacao, null),
            },
      )
      setAnuncio(semConfirmacao({ primeiros: retemOTopo(ordem) }).frase)
      focarQuemAbriu()
      return
    }
    setDados((atual) => {
      if (atual === null) return atual
      return {
        ...atual,
        publicacoes: comPublicacaoRecente(atual.publicacoes, criada.publicacao, colocada.anterior),
        proximo: colocada.proximo ?? atual.proximo,
      }
    })
    if (colocada.entraNaLista) {
      setRecemPublicada({ id: criada.publicacao.id, carimbo: envio })
      return
    }
    setAnuncio(semConfirmacao({ primeiros: retemOTopo(base?.ordem ?? ordem) }).frase)
    focarQuemAbriu()
  }
  /**
   * A pergunta saiu: ela entra no bloco de cima do feed. O anúncio diz o que de
   * fato aconteceu — a mesma linha aparece nas Indicações da cidade com o nome
   * do grupo.
   */
  function aoPerguntar(criada: PerguntaDoGrupo) {
    setPerguntas((atuais) => [criada, ...atuais.filter((p) => p.id !== criada.id)])
    setAnuncio(
      "Pergunta publicada. Ela também aparece nas Indicações da cidade com o nome do grupo.",
    )
  }
  if (erro) return <EstadoDaLeitura erro={erro} aoTentar={() => setRodada((r) => r + 1)} />
  if (!dados)
    return (
      <section data-tela="grupo" className="min-w-0">
        <EsqueletoDeLista linhas={3} />
      </section>
    )
  const { grupo, publicacoes } = dados
  const primeira = recemPublicada !== null && publicacoes[0]?.id === recemPublicada.id
  const subtitulo = [
    dados.cidade,
    grupo.membros === null ? "" : `${grupo.membros} membros`,
    grupo.fechado ? "Fechado" : "Aberto",
  ]
    .filter((parte) => parte !== "")
    .join(" · ")
  // O vazio diz o que existe de fato na ordem escolhida: "sem publicações" num
  // filtro de salvas seria mentira sobre o grupo.
  const vazio = VAZIO_DO_GRUPO[ordem]
  return (
    <section data-tela="grupo" className="pc pc-embutido grupo-coluna grid min-w-0 gap-3">
      <CabecaDePagina
        titulo={<span className="break-words">{grupo.nome}</span>}
        subtitulo={
          <>
            {subtitulo} {grupo.admin ? <Etiqueta tom="neutro">Administrador</Etiqueta> : null}
          </>
        }
      />
      <Participacao
        key={grupo.id}
        grupo={grupo}
        aoMudar={(salvo) => {
          setDados((atual) =>
            atual
              ? {
                  ...atual,
                  grupo: salvo,
                  publicacoes: salvo.fechado && !salvo.membro ? [] : atual.publicacoes,
                  proximo: salvo.fechado && !salvo.membro ? null : atual.proximo,
                }
              : atual,
          )
          if (salvo.membro && !grupo.membro) {
            const geracao = geracaoDoGrupo.current
            void buscarGrupo(id, { ordem, signal: controle.signal })
              .then((lidos) => {
                if (!controle.signal.aborted && geracao === geracaoDoGrupo.current) setDados(lidos)
              })
              .catch((falha: unknown) => {
                if (!controle.signal.aborted && geracao === geracaoDoGrupo.current) setErro(falha)
              })
          }
        }}
      />
      <details data-regras-grupo="sim" className="border-y border-(--outline-variant)">
        <summary className="min-h-16 cursor-pointer text-base font-semibold">
          <span className="flex min-w-0 items-center gap-3">
            <Icone nome="gavel" className="shrink-0" /> Sobre o grupo e regras
          </span>
          <Icone nome="expand_more" className="shrink-0" />
        </summary>
        <p className="mt-2 break-words whitespace-pre-wrap text-sm">
          {grupo.regras || "Este grupo ainda não informou regras."}
        </p>
      </details>
      {/* Chaves distintas de propósito: as duas peças são irmãs e o React recusa
          duas com o mesmo key; o id remonta as duas quando o grupo troca. */}
      {grupo.membro ? <ConviteEAvisos grupo={grupo} /> : null}
      {grupo.membro ? (
        <Escrever
          key={`escrever-${grupo.id}`}
          grupo={grupo}
          cidade={dados.cidade}
          aoPublicar={aoPublicar}
          aoPerguntar={aoPerguntar}
        />
      ) : null}
      {perguntas.length === 0 && !erroDasPerguntas ? null : (
        <section
          data-perguntas-do-grupo="sim"
          className="grid min-w-0 gap-2"
          aria-label="Perguntas"
        >
          <b className="text-sm">Perguntas do grupo</b>
          <small className="text-xs text-(--on-surface-variant)">
            As perguntas feitas aqui aparecem também nas Indicações da cidade.
          </small>
          {erroDasPerguntas ? (
            <p role="alert" className="text-sm text-(--destructive)">
              Não foi possível carregar as perguntas do grupo. As publicações abaixo continuam
              disponíveis.
            </p>
          ) : null}
          {perguntas.map((p) => (
            <CartaoDePublicacao
              key={p.id}
              publicacao={{
                id: p.id,
                tipo: "pergunta",
                autor: p.autor || "Membro do grupo",
                quando: quandoDe(p.criadaEm),
                texto: p.titulo,
                resolvida: p.resolvida,
                tambemNaCidade: p.grupo !== null,
                comentarios: p.respostas,
                uteis: 0,
              }}
              aoAbrirAutor={
                p.propria || p.autorId === ""
                  ? undefined
                  : () => void navegacao.irPara("perfil", { parametros: { id: p.autorId } })
              }
              aoComentar={() => void navegacao.irPara("pergunta", { parametros: { id: p.id } })}
            />
          ))}
        </section>
      )}
      {/* O foco já leva ao cartão; o anúncio garante que quem usa leitor de
          tela saiba o que houve, inclusive quando a publicação não entrou. */}
      <p aria-live="polite" data-anuncio-da-publicacao="sim" className="sr-only">
        {anuncio}
      </p>
      {grupo.fechado && !grupo.membro ? (
        <p className="rounded-xl bg-(--surface-low) px-3 py-3 text-sm">
          O conteúdo dos grupos fechados é reservado aos membros.
        </p>
      ) : (
        <>
          <div className="grupo-abas">
            <fieldset
              data-ordenacao-grupo="sim"
              aria-label="Ordenar publicações"
              className="flex min-w-0 gap-2 overflow-x-auto"
            >
              {(
                [
                  "recentes",
                  "discutidas",
                  ...(grupo.membro ? (["salvas", "ocultadas"] as const) : []),
                ] as const
              ).map((chave) => (
                <BotaoPeca
                  key={chave}
                  tom={ordem === chave ? "tom" : "contorno"}
                  aria-pressed={ordem === chave}
                  onClick={() => {
                    setOrdem(chave)
                    void navegacao.atualizar(mudancaDaLista("grupo-ordem", chave))
                  }}
                >
                  {
                    {
                      recentes: "Recentes",
                      discutidas: "Mais discutidas",
                      salvas: "Salvas",
                      ocultadas: "Ocultadas",
                    }[chave]
                  }
                </BotaoPeca>
              ))}
            </fieldset>
          </div>
          {publicacoes.length === 0 ? (
            <div data-estado="vazio">
              <Vazio
                icone={MessagesSquare}
                headingLevel="h2"
                titulo={grupo.membro ? vazio.titulo : "Conversas de quem participa"}
                descricao={
                  grupo.membro
                    ? vazio.texto
                    : "Entre no grupo para ler e escrever com quem já está."
                }
              />
            </div>
          ) : (
            publicacoes.map((p, indice) => (
              <div
                key={p.id}
                data-publicacao-na-lista="sim"
                data-primeira-da-lista={indice === 0 ? "sim" : undefined}
                className="grid min-w-0 gap-2"
              >
                {grupo.fixada === p.id ? (
                  <Etiqueta tom="neutro" icone="pin">
                    Publicação fixada
                  </Etiqueta>
                ) : null}
                <CartaoDePublicacao
                  alvoDeFoco={(primeira && p.id === recemPublicada?.id) || p.id === focada}
                  publicacao={{
                    ...p,
                    tipo: "publicacao",
                    autor: p.autor || "Membro do grupo",
                    quando: quandoDe(p.criadaEm),
                    menu: grupo.membro ? acoes.menu(p) : undefined,
                  }}
                  {...(grupo.membro ? { aoMarcarUtil: () => acoes.util(p) } : {})}
                  aoComentar={() =>
                    void navegacao.irPara("publicacao", { parametros: { id: p.id } })
                  }
                />
                {p.fotos.map((foto) => (
                  <img
                    key={foto}
                    src={foto}
                    alt="Foto da publicação"
                    className="h-auto w-full max-w-full rounded-2xl"
                  />
                ))}
              </div>
            ))
          )}
          {erroMais ? (
            <p role="alert">Não foi possível carregar mais publicações. Tente de novo.</p>
          ) : null}
          {dados.proximo ? (
            <Botao tom="tonal" disabled={mais} onClick={() => void carregarMais()}>
              {mais ? "Carregando…" : "Ver mais publicações"}
            </Botao>
          ) : null}
        </>
      )}
      {acoes.retorno}
    </section>
  )
}
