import { describe, expect, it } from "vitest"
import { sanitizeAppReturn } from "web/lib/security/sanitize-next"
import nextConfig from "../../../apps/web/next.config"

type Regra = { readonly source: string; readonly destination: string; readonly has?: unknown }

async function regras(): Promise<readonly Regra[]> {
  return (await nextConfig.redirects?.()) ?? []
}

// O painel decide sozinho quem é operador (apps/web/app/(admin)/layout.tsx):
// quem não é operador cai em `/community`, que a web manda para o app. O
// retorno validado só leva ao painel uma vez; não volta à entrada nem cria ciclo.
describe("retorno ao painel não vira ciclo depois do login", () => {
  it("aceita o caminho do painel com query como retorno da entrada", () => {
    expect(sanitizeAppReturn("/admissions?tab=pendentes")).toBe("/admissions?tab=pendentes")
  })

  it("o painel não tem redirecionamento próprio e /community cai no app", async () => {
    const lista = await regras()
    expect(lista.some((regra) => regra.source === "/admissions")).toBe(false)
    const comunidade = lista.filter(
      (regra) => regra.source === "/community" && regra.has === undefined,
    )
    expect(comunidade).toHaveLength(1)
    expect(comunidade[0]?.destination).toBe("/app/comunidade")
    expect(comunidade[0]?.destination.startsWith("/app/entrar")).toBe(false)
  })

  it("/app/comunidade não volta para a entrada em nenhuma regra", async () => {
    const lista = await regras()
    expect(lista.some((regra) => regra.source === "/app/comunidade")).toBe(false)
    expect(
      lista.some(
        (regra) =>
          regra.source === "/community" &&
          regra.has === undefined &&
          regra.destination.startsWith("/app/entrar"),
      ),
    ).toBe(false)
  })
})
