import { describe, expect, it, vi } from "vitest"
import { comMesmoNome, escolherDaAgenda, lerContato } from "@/src/negocios/contato-escolhido"
import { estadoParaAssumir, semMarcaDeAssumir, veioParaAssumir } from "@/src/negocios/ficha"

describe("contato escolhido para a sugestão", () => {
  it("lê o número digitado, a mensagem colada, o link e o 0800", () => {
    expect(lerContato("(92) 90000-0001")).toEqual({ nome: "", telefone: "+5592900000001" })
    expect(lerContato("*Oficina do Zé*\n+55 92 90000-0001")).toEqual({
      nome: "Oficina do Zé",
      telefone: "+5592900000001",
    })
    expect(lerContato("Chama aqui https://wa.me/5592900000001")?.telefone).toBe("+5592900000001")
    expect(lerContato("0800 123 4567")?.telefone).toBe("+558001234567")
  })

  it("lê um arquivo de contato, com linha quebrada e acento codificado", () => {
    const arquivo = [
      "BEGIN:VCARD",
      "FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Jos=C3=A9 El",
      " =C3=A9trica",
      "TEL;TYPE=CELL:+55 92 90000-0001",
      "END:VCARD",
    ].join("\r\n")
    expect(lerContato(arquivo)).toEqual({ nome: "José Elétrica", telefone: "+5592900000001" })
  })

  it("sem telefone brasileiro com DDD não há contato (negativo)", () => {
    for (const texto of [
      "",
      "Oficina do Zé",
      "90000-0001",
      "123",
      "BEGIN:VCARD\nFN:Zé\nEND:VCARD",
    ]) {
      expect(lerContato(texto), texto).toBeNull()
    }
  })

  it("a agenda abre para um contato só; fechar sem escolher não é erro", async () => {
    const select = vi.fn(async () => [{ name: ["Zé"], tel: ["9", "92 90000-0001"] }])
    await expect(escolherDaAgenda({ select })).resolves.toEqual({
      nome: "Zé",
      telefone: "+5592900000001",
    })
    expect(select).toHaveBeenCalledWith(["name", "tel"], { multiple: false })
    await expect(escolherDaAgenda({ select: async () => [] })).resolves.toBeNull()
    await expect(escolherDaAgenda({ select: async () => [{ tel: ["9"] }] })).resolves.toBe(
      "sem-telefone",
    )
  })

  it("mesmo nome ignora acento e caixa, e não casa pedaço de nome", () => {
    const negocios = [{ nome: "Oficina do Zé" }]
    expect(comMesmoNome(negocios, " oficina  do ze ")).toBe(negocios[0])
    expect(comMesmoNome(negocios, "Oficina")).toBeUndefined()
    expect(comMesmoNome([{ nome: "Zé" }], "Zé")).toBeUndefined()
  })
})

describe("assumir a partir de Meu negócio", () => {
  it("a marca viaja no histórico sem apagar o resto do estado", () => {
    const estado = estadoParaAssumir({ origem: "lista" })
    expect(estado).toMatchObject({ origem: "lista" })
    expect(veioParaAssumir(estado)).toBe(true)
    expect(semMarcaDeAssumir(estado)).toEqual({ origem: "lista" })
    expect(veioParaAssumir({ origem: "lista" })).toBe(false)
    expect(veioParaAssumir(null)).toBe(false)
  })
})
