import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { API_SURFACE } from "web/lib/security/api-surface"
import { isPublicPath } from "web/lib/security/route-surface"

// V1-004 — a superfície pública do proxy. O link da indicação chega a quem ainda não tem conta:
// o caminho do app (/app/entrar) e a rota do token (/api/app/indicacoes-profissionais/<token>) passam
// pelo proxy sem sessão, por fronteira de segmento, e cada rota declara a própria postura.
const RAIZ = process.cwd()
const TOKEN = "ab".repeat(32)

describe("V1-004 — superfície pública do proxy", () => {
  it.each([
    "/app/entrar",
    `/api/app/indicacoes-profissionais/${TOKEN}`,
    "/api/app/indicacoes-profissionais",
    `/api/app/negocios/10000000-0000-4000-8000-000000000001/assumir`,
  ])("%s passa pelo proxy sem sessão (a rota decide a postura)", (caminho) => {
    expect(isPublicPath(caminho)).toBe(true)
  })

  it.each([
    "/apix/app/indicacoes-profissionais",
    "/api-app/indicacoes-profissionais",
    "/indicacao",
    `/indicacao/${TOKEN}`,
    "/appx/entrar",
  ])("%s NÃO é público: nenhuma rota vizinha entra por prefixo solto", (caminho) => {
    expect(isPublicPath(caminho)).toBe(false)
  })
})

describe("V1-004 — postura declarada de cada rota", () => {
  const linha = (rota: string) => {
    const achada = API_SURFACE.find((item) => item.rota === rota)
    expect(achada, `rota fora do manifesto: ${rota}`).toBeDefined()
    return achada as NonNullable<typeof achada>
  }

  it("o link do token é a única rota pública do lote, com a credencial no token", () => {
    const link = linha("/api/app/indicacoes-profissionais/[token]")
    expect(link.postura).toBe("porta-sem-sessao")
    expect(link.prova.tipo).toBe("publica")
  })

  it.each([
    "/api/app/indicacoes-profissionais",
    "/api/app/indicacoes-profissionais/minhas/[id]",
    "/api/app/negocios/[id]/assumir",
  ])("%s exige sessão e cita prova de recusa que existe", (rota) => {
    const item = linha(rota)
    expect(item.postura).toBe("sessao-pela-porta-da-rota")
    expect(item.marcador).toBe("exigirSessao(")
    expect(item.prova.tipo).toBe("teste")
    if (item.prova.tipo === "teste") {
      expect(existsSync(join(RAIZ, item.prova.arquivo))).toBe(true)
    }
  })

  it("toda rota nova que escreve confere a porta (CSRF/Origin) no próprio arquivo", () => {
    const arquivos = [
      "apps/web/app/api/app/indicacoes-profissionais/route.ts",
      "apps/web/app/api/app/indicacoes-profissionais/minhas/[id]/route.ts",
      "apps/web/app/api/app/negocios/[id]/assumir/route.ts",
    ]
    for (const arquivo of arquivos)
      expect(readFileSync(join(RAIZ, arquivo), "utf8")).toContain("conferirEscrita(")
    // O POST do link, sem sessão, passa pela porta do app (origem e cabeçalho).
    expect(
      readFileSync(
        join(RAIZ, "apps/web/app/api/app/indicacoes-profissionais/[token]/route.ts"),
        "utf8",
      ),
    ).toContain('conferirPorta(request, "cookie")')
  })

  it("nenhuma rota do lote registra o token ou o telefone", () => {
    const arquivos = [
      "apps/web/app/api/app/indicacoes-profissionais/_comum.ts",
      "apps/web/app/api/app/indicacoes-profissionais/route.ts",
      "apps/web/app/api/app/indicacoes-profissionais/[token]/route.ts",
      "apps/web/app/api/app/indicacoes-profissionais/minhas/[id]/route.ts",
      "apps/web/app/api/app/negocios/[id]/assumir/route.ts",
    ]
    for (const arquivo of arquivos)
      expect(readFileSync(join(RAIZ, arquivo), "utf8"), arquivo).not.toMatch(/console\.\w+\(/)
  })
})
