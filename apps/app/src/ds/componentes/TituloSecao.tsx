import { Botao } from "./Botao"

/** Título de seção com ação à direita. */
export function TituloSecao({
  titulo,
  acao,
  onAcao,
  sub,
}: {
  titulo: string
  acao?: string
  onAcao?: () => void
  sub?: string
}) {
  return (
    <div className="flex items-end justify-between px-4 pt-7 pb-3">
      <div>
        <h2 className="disp text-titulo-3">{titulo}</h2>
        {sub && <p className="text-corpo-p text-muted-foreground">{sub}</p>}
      </div>
      {acao && (
        <Botao variante="texto" tamanho="p" className="-mr-2" onClick={onAcao}>
          {acao}
        </Botao>
      )}
    </div>
  )
}
