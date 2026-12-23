import {
  type ComponentProps,
  type ReactNode,
  type UIEvent,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react"
import { estaDigitando, estaOcupado } from "../../navegacao/atalhos"
import { temMudancaNoDetalhe } from "../../navegacao/detalhe"
import {
  guardarRolagemDaColuna,
  lerRolagemDaColuna,
  transferirRolagemDaColunaParaPagina,
  transferirRolagemDaPaginaParaColuna,
} from "../../navegacao/rolagem-coluna"
import { acaoDaTeclaDaLista, marcarLinhaPorSeta } from "../../navegacao/teclado"
import { cn } from "../cn"
import { Botao } from "../componentes/Botao"
import { Icon, type NomeIcone } from "../componentes/Icon"
import { useDisposicao } from "../disposicao"

/** A coluna que se abre ao lado da lista: em uma coluna só, toma o lugar dela. */
export function Painel({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn("min-h-0 min-w-0 overflow-hidden rounded-folha bg-background", className)}
      {...props}
    />
  )
}

export function Lado({
  aberto = true,
  voltar,
  volta = "Voltar",
  fechar = "Fechar",
  className,
  children,
}: {
  /** falso: no celular não aparece; no computador aparece o painel vazio */
  aberto?: boolean
  voltar?: (() => void) | undefined
  volta?: string
  fechar?: string
  className?: string | undefined
  children: ReactNode
}) {
  const disposicao = useDisposicao()
  if (disposicao.umaColuna && !aberto) return null
  return (
    <div
      data-detalhe=""
      className={cn(
        disposicao.umaColuna ? "min-w-0" : "flex min-h-0 min-w-0 flex-1 flex-col",
        className,
      )}
    >
      {voltar && (
        <div className={cn("flex-none", disposicao.umaColuna && "px-2 pb-2")}>
          <Botao
            variante="texto"
            icone={disposicao.umaColuna ? "arrow_back" : "close"}
            onClick={voltar}
          >
            {disposicao.umaColuna ? volta : fechar}
          </Botao>
        </div>
      )}
      {children}
    </div>
  )
}

export function ListaEDetalhe({
  children,
  className,
}: {
  children: ReactNode
  className?: string | undefined
}) {
  const disposicao = useDisposicao()
  return (
    <div
      className={cn(
        disposicao.umaColuna ? "min-w-0" : "flex min-h-0 min-w-0 flex-1 gap-6",
        className,
      )}
    >
      {children}
    </div>
  )
}

export function Vazio({
  icone,
  titulo,
  texto,
  acao,
  onAcao,
}: {
  icone: NomeIcone
  titulo: string
  texto?: string
  acao?: string
  onAcao?: () => void
}) {
  return (
    <div className="grid h-full min-h-0 flex-1 place-content-center justify-items-center gap-2 p-8 text-center">
      <span className="grid size-16 place-items-center rounded-pilula bg-secondary text-primary">
        <Icon name={icone} className="text-titulo-3" />
      </span>
      <h2 className="disp mt-2 text-titulo-3">{titulo}</h2>
      {texto && <p className="max-w-sm text-corpo text-pretty text-muted-foreground">{texto}</p>}
      {acao && onAcao && (
        <Botao className="mt-4" onClick={onAcao}>
          {acao}
        </Botao>
      )}
    </div>
  )
}

/**
 * Setas trocam o item aberto sem tirar a mão do teclado; Esc fecha o detalhe.
 * Campo de texto, menu, folha ou diálogo abertos ficam com as teclas; com o
 * foco no detalhe a seta rola a coluna do detalhe, e formulário com texto no
 * detalhe não é descartado por Esc nem por seta.
 */
export function useTeclado(
  ids: readonly string[],
  atual: string,
  escolher: (id: string, pelaSeta?: boolean) => void,
  esc?: (() => void) | undefined,
  ativo = true,
) {
  const r = useRef({ ids, atual, escolher, esc, ativo })
  useLayoutEffect(() => {
    r.current = { ids, atual, escolher, esc, ativo }
  })
  useEffect(() => {
    const f = (ev: KeyboardEvent) => {
      const { ids, atual, escolher, esc, ativo } = r.current
      if (!ativo || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return
      if (ev.key !== "Escape" && ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return
      const alvo = ev.target instanceof Element ? ev.target : null
      const naColunaDaLista = alvo === document.body || alvo?.closest("[data-lista]") !== null
      const acao = acaoDaTeclaDaLista({
        tecla: ev.key,
        ids,
        atual,
        podeFechar: esc !== undefined,
        digitando: estaDigitando(ev.target),
        ocupado: estaOcupado(document),
        naColunaDaLista,
        temMudancaNoDetalhe: temMudancaNoDetalhe(document),
      })
      if (acao === null) return
      ev.preventDefault()
      if (acao.tipo === "fechar") {
        esc?.()
        return
      }
      marcarLinhaPorSeta(acao.id)
      escolher(acao.id, true)
    }
    window.addEventListener("keydown", f)
    return () => window.removeEventListener("keydown", f)
  }, [])
}

/** Cada coluna guarda a própria rolagem entre trocas de tela e ao cruzar o corte. */
export function useRolagemGuardada(chave: string, pagina?: string) {
  const ref = useRef<HTMLDivElement>(null)
  const { umaColuna } = useDisposicao()
  const anterior = useRef({ chave, umaColuna })
  useLayoutEffect(() => {
    const antes = anterior.current
    anterior.current = { chave, umaColuna }
    const caixa = ref.current
    if (caixa === null) return
    if (umaColuna) {
      if (!antes.umaColuna && antes.chave === chave && pagina !== undefined) {
        const main = caixa.closest("main")
        if (main !== null) main.scrollTop = transferirRolagemDaColunaParaPagina(chave)
      }
      return
    }
    if (antes.umaColuna && antes.chave === chave && pagina !== undefined) {
      caixa.scrollTop = transferirRolagemDaPaginaParaColuna(chave, pagina)
      return
    }
    caixa.scrollTop = lerRolagemDaColuna(chave)
  }, [chave, umaColuna, pagina])
  return {
    ref,
    onScroll: (evento: UIEvent<HTMLDivElement>) => {
      if (umaColuna) return
      guardarRolagemDaColuna(chave, evento.currentTarget.scrollTop)
    },
  }
}
