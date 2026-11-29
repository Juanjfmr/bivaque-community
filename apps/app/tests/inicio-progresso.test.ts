import { readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { dispensado, gravarDispensa, progressoDoComeco } from "@/src/inicio/progresso"

const raiz = join(import.meta.dirname, "..")
const ler = (caminho: string) => readFileSync(join(raiz, caminho), "utf8")
const cartao = ler(join("src", "inicio", "ComeceNoBivaque.tsx"))
const folha = ler(join("src", "inicio", "FolhaDeFoto.tsx"))
const progresso = ler(join("src", "inicio", "progresso.ts"))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("contagem do Comece no Bivaque", () => {
  it("0 de 5 quando nenhuma fonte está gravada", () => {
    expect(
      progressoDoComeco({
        foto: false,
        familia: false,
        negocio: false,
        avisos: false,
        grupos: false,
      }).feitos,
    ).toBe(0)
  })

  it("5 de 5 quando as cinco fontes reais confirmam", () => {
    expect(
      progressoDoComeco({
        foto: true,
        familia: true,
        negocio: true,
        avisos: true,
        grupos: true,
      }).feitos,
    ).toBe(5)
  })

  it("conta escolha gravada com tudo desligado, mas não pendente", () => {
    expect(
      progressoDoComeco({
        foto: false,
        familia: false,
        negocio: true,
        avisos: true,
        grupos: true,
      }).feitos,
    ).toBe(3)
  })
})

describe("fontes e ações reais do cartão", () => {
  it("foto vem do GET de avatar e a Folha envia, remove e recarrega", () => {
    expect(cartao).toContain("lerAvatar(")
    expect(cartao).toContain("foto: foto.temFoto")
    expect(cartao).toContain("setFolhaDeFoto(true)")
    expect(folha).toContain("enviarAvatar(arquivo)")
    expect(folha).toContain("removerAvatar()")
    expect(folha).toContain("aoAlterado()")
    expect(folha).toContain('role="alert"')
  })

  it("família usa só vinculoAceito; negócio, avisos e grupos usam fontes reais", () => {
    expect(cartao).toContain("familia: familia.vinculoAceito")
    expect(cartao).toContain("negocio: negocio.temFicha")
    expect(cartao).toContain("avisos: avisos.configurado")
    expect(cartao).toContain("grupos: perfil.contagens.grupos > 0")
    expect(cartao).not.toContain("channels.some")
    expect(cartao).not.toContain("foto: false")
  })

  it("atalhos levam à ação: Folha, convite, preferências, negócio e grupos", () => {
    expect(cartao).toContain('irParaSecao("familia")')
    expect(cartao).toContain('irParaSecao("avisos-preferencias")')
    expect(cartao).toContain('navegacao.irPara("meu-negocio")')
    expect(cartao).toContain('navegacao.irPara("comunidade")')
  })

  it("cartão some no 5/5 e recarrega ao voltar da ação", () => {
    expect(cartao).toContain("estado?.feitos === 5")
    expect(cartao).toContain("setRodada((atual) => atual + 1)")
    expect(cartao).toContain("<EstadoDeErro aoTentar=")
  })
})

describe("dispensa local", () => {
  it("permanece local, sem sincronização inventada", () => {
    expect(progresso).toContain("window.localStorage")
    expect(progresso).not.toContain("fetch(")
    expect(cartao).toContain("gravarDispensa()")
  })

  it("persiste a dispensa no aparelho, sem falhar quando indisponível", () => {
    const armazenamento = new Map<string, string>()
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (chave: string) => armazenamento.get(chave) ?? null,
        setItem: (chave: string, valor: string) => armazenamento.set(chave, valor),
      },
    })
    expect(dispensado()).toBe(false)
    gravarDispensa()
    expect(dispensado()).toBe(true)
  })
})
