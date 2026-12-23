import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

const root = join(import.meta.dirname, "..", "..")
const ler = (...partes) => readFileSync(join(root, ...partes), "utf8")

const proxy = ler("apps", "web", "proxy.ts")
const superficie = ler("apps", "web", "lib", "security", "route-surface.ts")
const nextConfig = ler("apps", "web", "next.config.ts")

// SEC-010, ADR-20261110-superficie-publica-do-proxy: a lista pública mora em
// `apps/web/lib/security/route-surface.ts` e o proxy a consome. O
// comportamento de `isPublicPath` é testado na função real, em
// `tests/unit/security/route-surface.test.ts`. Aqui ficam só as conferências
// de texto e de disco, e este teste falha se:
// - o proxy voltar a ter lista própria ou `startsWith` cru;
// - a Ajuda voltar para o grupo que exige sessão (PORT-006/ADR-20261022);
// - `/auth/confirmar-email` entrar na lista pública;
// - o redirect exato `/landing` → `/` sumir do next.config.ts;
// - a superfície deixar de citar o ADR.
test("a lista é a única fonte e o proxy leva direto às entradas novas", () => {
  assert.match(superficie, /export const PUBLIC_SURFACE/)
  assert.match(proxy, /from "\.\/lib\/security\/route-surface"/)
  assert.match(proxy, /isPublicPath\(/)
  assert.match(proxy, /"\/app\/entrar"/)
  assert.match(proxy, /"\/app\/meu-negocio"/)
  assert.doesNotMatch(proxy, /"\/login"/)
  assert.doesNotMatch(proxy, /"\/onboarding/)
  assert.doesNotMatch(proxy, /PUBLIC_PATHS/)
  assert.doesNotMatch(proxy, /PUBLIC_POR_PASTA/)
  assert.doesNotMatch(proxy, /startsWith\(/)
})

test("a Ajuda mora fora do grupo que exige sessão", () => {
  // O grupo (shell) tem o portão de sessão no layout e na navegação: uma
  // página pública dentro dele voltaria a exigir login.
  assert.equal(existsSync(join(root, "apps", "web", "app", "(shell)", "ajuda")), false)
  assert.equal(existsSync(join(root, "apps", "web", "app", "(public)", "ajuda", "page.tsx")), true)
})

test("/auth/confirmar-email continua no portão, não na lista pública", () => {
  assert.doesNotMatch(superficie, /"\/auth\/confirmar-email"/)
})

test("o redirect exato /landing → / continua no next.config.ts", () => {
  const bloco = /\{\s*source: "\/landing",\s*destination: "\/",\s*permanent: false\s*\}/.exec(
    nextConfig,
  )
  assert.ok(
    bloco,
    "next.config.ts precisa manter { source: /landing, destination: /, permanent: false }",
  )
})

test("a superfície cita o ADR do proxy", () => {
  assert.match(superficie, /ADR-20261110-superficie-publica-do-proxy/)
})
