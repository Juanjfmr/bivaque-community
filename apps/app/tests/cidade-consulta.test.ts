import { QueryClient } from "@tanstack/react-query"
import { describe, expect, it } from "vitest"
import { rotaPeloCaminho } from "@/lib/navegacao/rotas"
import {
  caminhoDaCidade,
  caminhoDaMudancaPara,
  esquecerCidadeAnterior,
} from "@/src/cidade/consulta"
import { guardarRolagem, lerRolagem } from "@/src/navegacao/rolagem"
import { opcaoDaUrl } from "@/src/voce/opcoes"

const RIO = "00000000-0000-4000-8000-000000000002"

describe("endereços da cidade", () => {
  it("a consulta usa a rota do catálogo e a mudança leva o destino", () => {
    expect(caminhoDaCidade(RIO)).toBe(`/cidade/${RIO}`)
    expect(rotaPeloCaminho(caminhoDaCidade(RIO))?.nome).toBe("cidade")
    const [caminho = "", busca = ""] = caminhoDaMudancaPara(RIO).split("?")
    expect(opcaoDaUrl(caminho, `?${busca}`)).toBe("cidade")
    expect(new URLSearchParams(busca).get("mudar")).toBe(RIO)
  })
})

describe("depois de mudar de cidade", () => {
  it("o que foi lido na cidade antiga sai do cache e a sessão fica", () => {
    const cliente = new QueryClient()
    cliente.setQueryData(["sessao"], { estado: "conta" })
    cliente.setQueryData(["inicio", "conta", "cidade"], "lista antiga")
    cliente.setQueryData(["voce", "conta", "bairro"], "bairro antigo")
    guardarRolagem("/comunidade", 400)

    esquecerCidadeAnterior(cliente)

    expect(cliente.getQueryData(["inicio", "conta", "cidade"])).toBeUndefined()
    expect(cliente.getQueryData(["voce", "conta", "bairro"])).toBeUndefined()
    expect(cliente.getQueryData(["sessao"])).toEqual({ estado: "conta" })
    expect(lerRolagem("/comunidade")).toBe(0)
  })
})
