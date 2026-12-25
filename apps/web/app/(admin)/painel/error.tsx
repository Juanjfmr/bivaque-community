"use client"

import { BOTAO, PAGINA } from "./estilos"

export default function ErroDoPainel({ reset }: { reset: () => void }) {
  return (
    <div className={PAGINA} role="alert">
      <p className="text-sm">Algo deu errado nesta tela. Nada foi alterado por esta falha.</p>
      <button type="button" onClick={reset} className={BOTAO}>
        Tentar de novo
      </button>
    </div>
  )
}
