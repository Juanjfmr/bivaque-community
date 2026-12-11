import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { EntryConsent } from "web/app/(preauth)/login/components/entry-consent"

// A linha do aceite da entrada: o nome acessível é o texto puro (o rótulo visível
// tem links), os três documentos abrem em outra aba sem referrer e o estado da
// caixa é controlado por quem a usa. Os testes de renderização do adaptador
// material saíram com ele; este cobre o componente que ficou.

const TEXTO = "Li e aceito a Política de Privacidade, o Termo de Uso e o Código de Conduta."
const NOTA = "Pelo Google, o aceite vem no passo seguinte."

function renderizar(checked: boolean, note?: "google" | "signup") {
  return renderToStaticMarkup(
    createElement(EntryConsent, { checked, note, onChange: () => undefined }),
  )
}

describe("EntryConsent", () => {
  it("o nome acessível da caixa é a frase pura, sem os links", () => {
    expect(renderizar(false)).toContain(`aria-label="${TEXTO}"`)
  })

  it("no cadastro o nome acessível leva a nota do Google; no passo do Google não", () => {
    expect(renderizar(false, "signup")).toContain(`aria-label="${TEXTO} ${NOTA}"`)
    expect(renderizar(false, "google")).toContain(`aria-label="${TEXTO}"`)
    expect(renderizar(false, "google")).not.toContain(NOTA)
  })

  it("os três documentos são links para outra aba, sem referrer", () => {
    const html = renderizar(false)
    for (const caminho of ["/privacidade", "/termos-de-uso", "/codigo-de-conduta"]) {
      const link = html.match(new RegExp(`<a [^>]*href="${caminho}"[^>]*>`))?.[0]
      expect(link, caminho).toBeDefined()
      expect(link).toContain('target="_blank"')
      expect(link).toContain('rel="noreferrer"')
    }
    expect(html.match(/<a /g)?.length).toBe(3)
  })

  it("a caixa segue o estado controlado", () => {
    const marcada = renderizar(true).match(/<input [^>]*>/)?.[0] ?? ""
    const desmarcada = renderizar(false).match(/<input [^>]*>/)?.[0] ?? ""
    expect(marcada).toContain('type="checkbox"')
    expect(marcada).toContain('checked=""')
    expect(desmarcada).toContain('type="checkbox"')
    expect(desmarcada).not.toContain("checked")
  })
})
