import { useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { Botao } from "@/src/ds"
import { MenuDeVoce } from "./MenuDeVoce"

/**
 * Casca das telas do Você a partir de 1024 px: a lista de opções fica ao lado
 * do detalhe. No celular é uma coluna só, com Voltar ao resumo.
 */
export function LayoutDeVoce({
  children,
  comVoltar = false,
}: {
  children: ReactNode
  comVoltar?: boolean
}) {
  const navegar = useNavigate()
  return (
    <div className="-mx-4 min-w-0 lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start lg:gap-10 lg:px-4">
      <aside className="hidden min-w-0 lg:block">
        <MenuDeVoce />
      </aside>
      <div className="min-w-0">
        {comVoltar && (
          <div className="px-2 pt-2 lg:hidden">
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
        {children}
      </div>
    </div>
  )
}
