import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { Avatar } from "@/src/ui/Avatar"
import { Stack } from "@/src/ui/Layout"
import { ListRow } from "@/src/ui/ListRow"
import { MediaFrame } from "@/src/ui/MediaFrame"

const html = renderToStaticMarkup

describe("ListRow", () => {
  it("tocável vira botão com seta; estática fica div", () => {
    const tocavel = html(ListRow({ titulo: "Família", subtitulo: "3 pessoas", aoTocar: () => {} }))
    expect(tocavel).toMatch(/^<button type="button" class="bv-row" data-linhas="2" data-tocavel/)
    expect(html(ListRow({ titulo: "Família" }))).toMatch(/^<div class="bv-row" data-linhas="1"/)
  })
})

describe("Avatar", () => {
  it("sem foto mostra as iniciais com o nome acessível", () => {
    const saida = html(createElement(Avatar, { nome: "ana maria souza" }))
    expect(saida).toContain(">AS<")
    expect(saida).toContain('aria-label="ana maria souza"')
  })
})

describe("MediaFrame", () => {
  it("com foto: aspecto reservado, lazy e decodificação assíncrona", () => {
    const saida = html(createElement(MediaFrame, { src: "/x.webp", alt: "Sala do apartamento" }))
    expect(saida).toContain('width="1200" height="900"')
    expect(saida).toContain('loading="lazy"')
    expect(saida).toContain('decoding="async"')
    expect(saida).toContain('alt="Sala do apartamento"')
  })

  it("prioridade carrega já, com fetchpriority alto", () => {
    const saida = html(createElement(MediaFrame, { src: "/x.webp", alt: "x", prioridade: true }))
    expect(saida).toContain('loading="eager"')
    expect(saida).toContain('fetchPriority="high"')
  })

  it("sem foto: placeholder neutro nomeado, sem imagem quebrada", () => {
    const saida = html(createElement(MediaFrame, { src: null, alt: "Bicicleta aro 29" }))
    expect(saida).not.toContain("<img")
    expect(saida).toContain('aria-label="Bicicleta aro 29 (foto indisponível)"')
  })

  it("prova negativa: ilustração editorial sem fonte não finge ser foto", () => {
    const saida = html(createElement(MediaFrame, { src: null, alt: "", tipo: "editorial" }))
    expect(saida).not.toContain("Foto indisponível")
  })
})

describe("Stack", () => {
  it("espaço só pela escala de tokens", () => {
    expect(html(Stack({ gap: 6, children: "x" }))).toBe(
      '<div class="bv-stack" data-gap="6">x</div>',
    )
  })
})
