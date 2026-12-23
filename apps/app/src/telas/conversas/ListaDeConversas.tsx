import { useLocation, useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { useEffect, useRef } from "react"
import type { ConversaDaCaixa } from "@/lib/dados/conversas"
import { horaDaCaixa } from "@/lib/texto"
import { juntarCaixa, useCaixaDeConversas } from "@/src/conversas/consulta"
import {
  acaoDePermissao,
  escondeDadosPorPermissao,
  estadoDaFalha,
  mensagemDaFalha,
  pausadaSemDado,
} from "@/src/conversas/estado"
import { caminhoDaConversa, caminhoDosDesapegos } from "@/src/conversas/navegacao"
import {
  Botao,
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
import { consumirFocoNaLinhaPorSeta, limparLinhaPorSeta } from "@/src/navegacao/teclado"
import { caminhoDeEntrada } from "@/src/sessao/guarda"
import { SemConexao } from "./Estados"

const ROTULO_NAO_LIDA = "Não lida"

function descricaoDaConversa(conversa: ConversaDaCaixa): string {
  const ultima = conversa.ultima.trim() === "" ? "Sem mensagens ainda" : conversa.ultima.trim()
  const hora = conversa.ultimaEm === null ? "" : horaDaCaixa(conversa.ultimaEm)
  return hora === "" ? ultima : `${ultima} · ${hora}`
}

/**
 * Uma linha da caixa: nome público, última mensagem com a hora e o marcador de
 * não lida. O nome é o único que o servidor manda; o aparelho não completa nada.
 * A hora caminha junto da prévia para o texto não ser espremido a 200%.
 */
export function LinhaDaConversa({
  conversa,
  selecionada = false,
  aoAbrir,
}: {
  conversa: ConversaDaCaixa
  selecionada?: boolean
  aoAbrir: (id: string) => void
}) {
  return (
    <div
      data-conversa={conversa.id}
      data-linha={conversa.id}
      data-lida={conversa.porLer ? "nao" : "sim"}
      className="min-w-0"
    >
      <LinhaAjuste
        icone="chat"
        titulo={conversa.nome}
        desc={descricaoDaConversa(conversa)}
        atual={selecionada}
        onClick={() => aoAbrir(conversa.id)}
        direita={
          <span className="ml-auto flex flex-none items-center gap-2">
            {conversa.porLer && (
              <>
                <span className="size-2.5 rounded-pilula bg-primary" aria-hidden="true" />
                <span className="sr-only">{ROTULO_NAO_LIDA}</span>
              </>
            )}
          </span>
        }
      />
    </div>
  )
}

export function ListaDeConversas({
  conversas,
  selecionada,
  aoAbrir,
  className,
}: {
  conversas: readonly ConversaDaCaixa[]
  selecionada?: string
  aoAbrir: (id: string) => void
  className?: string | undefined
}) {
  return (
    <Lista variante="linhas" className={className ?? ""}>
      {conversas.map((conversa) => (
        <LinhaDaConversa
          key={conversa.id}
          conversa={conversa}
          selecionada={selecionada === conversa.id}
          aoAbrir={aoAbrir}
        />
      ))}
    </Lista>
  )
}

/**
 * A caixa ao lado da conversa (1024 px+): a mesma consulta da caixa inteira.
 * Só a lista — o cabeçalho da caixa fica na tela `/conversas`, e abrir outra
 * conversa daqui usa `replace` para o Voltar continuar indo à lista.
 */
export function LateralDeConversas({
  selecionada,
  aoFechar,
}: {
  selecionada: string
  aoFechar?: (() => void) | undefined
}) {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const consulta = useCaixaDeConversas()
  const esconder = escondeDadosPorPermissao(consulta)
  const caixa = esconder || consulta.data === undefined ? null : juntarCaixa(consulta.data.pages)
  const erro = caixa === null && consulta.isError ? consulta.error : null
  const pausada = caixa === null && !consulta.isError && pausadaSemDado(consulta)
  const carregando = caixa === null && !consulta.isError && !pausada
  const conversas = caixa?.conversas ?? []
  const ids = conversas.map((conversa) => conversa.id)
  const raiz = useRef<HTMLDivElement>(null)
  const rolagem = useRolagemGuardada("conversas:lateral", localizacao.pathname)

  const abrir = (id: string, pelaSeta = false) => {
    if (!pelaSeta) limparLinhaPorSeta()
    if (id === selecionada) return
    const caminho = caminhoDaConversa(id)
    if (caminho === null) return
    void navegar({ href: caminho, replace: true, state: true })
  }
  useTeclado(
    ids,
    selecionada,
    abrir,
    emColuna && selecionada !== "" ? aoFechar : undefined,
    emColuna,
  )

  useEffect(() => {
    if (selecionada === "" || ids.length === 0) return
    const linha = raiz.current?.querySelector<HTMLButtonElement>(
      `[data-linha="${CSS.escape(selecionada)}"] button`,
    )
    if (linha === null || linha === undefined) return
    if (!consumirFocoNaLinhaPorSeta(selecionada)) return
    linha.scrollIntoView({ block: "nearest" })
    linha.focus({ preventScroll: true })
  }, [selecionada, ids.length])

  let conteudo: ReactNode = null
  if (carregando) {
    conteudo = (
      <div className="grid gap-2 px-4 py-3" role="status" aria-label="Carregando conversas">
        <Esqueleto variante="linha" />
        <Esqueleto variante="linha" />
        <Esqueleto variante="linha" />
      </div>
    )
  } else if (pausada) {
    conteudo = <SemConexao tentar={() => void consulta.refetch()} className="py-4" />
  } else if (erro !== null) {
    if (esconder || estadoDaFalha(erro) === "sem-permissao") {
      const acao = acaoDePermissao(erro)
      conteudo = (
        <Estado
          tipo="sem-permissao"
          titulo="Não foi possível abrir as conversas"
          descricao={mensagemDaFalha(erro, "caixa")}
          acao={acao === "entrar" ? TEXTOS.acoes.entrar : "Ver desapegos"}
          onAcao={() =>
            void navegar({
              href:
                acao === "entrar"
                  ? caminhoDeEntrada(localizacao.pathname, localizacao.searchStr)
                  : caminhoDosDesapegos(),
            })
          }
          className="py-4"
        />
      )
    } else {
      conteudo = (
        <Estado
          tipo={estadoDaFalha(erro) === "sem-conexao" ? "sem-conexao" : "erro"}
          titulo={
            estadoDaFalha(erro) === "sem-conexao" ? TEXTOS.estados.semConexao : "Não carregou"
          }
          descricao={mensagemDaFalha(erro, "caixa")}
          acao={TEXTOS.acoes.tentarDeNovo}
          onAcao={() => void consulta.refetch()}
          className="py-4"
        />
      )
    }
  } else if (caixa !== null) {
    conteudo =
      conversas.length === 0 ? (
        <p className="px-4 py-3 text-corpo-p text-muted-foreground">
          Nenhuma conversa ainda. Quando alguém responder, ela aparece aqui.
        </p>
      ) : (
        <ListaDeConversas
          conversas={conversas}
          selecionada={selecionada}
          aoAbrir={abrir}
          className="mt-2"
        />
      )
  }

  return (
    <section
      aria-label="Lista de conversas"
      data-lista=""
      className={cn("min-w-0", emColuna && "flex h-full min-h-0 flex-col")}
    >
      {emColuna && (
        <div className="flex flex-none items-center justify-between gap-2 px-4 pb-2">
          <h2 className="disp text-titulo-2">Conversas</h2>
        </div>
      )}
      <div
        ref={rolagem.ref}
        data-rolagem-lista=""
        onScroll={rolagem.onScroll}
        className={cn("min-w-0", emColuna && "min-h-0 flex-1 overflow-y-auto")}
      >
        <div ref={raiz} className="min-w-0">
          {conteudo}
        </div>
      </div>
    </section>
  )
}

/** Botão de "ver mais" da lista, usado pela página e pela lateral. */
export function VerMaisConversas({
  rotulo = "Ver mais conversas",
  carregando,
  aoVerMais,
}: {
  rotulo?: string
  carregando: boolean
  aoVerMais: () => void
}) {
  return (
    <div className="px-4 pt-3">
      <Botao
        variante="texto"
        cheio
        carregando={carregando}
        textoCarregando="Carregando"
        onClick={aoVerMais}
      >
        {rotulo}
      </Botao>
    </div>
  )
}
