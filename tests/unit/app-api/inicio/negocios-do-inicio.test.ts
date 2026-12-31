import { describe, expect, it } from "vitest"
import { negociosAbertos, negociosDoInicio } from "web/lib/providers/app-negocios"

type Chamada = readonly [string, ...unknown[]]

/** Cada consulta guarda o que pediu; a que conta a cidade usa `head`. */
function cliente(
  opcoes: {
    ocultos?: string[]
    falha?: "cidade" | "bairro" | "ocultos"
    /** O que a RLS deixa esta sessão ler da vila. */
    marcas?: { provider_id: string; relation: string }[]
  } = {},
) {
  const consultas: Chamada[][] = []
  const erro = (parte: string) => (opcoes.falha === parte ? { message: "segredo" } : null)
  const from = (tabela: string) => {
    const chamadas: Chamada[] = []
    if (tabela === "provider_profiles") consultas.push(chamadas)
    let soContar = false
    const query: Record<string, unknown> = {}
    for (const metodo of ["eq", "or", "not", "in", "contains", "order", "limit", "range"]) {
      query[metodo] = (...args: unknown[]) => {
        chamadas.push([metodo, ...args])
        return query
      }
    }
    query["select"] = (_colunas: string, extra?: { head?: boolean }) => {
      soContar = extra?.head === true
      return query
    }
    // biome-ignore lint/suspicious/noThenProperty: reproduz o builder do PostgREST
    Object.defineProperty(query, "then", {
      value: (resolve: (valor: unknown) => void) =>
        resolve(
          tabela === "communities" || tabela === "provider_village_marks"
            ? { data: tabela === "communities" ? [] : (opcoes.marcas ?? []), error: null }
            : soContar
              ? { count: 7, data: null, error: erro("cidade") }
              : {
                  count: 1,
                  data: [{ id: "n1", display_name: "Clima", category: "pets", bio: "x" }],
                  error: erro("bairro"),
                },
        ),
    })
    return query
  }
  const rpc = async () => ({ data: opcoes.ocultos ?? [], error: erro("ocultos") })
  return { client: { from, rpc } as never, consultas }
}

describe("negócios do Início", () => {
  it("conta a cidade e traz os do bairro, dentro da cidade e sem os ocultos", async () => {
    const { client, consultas } = cliente({ ocultos: ["oculto"] })
    await expect(negociosDoInicio(client, "cidade", "Parque 10", 20)).resolves.toEqual({
      total: 7,
      marcas: new Map(),
      bairro: { total: 1, itens: [{ id: "n1", display_name: "Clima", category: "pets" }] },
    })
    expect(consultas).toHaveLength(2)
    for (const chamadas of consultas) {
      expect(chamadas).toContainEqual(["not", "id", "in", "(oculto)"])
      expect(chamadas.find(([metodo]) => metodo === "or")?.[1]).toContain("scope_id.eq.cidade")
    }
    expect(consultas[1]).toContainEqual(["contains", "neighborhoods_served", '{"Parque 10"}'])
  })

  it("sem bairro não procura por bairro (negativo)", async () => {
    const { client, consultas } = cliente()
    await expect(negociosDoInicio(client, "cidade", null, 20)).resolves.toEqual({
      total: 7,
      marcas: new Map(),
      bairro: null,
    })
    expect(consultas).toHaveLength(1)
  })

  it("aspas, vírgula e chave no nome continuam um bairro só", async () => {
    const { client, consultas } = cliente()
    await negociosDoInicio(client, "cidade", 'A",B}\\', 20)
    expect(consultas[1]).toContainEqual(["contains", "neighborhoods_served", '{"A\\",B}\\\\"}'])
  })

  it("quem mora na vila recebe os marcados, com o selo e quantos são de moradores", async () => {
    const { client, consultas } = cliente({
      ocultos: ["oculto"],
      marcas: [
        { provider_id: "n1", relation: "lives" },
        { provider_id: "n2", relation: "delivers" },
      ],
    })
    const { bairro } = await negociosDoInicio(client, "cidade", "Vila Exemplo", 20)
    expect(bairro).toEqual({
      total: 1,
      itens: [{ id: "n1", display_name: "Clima", category: "pets", vila: "mora" }],
      moradores: 1,
    })
    expect(consultas[1]).toContainEqual(["in", "id", ["n1", "n2"]])
    expect(consultas[1]).toContainEqual(["not", "id", "in", "(oculto)"])
    expect(consultas[1]?.some(([metodo]) => metodo === "contains")).toBe(false)
  })

  it("sem marca para a sessão, nada na resposta fala da vila (negativo)", async () => {
    const { client } = cliente()
    const { bairro } = await negociosDoInicio(client, "cidade", "Centro", 20)
    expect(bairro).not.toHaveProperty("moradores")
    expect(bairro?.itens[0]).not.toHaveProperty("vila")
  })

  it.each(["cidade", "bairro", "ocultos"] as const)("falha em %s sobe", async (falha) => {
    await expect(
      negociosDoInicio(cliente({ falha }).client, "cidade", "Centro", 20),
    ).rejects.toBeTruthy()
  })
})

describe("Atendem agora", () => {
  // Quinta, 31/12/2026, 10h em Manaus.
  const agora = new Date("2026-12-31T10:00:00-04:00")
  const linha = (id: string, abre: number, fecha: number, bairros: string[] = []) => ({
    id,
    display_name: id,
    category: "pets",
    neighborhoods_served: bairros,
    weekly_hours: { "4": [[abre, fecha]] },
  })
  const banco = (opcoes: {
    linhas: unknown[]
    pausados?: string[]
    ocultos?: string[]
    total?: number
  }) => {
    const chamadas: Chamada[] = []
    const from = (tabela: string) => {
      const query: Record<string, unknown> = {}
      for (const metodo of ["select", "eq", "or", "not", "order", "limit", "range"]) {
        query[metodo] = (...args: unknown[]) => {
          if (tabela === "provider_profiles") chamadas.push([metodo, ...args])
          return query
        }
      }
      // biome-ignore lint/suspicious/noThenProperty: reproduz o builder do PostgREST
      Object.defineProperty(query, "then", {
        value: (resolve: (valor: unknown) => void) =>
          resolve({
            data: tabela === "communities" ? [] : opcoes.linhas,
            count: opcoes.total ?? opcoes.linhas.length,
            error: null,
          }),
      })
      return query
    }
    const rpc = async (nome: string) => ({
      data:
        nome === "provider_pauses"
          ? (opcoes.pausados ?? []).map((id) => ({
              provider_id: id,
              closed_today: true,
              back_on: null,
            }))
          : (opcoes.ocultos ?? []),
      error: null,
    })
    return { client: { from, rpc } as never, chamadas }
  }

  it("traz só quem está aberto, os do bairro primeiro e depois quem fecha antes", async () => {
    const { client, chamadas } = banco({
      linhas: [
        linha("24h", 0, 1440),
        linha("tarde", 480, 1080),
        linha("fechado", 720, 1080),
        linha("cedo", 480, 660),
        linha("perto", 480, 1200, ["Centro"]),
      ],
      ocultos: ["oculto"],
    })
    const abertos = await negociosAbertos(client, { id: "cidade", uf: "AM" }, "Centro", agora)
    expect(abertos.map(({ id, detalhe }) => [id, detalhe])).toEqual([
      ["perto", "até 20h"],
      ["cedo", "até 11h"],
      ["tarde", "até 18h"],
      ["24h", "24 horas"],
    ])
    expect(chamadas).toContainEqual(["not", "id", "in", "(oculto)"])
    expect(chamadas.find(([metodo]) => metodo === "or")?.[1]).toContain("scope_id.eq.cidade")
  })

  it("quem está em pausa fica de fora e a semana não sai na resposta (negativo)", async () => {
    const { client } = banco({
      linhas: [linha("a", 480, 1080), linha("b", 480, 1080)],
      pausados: ["a"],
    })
    expect(await negociosAbertos(client, { id: "cidade", uf: "AM" }, null, agora)).toEqual([
      { id: "b", display_name: "b", category: "pets", tom: "ok", detalhe: "até 18h" },
    ])
  })

  it("com poucos horários informados a seção não sai (negativo)", async () => {
    const { client } = banco({ linhas: [linha("a", 480, 1080)], total: 5 })
    expect(await negociosAbertos(client, { id: "cidade", uf: "AM" }, null, agora)).toEqual([])
  })
})
