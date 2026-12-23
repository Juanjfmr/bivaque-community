import { describe, expect, it } from "vitest"
import { caminhoDosNegociosDoGrupo, lerGrupoDaUrl } from "@/lib/navegacao/grupos"
import { EXPLORAR } from "@/src/inicio/categorias"

describe("grupo na URL da aba Negócios", () => {
  it("monta o caminho pelo catálogo com o grupo do atalho", () => {
    expect(caminhoDosNegociosDoGrupo("reparos")).toBe("/negocios?grupo=reparos")
    expect(caminhoDosNegociosDoGrupo("saude")).toBe("/negocios?grupo=saude")
  })

  it("grupo fora do catálogo não vira link (negativo)", () => {
    expect(caminhoDosNegociosDoGrupo("inexistente")).toBeNull()
    expect(caminhoDosNegociosDoGrupo("")).toBeNull()
  })

  it("lê e valida o grupo da URL contra EXPLORAR", () => {
    const reparos = lerGrupoDaUrl({ grupo: "reparos" })
    expect(reparos?.id).toBe("reparos")
    expect(reparos?.rotulo).toBe("Casa e reparos")
    expect(lerGrupoDaUrl({ grupo: "saude" })?.id).toBe("saude")
  })

  it("ausente, torto ou desconhecido é null (negativo)", () => {
    expect(lerGrupoDaUrl({})).toBeNull()
    expect(lerGrupoDaUrl({ grupo: "" })).toBeNull()
    expect(lerGrupoDaUrl({ grupo: "mudança" })).toBeNull()
    expect(lerGrupoDaUrl({ grupo: 42 })).toBeNull()
    expect(lerGrupoDaUrl({ grupo: ["reparos"] })).toBeNull()
  })

  it("lê o texto bruto do searchStr sem o roteador converter o valor", () => {
    expect(lerGrupoDaUrl("?grupo=reparos")?.id).toBe("reparos")
    expect(lerGrupoDaUrl("grupo=saude")?.id).toBe("saude")
    expect(lerGrupoDaUrl("?grupo=42")).toBeNull()
    expect(lerGrupoDaUrl("?grupo=true")).toBeNull()
  })

  it("todos os grupos do catálogo têm id único e ícone próprio onde dois disputavam", () => {
    const ids = EXPLORAR.map((grupo) => grupo.id)
    expect(new Set(ids).size).toBe(ids.length)
    const icone = (id: string) => EXPLORAR.find((grupo) => grupo.id === id)?.icone
    expect(icone("mudanca")).toBe("local_shipping")
    expect(icone("automotivo")).toBe("directions_car")
    expect(icone("mudanca")).not.toBe(icone("automotivo"))
  })
})
