import { useLocation, useNavigate } from "@tanstack/react-router"
import { type ReactNode, useEffect, useRef } from "react"
import { Botao, classeDaLista, Lado, useDisposicao, useRolagemGuardada, useTeclado } from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { consumirFocoNaLinhaPorSeta } from "@/src/navegacao/teclado"
import { useSessao } from "@/src/sessao/useSessao"
import { OPCOES_DO_MENU_DE_VOCE, opcaoDaUrl } from "@/src/voce/opcoes"
import { MenuDeVoce } from "./MenuDeVoce"

/**
 * Casca das telas do Você a partir de 62,5 rem: as seções ficam à esquerda e
 * a opção aberta (`?opcao=`, Salvos ou Bloqueados) ao lado, cada coluna com a
 * própria rolagem. Abaixo disso é uma coluna só, com Voltar ao resumo.
 */
export function LayoutDeVoce({
  children,
  comVoltar = false,
}: {
  children: ReactNode
  comVoltar?: boolean
}) {
  const navegar = useNavigate()
  const localizacao = useLocation()
  const disposicao = useDisposicao()
  const sessao = useSessao()
  const emColuna = !disposicao.umaColuna
  const contaCompleta = sessao.data?.estado === "conta"
  const atual = opcaoDaUrl(localizacao.pathname, localizacao.searchStr) ?? ""
  const raiz = useRef<HTMLDivElement>(null)
  const rolagemDoMenu = useRolagemGuardada("voce:menu")
  const rolagemDoDetalhe = useRolagemGuardada(
    `voce:${atual === "" ? "resumo" : atual}`,
    localizacao.pathname,
  )

  const idsDoMenu = OPCOES_DO_MENU_DE_VOCE.map((opcao) => opcao.id)
  const escolher = (id: string) => {
    const opcao = OPCOES_DO_MENU_DE_VOCE.find((item) => item.id === id)
    if (opcao !== undefined) void navegar({ href: opcao.href })
  }
  useTeclado(
    idsDoMenu,
    atual,
    escolher,
    emColuna && contaCompleta && atual !== "" ? () => void navegar({ href: "/voce" }) : undefined,
    emColuna && contaCompleta,
  )

  useEffect(() => {
    if (!emColuna || !contaCompleta || atual === "") return
    const linha = raiz.current?.querySelector<HTMLButtonElement>(
      `[data-linha="${CSS.escape(atual)}"] button`,
    )
    if (linha === null || linha === undefined) return
    if (!consumirFocoNaLinhaPorSeta(atual)) return
    linha.scrollIntoView({ block: "nearest" })
    linha.focus({ preventScroll: true })
  }, [emColuna, atual, contaCompleta])

  return (
    <div
      ref={raiz}
      className={cn(emColuna ? "flex h-full min-h-0 gap-6 px-6 pt-2 pb-6" : "-mx-4 min-w-0")}
    >
      {emColuna && contaCompleta && (
        <aside
          aria-label="Seções do Você"
          className={cn(
            "flex h-full min-h-0 flex-none flex-col",
            "min-w-0",
            classeDaLista(disposicao),
          )}
        >
          <div
            ref={rolagemDoMenu.ref}
            data-lista=""
            data-rolagem-lista=""
            onScroll={rolagemDoMenu.onScroll}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            <MenuDeVoce />
          </div>
        </aside>
      )}
      <Lado aberto className={cn("min-w-0", emColuna && "flex min-h-0 flex-1 flex-col")}>
        {!emColuna && comVoltar && (
          <div className="px-2 pt-2">
            <Botao
              variante="texto"
              tamanho="p"
              icone="arrow_back"
              onClick={() => void navegar({ href: "/voce" })}
            >
              Voltar para Você
            </Botao>
          </div>
        )}
        <div
          ref={rolagemDoDetalhe.ref}
          onScroll={rolagemDoDetalhe.onScroll}
          className={cn("min-w-0", emColuna && "min-h-0 flex-1 overflow-y-auto")}
        >
          {children}
        </div>
      </Lado>
    </div>
  )
}
