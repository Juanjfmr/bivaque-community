import { describe, expect, it } from "vitest"

import { destinoEmRota } from "../../lib/dados/avisos"

describe("destinos antigos da entrada recebidos em avisos", () => {
  it.each([
    ["negocio", "inicio"],
    ["negocio-formulario", "inicio"],
    ["negocio-interesse", "inicio"],
    ["sugestoes-grupos", "grupos"],
    ["previa-cidade", "cidade"],
    ["interesses", "grupos"],
    ["combinado", "inicio"],
    ["avisos", "inicio"],
    ["aceite", "conta"],
    ["cpf", "vinculo"],
    ["nome", "vinculo"],
    ["verificacao", "vinculo"],
    ["documento", "documento"],
    ["email", "conta"],
    ["codigo", "conta"],
    ["porta", "conta"],
  ])("%s vai para o passo %s", (antigo, novo) => {
    expect(destinoEmRota(`/app/entrar/${antigo}`)).toEqual({
      nome: "entrar",
      parametros: { estado: novo },
    })
  })

  it("preserva as jornadas específicas dos convites", () => {
    expect(destinoEmRota("/app/entrar/convite")).toEqual({
      nome: "entrar",
      parametros: { estado: "convite" },
    })
  })

  it("continua recusando estado desconhecido", () => {
    expect(destinoEmRota("/app/entrar/estado-desconhecido")).toBeNull()
  })
})
