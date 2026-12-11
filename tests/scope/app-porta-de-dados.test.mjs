import assert from "node:assert/strict"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

const root = join(import.meta.dirname, "..", "..")

function arquivos(diretorio) {
  const caminho = join(root, diretorio)
  const encontrados = []
  for (const entrada of readdirSync(caminho)) {
    const filho = join(caminho, entrada)
    if (statSync(filho).isDirectory()) encontrados.push(...arquivos(join(diretorio, entrada)))
    else encontrados.push(filho)
  }
  return encontrados
}

const ler = (caminhoAbsoluto) => readFileSync(caminhoAbsoluto, "utf8")
const read = (...segmentos) => readFileSync(join(root, ...segmentos), "utf8")
const relativo = (caminhoAbsoluto) => caminhoAbsoluto.slice(root.length + 1).replaceAll("\\", "/")

// F05 / ADR-20261105: a jornada de eventos saiu da demonstração. Estes testes são
// o molde que as próximas oito jornadas copiam — o que eles travam não é a F05,
// é o formato da porta.

test("os módulos de dados não conhecem a demonstração", () => {
  const jornadas = arquivos("apps/app/lib/dados").filter((caminho) => !caminho.endsWith("index.ts"))
  assert.ok(jornadas.length >= 1, "nenhum módulo de jornada em lib/dados")
  for (const caminho of jornadas) {
    assert.doesNotMatch(
      ler(caminho),
      /dadosDoApp|lib\/demo|demo\//,
      `${relativo(caminho)} volta à demonstração`,
    )
  }
})

test("só o cliente único chama /api/app", () => {
  // A entrada tem o cliente próprio dela, que migra para o único depois do #128
  // (pendência registrada no ADR). É a ÚNICA exceção aceita: se aparecer outra,
  // o molde já nasceu com duas portas.
  const EXCECOES = new Set([
    "apps/app/src/entrada/servidor.ts",
    // Renovação chama esta rota; passar pelo cliente único criaria recursão (ADR-20261120 §7).
    "apps/app/lib/nativo/sessao.ts",
  ])
  const infratores = arquivos("apps/app")
    .filter(
      (caminho) =>
        !caminho.includes("tests") &&
        !caminho.includes("node_modules") &&
        !caminho.includes("dist"),
    )
    .filter((caminho) => relativo(caminho) !== "apps/app/lib/api/cliente.ts")
    .filter((caminho) => !EXCECOES.has(relativo(caminho)))
    .filter((caminho) => /fetch\(/.test(ler(caminho)) && /\/api\/app/.test(ler(caminho)))
  assert.deepEqual(infratores.map(relativo), [], "chamada direta a /api/app fora do cliente")
})

test("as rotas de eventos usam a sessão sob RLS, nunca o cliente de serviço", () => {
  const rotas = arquivos("apps/web/app/api/app/eventos").filter((caminho) =>
    caminho.endsWith("route.ts"),
  )
  assert.ok(rotas.length >= 4, `esperava as rotas da jornada, achei ${rotas.length}`)
  for (const caminho of rotas) {
    const fonte = ler(caminho)
    assert.doesNotMatch(
      fonte,
      /clienteDeServicoOuNulo|service_role/,
      `${relativo(caminho)} usa privilégio onde a RLS da sessão basta`,
    )
    assert.match(
      fonte,
      /exigirSessao/,
      `${relativo(caminho)} não resolve a sessão pelo encanamento`,
    )
    assert.match(fonte, /opcoesDoApp/, `${relativo(caminho)} não responde ao preflight do contrato`)
  }
})

test("toda escrita das rotas passa pela conferência de CSRF", () => {
  const escritas = arquivos("apps/web/app/api/app/eventos").filter((caminho) =>
    /export async function (POST|PUT|PATCH|DELETE)/.test(ler(caminho)),
  )
  assert.ok(escritas.length >= 4, `esperava as escritas da jornada, achei ${escritas.length}`)
  for (const caminho of escritas) {
    assert.match(
      ler(caminho),
      /conferirEscrita\(/,
      `${relativo(caminho)} escreve sem conferir a porta`,
    )
  }
})

test("a cidade da sessão é lida no vínculo current, num lugar só", () => {
  const comum = read("apps", "web", "lib", "locality", "cidade-da-sessao.ts")
  assert.match(comum, /eq\("kind", "current"\)/)
  for (const caminho of arquivos("apps/web/app/api/app/eventos").filter((c) =>
    c.endsWith("route.ts"),
  )) {
    assert.doesNotMatch(
      ler(caminho),
      /from\("locality_memberships"\)/,
      `${relativo(caminho)} lê a cidade por conta própria em vez do helper compartilhado`,
    )
  }
})

test("o detalhe não devolve caminho cru de mídia", () => {
  const rota = read(...["apps", "web", "app", "api", "app", "eventos", "[id]", "route.ts"])
  assert.doesNotMatch(rota, /cover_path/, "o detalhe projeta o caminho do bucket na resposta")
  assert.doesNotMatch(rota, /capa:/, "o detalhe devolve capa crua")
})

test("as rotas de eventos têm a função única de UUID", () => {
  for (const caminho of arquivos("apps/web/app/api/app/eventos").filter((c) =>
    c.endsWith("route.ts"),
  )) {
    const fonte = ler(caminho)
    assert.doesNotMatch(
      fonte,
      /const UUID =/,
      `${relativo(caminho)} redefine o regex de UUID em vez de usar _comum.ts`,
    )
  }
})

// ── F06 (mercado): mesmo molde da porta ─────────────────────────────────────

test("as rotas do mercado usam a sessão sob RLS, nunca o cliente de serviço", () => {
  const rotas = arquivos("apps/web/app/api/app/mercado").filter((caminho) =>
    caminho.endsWith("route.ts"),
  )
  assert.ok(rotas.length === 7, `esperava as 7 rotas da jornada, achei ${rotas.length}`)
  for (const caminho of rotas) {
    const fonte = ler(caminho)
    assert.doesNotMatch(
      fonte,
      /clienteDeServicoOuNulo|service_role/,
      `${relativo(caminho)} usa privilégio onde a RLS da sessão basta`,
    )
    assert.match(
      fonte,
      /exigirSessao/,
      `${relativo(caminho)} não resolve a sessão pelo encanamento`,
    )
    assert.match(fonte, /opcoesDoApp/, `${relativo(caminho)} não responde ao preflight do contrato`)
  }
})

test("toda escrita das rotas do mercado passa pela conferência de CSRF", () => {
  const escritas = arquivos("apps/web/app/api/app/mercado").filter((caminho) =>
    /export async function (POST|PUT|PATCH|DELETE)/.test(ler(caminho)),
  )
  assert.ok(escritas.length >= 1, `esperava a escrita da jornada, achei ${escritas.length}`)
  for (const caminho of escritas) {
    assert.match(
      ler(caminho),
      /conferirEscrita\(/,
      `${relativo(caminho)} escreve sem conferir a porta`,
    )
  }
})

test("a cidade da sessão do mercado é lida no vínculo current, num lugar só", () => {
  const comum = read("apps", "web", "lib", "locality", "cidade-da-sessao.ts")
  assert.match(comum, /eq\("kind", "current"\)/)
  for (const caminho of arquivos("apps/web/app/api/app/mercado").filter((c) =>
    c.endsWith("route.ts"),
  )) {
    assert.doesNotMatch(
      ler(caminho),
      /from\("locality_memberships"\)/,
      `${relativo(caminho)} lê a cidade por conta própria em vez do helper compartilhado`,
    )
  }
})

test("as rotas do mercado têm a função única de UUID", () => {
  for (const caminho of arquivos("apps/web/app/api/app/mercado").filter((c) =>
    c.endsWith("route.ts"),
  )) {
    const fonte = ler(caminho)
    assert.doesNotMatch(
      fonte,
      /const UUID =/,
      `${relativo(caminho)} redefine o regex de UUID em vez de usar _comum.ts`,
    )
  }
})

// F08 / RUN-009: o guia copiou o molde do F05 — e a cópia precisa manter as
// mesmas garantias, não só os mesmos nomes.

test("as rotas do guia usam a sessão sob RLS, nunca o cliente de serviço", () => {
  const rotas = arquivos("apps/web/app/api/app/guia").filter((caminho) =>
    caminho.endsWith("route.ts"),
  )
  assert.ok(rotas.length >= 4, `esperava as rotas do guia, achei ${rotas.length}`)
  for (const caminho of rotas) {
    const fonte = ler(caminho)
    assert.doesNotMatch(
      fonte,
      /clienteDeServicoOuNulo|service_role/,
      `${relativo(caminho)} usa privilégio onde a RLS da sessão basta`,
    )
    assert.match(
      fonte,
      /exigirSessao/,
      `${relativo(caminho)} não resolve a sessão pelo encanamento`,
    )
    assert.match(fonte, /opcoesDoApp/, `${relativo(caminho)} não responde ao preflight do contrato`)
  }
})

test("toda escrita das rotas do guia passa pela conferência de CSRF", () => {
  const escritas = arquivos("apps/web/app/api/app/guia").filter((caminho) =>
    /export async function (POST|PUT|PATCH|DELETE)/.test(ler(caminho)),
  )
  assert.ok(escritas.length >= 2, `esperava as escritas do guia, achei ${escritas.length}`)
  for (const caminho of escritas) {
    assert.match(
      ler(caminho),
      /conferirEscrita\(/,
      `${relativo(caminho)} escreve sem conferir a porta`,
    )
  }
})

test("as rotas do guia reusam a cidade e o id do encanamento do F05", () => {
  for (const caminho of arquivos("apps/web/app/api/app/guia").filter((c) =>
    c.endsWith("route.ts"),
  )) {
    const fonte = ler(caminho)
    assert.doesNotMatch(
      fonte,
      /from\("locality_memberships"\)/,
      `${relativo(caminho)} lê a cidade por conta própria em vez do helper compartilhado`,
    )
    assert.doesNotMatch(
      fonte,
      /const UUID =/,
      `${relativo(caminho)} redefine o regex de UUID em vez de usar _comum.ts`,
    )
  }
})
