import { beforeEach, expect, it, vi } from "vitest"
import { responderChamado } from "web/app/(admin)/painel/acoes/ajuda"
import { ROTULOS_DE_ASSUNTO_DE_AJUDA, rotuloDoAssuntoDeAjuda } from "web/lib/support/topicos"

const mock = vi.hoisted(() => ({
  rpc: vi.fn(),
  operador: vi.fn(),
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
}))
vi.mock("web/lib/admin/operator", async (original) => ({
  ...(await original<typeof import("web/lib/admin/operator")>()),
  requireOperatorId: mock.operador,
}))
vi.mock("web/lib/supabase/server", () => ({ createServerClient: () => ({ rpc: mock.rpc }) }))
vi.mock("next/navigation", () => ({ redirect: mock.redirect }))
vi.mock("next/cache", () => ({ revalidatePath: mock.revalidatePath }))

const id = "10000000-0000-4000-8000-000000000031"
const operador = "10000000-0000-4000-8000-000000000032"

function formulario(resposta: string, confirmar = true) {
  const form = new FormData()
  form.set("resposta", resposta)
  if (confirmar) form.set("confirmar", "sim")
  form.set("p_operator_id", "identidade falsificada")
  return form
}

beforeEach(() => {
  vi.resetAllMocks()
  mock.operador.mockResolvedValue(operador)
  mock.rpc.mockResolvedValue({ data: { id }, error: null })
  mock.redirect.mockImplementation(() => {
    throw new Error("REDIRECT")
  })
})

it("recusa quem não é operador antes de responder", async () => {
  mock.operador.mockResolvedValue(null)
  expect(await responderChamado(id, "", formulario("Resposta válida."))).toContain("permissão")
  expect(mock.rpc).not.toHaveBeenCalled()
})

it("responde com a identidade do servidor, revalida a fila e fica na tela", async () => {
  expect(await responderChamado(id, "", formulario("  Resposta ao pedido de ajuda.  "))).toBe("")
  expect(mock.rpc).toHaveBeenCalledWith("operator_answer_support_ticket", {
    p_operator_id: operador,
    p_ticket_id: id,
    p_reply: "Resposta ao pedido de ajuda.",
  })
  expect(mock.revalidatePath).toHaveBeenCalledWith("/painel", "layout")
  expect(mock.redirect).not.toHaveBeenCalled()
})

it("exige resposta e confirmação antes de chamar o banco", async () => {
  for (const [texto, confirmado] of [
    ["", true],
    ["Resposta sem confirmação.", false],
    ["a".repeat(4001), true],
  ] as const) {
    expect(await responderChamado(id, "", formulario(texto, confirmado))).toContain("confirmação")
  }
  expect(await responderChamado("nao-e-uuid", "", formulario("Resposta válida."))).toContain(
    "confirmação",
  )
  expect(mock.rpc).not.toHaveBeenCalled()
})

it("traduz chamado já respondido, inexistente e falha inesperada", async () => {
  mock.rpc.mockResolvedValueOnce({ error: { code: "55000", message: "already answered" } })
  expect(await responderChamado(id, "", formulario("Outra resposta."))).toContain(
    "já foi respondido",
  )

  mock.rpc.mockResolvedValueOnce({ error: { code: "P0002", message: "not found" } })
  expect(await responderChamado(id, "", formulario("Outra resposta."))).toContain("não encontrado")

  mock.rpc.mockResolvedValueOnce({ error: { code: "P0005", message: "purged" } })
  expect(await responderChamado(id, "", formulario("Outra resposta."))).toContain(
    "apagados pelo prazo de guarda",
  )

  mock.rpc.mockResolvedValueOnce({ error: { code: "XX000", message: "detalhe interno" } })
  const falha = await responderChamado(id, "", formulario("Outra resposta."))
  expect(falha).toContain("Não foi possível")
  expect(falha).not.toContain("detalhe interno")
})

it("não redireciona quando a RPC não devolve linha", async () => {
  mock.rpc.mockResolvedValue({ data: null, error: null })
  expect(await responderChamado(id, "", formulario("Resposta válida."))).toContain(
    "Não foi possível",
  )
  expect(mock.redirect).not.toHaveBeenCalled()
})

it("rótulos novos primeiro e antigos preservados para o histórico", () => {
  expect(ROTULOS_DE_ASSUNTO_DE_AJUDA.slice(0, 5)).toEqual([
    ["entrar", "Não consigo entrar"],
    ["defeito", "Algo não funciona"],
    ["seguranca", "Golpe ou abuso"],
    ["conta", "Minha conta e meus dados"],
    ["outro", "Dúvida ou sugestão"],
  ])
  expect(rotuloDoAssuntoDeAjuda("entrar")).toBe("Não consigo entrar")
  expect(rotuloDoAssuntoDeAjuda("defeito")).toBe("Algo não funciona")
  expect(rotuloDoAssuntoDeAjuda("comunidade")).toBe("Comunidade")
  expect(rotuloDoAssuntoDeAjuda("anuncios")).toBe("Anúncios")
  expect(rotuloDoAssuntoDeAjuda("desconhecido")).toBe("Outro")
})
