import { useEffect, useRef } from "react"
import { Botao, Etiqueta } from "@/src/ds"
import type { PassoDaMudanca } from "@/src/mudanca/conteudo"
import { TEXTOS_DA_MUDANCA } from "@/src/mudanca/conteudo"
import { consumirLinhaPorSeta } from "@/src/navegacao/teclado"
import { ResolvePasso } from "./ResolvePasso"

/** Descrição, situação, "Não preciso" e o que resolve o passo (celular e computador). */
export function ConteudoDoPasso({
  passo,
  feito,
  quando,
  bairro,
  escopo,
  aoDispensar,
}: {
  passo: PassoDaMudanca
  feito: boolean
  quando: string
  bairro: string | null
  escopo: string
  aoDispensar: () => void
}) {
  const agora = quando === TEXTOS_DA_MUDANCA.daParaFazerAgora
  return (
    <div className="grid gap-1">
      <p className="pb-2 text-corpo-p leading-5 text-muted-foreground">{passo.descricao}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Etiqueta tom={feito || agora ? "ceu" : "primaria"}>
          {feito ? TEXTOS_DA_MUDANCA.feito : quando}
        </Etiqueta>
        <span className="flex-1" />
        <Botao variante="texto" tamanho="p" onClick={aoDispensar}>
          {TEXTOS_DA_MUDANCA.naoPreciso}
        </Botao>
      </div>
      <ResolvePasso passo={passo} bairro={bairro} escopo={escopo} />
    </div>
  )
}

/** O passo aberto ao lado da lista, no computador. */
export function DetalheDoPasso({
  passo,
  feito,
  quando,
  bairro,
  escopo,
  aoDispensar,
}: {
  passo: PassoDaMudanca
  feito: boolean
  quando: string
  bairro: string | null
  escopo: string
  aoDispensar: () => void
}) {
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (consumirLinhaPorSeta(passo.id)) return
    const titulo = caixa.current?.querySelector<HTMLElement>("h2")
    if (titulo === null || titulo === undefined) return
    titulo.tabIndex = -1
    titulo.focus({ preventScroll: true })
  }, [passo.id])

  return (
    <div ref={caixa} className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-4">
      <h2 className="disp pb-1 text-titulo-2 wrap-break-word outline-none">{passo.titulo}</h2>
      <ConteudoDoPasso
        passo={passo}
        feito={feito}
        quando={quando}
        bairro={bairro}
        escopo={escopo}
        aoDispensar={aoDispensar}
      />
    </div>
  )
}
