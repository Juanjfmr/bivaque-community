import { describe, expect, it } from "vitest"
import { rotaPeloCaminho, rotaPorNome } from "@/lib/navegacao/rotas"
import { NOMES_DAS_33 } from "@/lib/navegacao/rotas-do-inventario"
import { abaDoCaminho } from "@/src/navegacao/abas"
import { tituloDaPagina } from "@/src/navegacao/titulo"
import {
  destinoDaSugestao,
  estadoComOrigemDaSugestao,
  veioDaSugestao,
} from "@/src/negocios/navegacao"

describe("rota de sugerir um negócio no catálogo", () => {
  it("está no catálogo com caminho, título, aba e pai", () => {
    const rota = rotaPorNome("sugerir-negocio")
    expect(rota?.caminho).toBe("/negocios/sugerir")
    expect(rota?.titulo).toBe("Sugerir um negócio")
    expect(rota?.dono).toBe("mercado")
    expect(rota?.pai).toBe("negocios")
    expect(rotaPeloCaminho("/negocios/sugerir")?.nome).toBe("sugerir-negocio")
    expect(destinoDaSugestao()).toBe("/negocios/sugerir")
  })

  it("não entra nas 33 rotas do inventário nem na aba errada", () => {
    expect(NOMES_DAS_33).not.toContain("sugerir-negocio")
    expect(abaDoCaminho("/negocios/sugerir")).toBe("mercado")
    expect(tituloDaPagina("/negocios/sugerir")).toBe("Sugerir um negócio · Bivaque")
  })

  it("origem da sugestão preserva o resto do estado e não confunde outra origem", () => {
    const estado = estadoComOrigemDaSugestao({ outra: 1 })
    expect(estado).toEqual({ outra: 1, origem: "sugestao" })
    expect(veioDaSugestao(estado)).toBe(true)
    expect(veioDaSugestao(undefined)).toBe(false)
    expect(veioDaSugestao({ origem: "lista" })).toBe(false)
  })
})
