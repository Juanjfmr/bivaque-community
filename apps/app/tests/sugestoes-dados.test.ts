import { beforeEach, expect, it, vi } from "vitest"
import { enviarFormulario, ler } from "../lib/api/cliente"
import { listarMinhasSugestoes, sugerirNegocio } from "../lib/dados/sugestoes-negocio"

vi.mock("../lib/api/cliente", async (original) => ({
  ...(await original<typeof import("../lib/api/cliente")>()),
  enviarFormulario: vi.fn(),
  ler: vi.fn(),
}))

const dados = {
  cidadeId: "10000000-0000-4000-8000-000000000001",
  nome: "Padaria de teste",
  categoria: "alimentacao",
  bairro: "Centro",
  telefone: "0800 000 0001",
}
const id = "10000000-0000-4000-8000-000000000010"
const caminho = "/api/app/negocios/sugestoes"

beforeEach(() => {
  vi.resetAllMocks()
})

it("envia formulário tipado com foto e devolve apenas o recibo", async () => {
  vi.mocked(enviarFormulario).mockResolvedValue({
    id,
    situacao: "recebida",
    telefone: dados.telefone,
  })
  const foto = new File(["imagem sintética"], "padaria.png", { type: "image/png" })
  const signal = new AbortController().signal
  await expect(sugerirNegocio({ ...dados, foto }, { signal })).resolves.toEqual({
    id,
    situacao: "recebida",
  })
  const [url, formulario, opcoes] = vi.mocked(enviarFormulario).mock.calls[0] ?? []
  expect(url).toBe(caminho)
  expect(Object.fromEntries(formulario ?? new FormData())).toEqual({ ...dados, foto })
  expect(opcoes).toEqual({ signal })
})

it("aceita envio sem foto e recusa recibo com estado fora do contrato", async () => {
  vi.mocked(enviarFormulario).mockResolvedValue({ id, situacao: "duplicada" })
  await expect(sugerirNegocio(dados)).rejects.toMatchObject({ codigo: "indisponivel" })
  expect(vi.mocked(enviarFormulario).mock.calls[0]?.[1].has("foto")).toBe(false)
})

it("lê a próxima página e jamais repassa telefone ou motivo da triagem", async () => {
  const linha = {
    id,
    nome: dados.nome,
    categoria: dados.categoria,
    bairro: dados.bairro,
    criadaEm: "2026-12-23T00:00:00Z",
    situacao: "analisada",
  }
  vi.mocked(ler).mockResolvedValue({
    sugestoes: [{ ...linha, telefone: dados.telefone, motivo: "oposição" }],
    proximo: null,
  })
  await expect(listarMinhasSugestoes({ depois: id })).resolves.toEqual({
    sugestoes: [linha],
    proximo: null,
  })
  expect(ler).toHaveBeenCalledWith(caminho + "?depois=" + id, { depois: id })
})
