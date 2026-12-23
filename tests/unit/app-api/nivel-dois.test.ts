import { describe, expect, it } from "vitest"
import { ehNivelDoisNecessario, respostaNivelDois } from "../../../apps/web/lib/app-api/nivel-dois"

describe("recusa de nivel dois", () => {
  it("reconhece apenas o codigo e a mensagem da recusa", () => {
    expect(ehNivelDoisNecessario({ code: "42501", message: "level_two_required" })).toBe(true)
    expect(ehNivelDoisNecessario({ code: "42501", message: "outra recusa" })).toBe(false)
    expect(ehNivelDoisNecessario({ code: "XX000", message: "level_two_required" })).toBe(false)
    expect(ehNivelDoisNecessario(null)).toBe(false)
  })
  it("responde com o contrato", async () => {
    const resposta = respostaNivelDois(new Request("https://example.invalid"))
    expect(resposta.status).toBe(403)
    expect(await resposta.json()).toEqual({
      erro: "nivel-dois-necessario",
      motivo: "Confirme com seu e-mail funcional ou um documento para usar esta parte.",
      caminhos: ["email-funcional", "documento"],
    })
  })
})
