import { beforeEach, expect, it, vi } from "vitest"
import { decidirSugestao } from "web/app/(admin)/business-suggestions/[id]/actions"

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
function formulario(decisao: string) {
  const form = new FormData()
  form.set("decisao", decisao)
  form.set("confirmar", "sim")
  form.set("nome", "Mercearia de teste")
  form.set("categoria", "alimentacao")
  form.set("bairro", "Centro")
  form.set("telefone", "0800 000 0002")
  form.set("p_operator_id", "identidade falsificada")
  return form
}

beforeEach(() => {
  vi.resetAllMocks()
  mock.operador.mockResolvedValue(operador)
  mock.rpc.mockResolvedValue({ data: true, error: null })
  mock.redirect.mockImplementation(() => {
    throw new Error("REDIRECT")
  })
})

it("recusa falso operador antes da decisão", async () => {
  mock.operador.mockResolvedValue(null)
  expect(await decidirSugestao(id, "", formulario("publish"))).toContain("permissão")
  expect(mock.rpc).not.toHaveBeenCalled()
})

it("publica com campos corrigidos e identidade resolvida pelo servidor", async () => {
  await expect(decidirSugestao(id, "", formulario("publish"))).rejects.toThrow("REDIRECT")
  expect(mock.rpc).toHaveBeenCalledWith("operator_decide_provider_suggestion", {
    p_operator_id: operador,
    p_suggestion_id: id,
    p_decision: "publish",
    p_display_name: "Mercearia de teste",
    p_category: "alimentacao",
    p_neighborhood: "Centro",
    p_phone: "+558000000002",
  })
  expect(mock.redirect).toHaveBeenCalledWith("/business-suggestions?decisao=registrada")
})

it("recusa pela RPC auditada sem enviar os campos de publicação", async () => {
  await expect(decidirSugestao(id, "", formulario("reject"))).rejects.toThrow("REDIRECT")
  expect(mock.rpc).toHaveBeenCalledWith("operator_decide_provider_suggestion", {
    p_operator_id: operador,
    p_suggestion_id: id,
    p_decision: "reject",
  })
})

it("mantém a ficha aberta quando a publicação é barrada no banco", async () => {
  mock.rpc.mockResolvedValue({ data: false, error: null })
  expect(await decidirSugestao(id, "", formulario("publish"))).toContain("não está disponível")
  expect(mock.redirect).not.toHaveBeenCalled()
})

it("recusa bairro fora de 2 a 60 no painel dizendo o campo antes da RPC", async () => {
  for (const bairro of ["A", "B".repeat(61)]) {
    const form = formulario("publish")
    form.set("bairro", bairro)
    expect(await decidirSugestao(id, "", form)).toBe("Informe o bairro, com 2 a 60 caracteres.")
  }
  expect(mock.rpc).not.toHaveBeenCalled()
})
