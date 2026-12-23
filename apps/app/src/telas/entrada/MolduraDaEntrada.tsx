import { lazy, type ReactNode, Suspense, useCallback, useRef, useState } from "react"
import { Botao, CenaRua, Passos } from "@/src/ds"

const AjudaDaEntrada = lazy(() =>
  import("../ajuda/AjudaDaEntrada").then((modulo) => ({ default: modulo.AjudaDaEntrada })),
)

export function MolduraDaEntrada({
  titulo,
  descricao,
  passo,
  progresso,
  cenaAlta,
  voltar,
  ajuda = false,
  aoAbrirAjuda,
  children,
}: {
  titulo: string
  descricao?: string
  passo?: string
  progresso?: { atual: number; total: number }
  cenaAlta?: boolean
  voltar?: () => void
  /** mostra o caminho discreto "Preciso de ajuda" no fim da tela */
  ajuda?: boolean
  /** quando informado, quem abre e fecha a folha é a tela de cima (sobrevive à troca de estado) */
  aoAbrirAjuda?: () => void
  children?: ReactNode
}) {
  const miolo = useRef<HTMLDivElement>(null)
  const [ajudaAberta, setAjudaAberta] = useState(false)
  const focarTitulo = useCallback((elemento: HTMLHeadingElement | null) => {
    if (!elemento) return
    miolo.current?.scrollTo({ top: 0 })
    elemento.focus({ preventScroll: true })
  }, [])

  return (
    <main className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] bg-background lg:grid-cols-2 lg:grid-rows-1">
      <CenaRua className={cenaAlta ? "h-48 lg:h-full" : "h-32 lg:h-full"} />
      <div ref={miolo} className="min-w-0 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-md gap-4 px-4 pt-4 pb-10 sm:px-6 lg:pt-12">
          {progresso && <Passos {...progresso} rotulo="Progresso da entrada" />}
          <div className="relative pt-12">
            <h1
              key={passo}
              ref={focarTitulo}
              tabIndex={-1}
              className="disp text-titulo-1 text-balance focus:outline-none"
            >
              {titulo}
            </h1>
            {voltar && (
              <Botao
                variante="texto"
                icone="arrow_back"
                className="absolute top-0 left-0 justify-self-start"
                onClick={voltar}
              >
                Voltar
              </Botao>
            )}
          </div>
          {descricao && <p className="text-corpo text-muted-foreground">{descricao}</p>}
          {children}
          {ajuda && (
            <div className="pt-2">
              <Botao
                variante="texto"
                tamanho="p"
                icone="help"
                className="justify-self-start"
                onClick={() => {
                  if (aoAbrirAjuda !== undefined) aoAbrirAjuda()
                  else setAjudaAberta(true)
                }}
              >
                Preciso de ajuda
              </Botao>
              {aoAbrirAjuda === undefined && ajudaAberta && (
                <Suspense fallback={null}>
                  <AjudaDaEntrada aberta={ajudaAberta} onFechar={() => setAjudaAberta(false)} />
                </Suspense>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
