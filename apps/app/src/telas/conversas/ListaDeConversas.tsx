import { useLocation, useNavigate } from "@tanstack/react-router"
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
import { abrirConversa, caminhoDosDesapegos } from "@/src/conversas/navegacao"
import { Botao, Esqueleto, Estado, LinhaAjuste, Lista, TEXTOS } from "@/src/ds"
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
      data-lida={conversa.porLer ? "nao" : "sim"}
      className="min-w-0"
    >
      <LinhaAjuste
        icone="chat"
        titulo={conversa.nome}
        desc={descricaoDaConversa(conversa)}
        onClick={() => aoAbrir(conversa.id)}
        className={selecionada ? "bg-secondary" : ""}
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
export function LateralDeConversas({ selecionada }: { selecionada: string }) {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const consulta = useCaixaDeConversas()
  const esconder = escondeDadosPorPermissao(consulta)
  const caixa = esconder || consulta.data === undefined ? null : juntarCaixa(consulta.data.pages)
  const erro = caixa === null && consulta.isError ? consulta.error : null
  const pausada = caixa === null && !consulta.isError && pausadaSemDado(consulta)
  const carregando = caixa === null && !consulta.isError && !pausada

  if (carregando) {
    return (
      <div className="grid gap-2 px-4 py-3" role="status" aria-label="Carregando conversas">
        <Esqueleto variante="linha" />
        <Esqueleto variante="linha" />
        <Esqueleto variante="linha" />
      </div>
    )
  }
  if (pausada) return <SemConexao tentar={() => void consulta.refetch()} className="py-4" />
  if (erro !== null) {
    if (esconder || estadoDaFalha(erro) === "sem-permissao") {
      const acao = acaoDePermissao(erro)
      return (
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
    }
    return (
      <Estado
        tipo={estadoDaFalha(erro) === "sem-conexao" ? "sem-conexao" : "erro"}
        titulo={estadoDaFalha(erro) === "sem-conexao" ? TEXTOS.estados.semConexao : "Não carregou"}
        descricao={mensagemDaFalha(erro, "caixa")}
        acao={TEXTOS.acoes.tentarDeNovo}
        onAcao={() => void consulta.refetch()}
        className="py-4"
      />
    )
  }
  if (caixa === null) return null
  if (caixa.conversas.length === 0) {
    return (
      <p className="px-4 py-3 text-corpo-p text-muted-foreground">
        Nenhuma conversa ainda. Quando alguém responder, ela aparece aqui.
      </p>
    )
  }
  return (
    <ListaDeConversas
      conversas={caixa.conversas}
      selecionada={selecionada}
      aoAbrir={(id) => {
        if (id !== selecionada) void abrirConversa({ navegar, id, substituir: true })
      }}
      className="mt-2"
    />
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
