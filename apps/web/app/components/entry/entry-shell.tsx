import type { ReactNode } from "react"

// PORT-002 (lote 4 da entrada): a casca da entrada do protótipo
// (`.en` e `.en-top` em entry.css, montadas por `entryTop` em account.js). O
// topo tem o nome e, quando a tela pede, o voltar. O corpo é
// livre: cada passo da entrada monta o próprio formulário.
//
// Este arquivo é servidor. O visual desta casca será refeito com o Design System
// Bivaque; por ora ela é só estrutura semântica.
type EntryShellProperties = Readonly<{
  action?: ReactNode
  backHref?: string | undefined
  children: ReactNode
}>

export function EntryShell({ action, backHref, children }: EntryShellProperties) {
  return (
    <div className="bv-skin bv-entry">
      <div className="en">
        <header className="en-top">
          {backHref ? (
            <a aria-label="Voltar" href={backHref}>
              Voltar
            </a>
          ) : null}
          <span className="en-brand">Bivaque</span>
          {action ? <div className="en-top-action">{action}</div> : null}
        </header>
        <div className="en-body">{children}</div>
      </div>
    </div>
  )
}
