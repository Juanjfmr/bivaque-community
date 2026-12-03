import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const app = fileURLToPath(new URL("../../apps/app/", import.meta.url))
const projetos = ["mobile-375", "desktop-1440"]
const pesos = JSON.parse(readFileSync(new URL("./visual-tempos.json", import.meta.url), "utf8"))

// As chaves vêm da descoberta do Playwright. O histórico só estima o custo.
export function distribuir(arquivos, tempos = pesos) {
  const peso = (nome) => tempos[nome] ?? 20
  const lotes = Array.from({ length: 3 }, () => ({ arquivos: [], segundos: 0 }))
  for (const nome of [...arquivos].sort().sort((a, b) => peso(b) - peso(a))) {
    const menor = lotes.reduce((a, b) => (b.segundos < a.segundos ? b : a))
    menor.arquivos.push(nome)
    menor.segundos += peso(nome)
  }
  assert.ok(
    lotes.every((lote) => lote.arquivos.length),
    "lote vazio",
  )
  assert.deepEqual(lotes.flatMap((lote) => lote.arquivos).sort(), [...new Set(arquivos)].sort())
  return lotes
}

export function inventario(relatorio) {
  assert.equal(relatorio.errors.length, 0, "erro na coleta Playwright")
  const casos = new Map()
  function visitar(suite) {
    for (const spec of suite.specs) {
      const arquivo = relative(app, resolve(relatorio.config.rootDir, spec.file))
      for (const teste of spec.tests) {
        assert.ok(projetos.includes(teste.projectName) && spec.id && arquivo)
        const id = JSON.stringify([teste.projectName, spec.id])
        assert.ok(!casos.has(id), "teste duplicado: " + id)
        casos.set(id, arquivo)
      }
    }
    for (const filha of suite.suites ?? []) visitar(filha)
  }
  for (const suite of relatorio.suites) visitar(suite)
  assert.ok(casos.size, "inventário vazio")
  return casos
}

export function conferir(esperados, observados) {
  assert.deepEqual(observados, esperados, "cobertura do lote diverge do inventário completo")
}

function executar(indice, listar) {
  assert.ok([1, 2, 3].includes(indice), "informe o lote 1, 2 ou 3")
  const pasta = mkdtempSync(join(tmpdir(), "visual-enxuto-"))
  function playwright(argumentos, arquivo, silencioso) {
    execFileSync(
      "pnpm",
      ["run", "test:e2e", ...projetos.map((p) => "--project=" + p), "--workers=1", ...argumentos],
      {
        cwd: app,
        stdio: ["ignore", silencioso ? "ignore" : "inherit", "inherit"],
        env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: arquivo },
      },
    )
    return inventario(JSON.parse(readFileSync(arquivo, "utf8")))
  }
  try {
    const todos = playwright(["--list", "--reporter=json"], join(pasta, "todos.json"), true)
    assert.deepEqual(new Set([...todos.keys()].map((id) => JSON.parse(id)[0])), new Set(projetos))
    const lotes = distribuir(new Set(todos.values()))
    const { arquivos, segundos } = lotes[indice - 1]
    const filtros = arquivos.map(
      (nome) => "(?:^|/)" + nome.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, "\\$&") + "$",
    )
    const esperados = new Map([...todos].filter(([, arquivo]) => arquivos.includes(arquivo)))
    console.log(
      "Lote %d: %d specs, %d testes, %s s",
      indice,
      arquivos.length,
      esperados.size,
      segundos.toFixed(1),
    )
    const args = listar
      ? ["--list", "--reporter=json"]
      : ["--trace=retain-on-failure", "--reporter=list,json"]
    const relatorio = resolve(process.env.PLAYWRIGHT_JSON_OUTPUT_FILE ?? join(pasta, "lote.json"))
    conferir(esperados, playwright([...args, ...filtros], relatorio, listar))
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [indice, modo, ...extras] = process.argv.slice(2)
  assert.ok(!extras.length && (modo === undefined || modo === "--list"))
  executar(Number(indice), modo === "--list")
}
