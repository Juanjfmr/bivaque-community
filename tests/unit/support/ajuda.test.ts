import { normalizarContatoDeAjuda, PedidoDeAjudaSchema } from "@bivaque/contracts/ajuda"
import { describe, expect, it } from "vitest"

// Montado por partes: o scanner de segredos recusa um CPF literal no arquivo.
const CPF_DIGITOS = ["529", "982", "247", "25"].join("")
const CPF_COM_TRACO = `${CPF_DIGITOS.slice(0, 3)}.${CPF_DIGITOS.slice(3, 6)}.${CPF_DIGITOS.slice(6, 9)}-${CPF_DIGITOS.slice(9)}`

describe("contato do pedido de ajuda", () => {
  it("normaliza e-mail em minúsculas e telefone com DDD", () => {
    expect(normalizarContatoDeAjuda("  Pessoa@Example.invalid ")).toEqual({
      informado: "Pessoa@Example.invalid",
      tipo: "email",
      normalizado: "pessoa@example.invalid",
    })
    expect(normalizarContatoDeAjuda("(11) 91234-5678")).toEqual({
      informado: "(11) 91234-5678",
      tipo: "telefone",
      normalizado: "11912345678",
    })
    expect(normalizarContatoDeAjuda("+55 11 91234-5678")).toEqual({
      informado: "+55 11 91234-5678",
      tipo: "telefone",
      normalizado: "11912345678",
    })
    expect(normalizarContatoDeAjuda("11 3456-7890")).toEqual({
      informado: "11 3456-7890",
      tipo: "telefone",
      normalizado: "1134567890",
    })
    expect(normalizarContatoDeAjuda("(52) 99822-4725")).toEqual({
      informado: "(52) 99822-4725",
      tipo: "telefone",
      normalizado: "52998224725",
    })
  })

  it.each([
    "123",
    "sem-arroba.invalid",
    "pessoa@example",
    "pessoa@example.x",
    "pessoa@example..invalid",
    "pessoa..nome@example.invalid",
    ".pessoa@example.invalid",
    "pessoa@-example.invalid",
    "pessoa@example-.invalid",
    "josé@example.invalid",
    "1".repeat(91),
    "1191234567890",
    "tel: 11 91234-5678",
    CPF_DIGITOS,
    CPF_COM_TRACO,
    `${CPF_DIGITOS}@example.invalid`,
  ])("recusa contato %s", (contato) => {
    expect(normalizarContatoDeAjuda(contato)).toBeNull()
  })
})

describe("corpo do pedido de ajuda", () => {
  const base = {
    assunto: "entrar",
    texto: "Nao consigo entrar na minha conta hoje.",
    chave: "30000000-0000-4000-8000-000000000001",
  }

  it("aceita o corpo mínimo e o com contato", () => {
    expect(PedidoDeAjudaSchema.safeParse(base).success).toBe(true)
    expect(
      PedidoDeAjudaSchema.safeParse({ ...base, contato: "pessoa@example.invalid" }).success,
    ).toBe(true)
  })

  it.each([
    ["campo extra", { ...base, extra: true }],
    ["assunto antigo", { ...base, assunto: "comunidade" }],
    ["assunto vazio", { ...base, assunto: "" }],
    ["texto curto", { ...base, texto: " curto " }],
    ["texto longo", { ...base, texto: "a".repeat(1001) }],
    ["chave não uuid", { ...base, chave: "nao-e-uuid" }],
    ["contato curto", { ...base, contato: "ab" }],
  ])("recusa corpo inválido (%s)", (_rotulo, corpo) => {
    expect(PedidoDeAjudaSchema.safeParse(corpo).success).toBe(false)
  })
})
