import { useLocation, useNavigate } from "@tanstack/react-router"
import { LinhaAjuste, Lista } from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { OPCOES_DE_VOCE, opcaoDaUrl } from "@/src/voce/opcoes"

/** Lista de opções do Você: barra lateral no computador, lista do celular no resumo. */
export function MenuDeVoce({ className }: { className?: string }) {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const atual = opcaoDaUrl(localizacao.pathname, localizacao.searchStr)
  return (
    <nav aria-label="Opções de Você" className={cn("min-w-0", className)}>
      <Lista variante="linhas" className="mx-0 lg:rounded-folha lg:bg-card">
        {OPCOES_DE_VOCE.map((opcao) => {
          const ativo = atual === opcao.id
          return (
            <div
              key={opcao.id}
              aria-current={ativo ? "page" : undefined}
              className={cn("overflow-hidden", ativo && "rounded-folha bg-secondary")}
            >
              <LinhaAjuste
                icone={opcao.icone}
                titulo={opcao.titulo}
                onClick={() => void navegar({ href: opcao.href })}
              />
            </div>
          )
        })}
      </Lista>
    </nav>
  )
}
