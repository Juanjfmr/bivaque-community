import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"

const gate = resolve(import.meta.dirname, "../../scripts/gate.mjs")

function executarGate(args, configurado = false) {
  const pasta = mkdtempSync(join(tmpdir(), "bivaque-gate-"))
  try {
    // Substitui o runner, preservando a lógica real de argumentos e status do gate.
    const windows = process.platform === "win32"
    const executavel = join(pasta, windows ? "npx.cmd" : "npx")
    writeFileSync(executavel, windows ? "@echo %*\r\n" : '#!/bin/sh\nprintf "%s\\n" "$*"\n', {
      mode: 0o755,
    })
    const env = {
      ...process.env,
      PATH: pasta,
      NEXT_PUBLIC_SUPABASE_URL: configurado ? "http://127.0.0.1:54321" : "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: configurado ? "chave-ficticia-do-teste" : "",
    }
    const execucao = spawnSync(process.execPath, [gate, "--json", ...args], {
      cwd: pasta,
      env,
      encoding: "utf8",
    })
    assert.ok(execucao.stdout, execucao.stderr)
    return { status: execucao.status, saida: JSON.parse(execucao.stdout) }
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
}

test("gate de release recusa a falta de ambiente, sem declarar verde", () => {
  const { status, saida } = executarGate(["--release"])
  assert.equal(status, 1)
  assert.equal(saida.green, false)
  assert.deepEqual(saida.skipped, ["build"])
})

test("gate configurado usa uma vez o build integrado da raiz", () => {
  const { status, saida } = executarGate(["--release"], true)
  assert.equal(status, 0)
  assert.equal(saida.green, true)
  assert.deepEqual(
    saida.results
      .filter(({ stage }) => stage.startsWith("build"))
      .map(({ stage, output }) => [stage, output.trim()]),
    [["build", "pnpm@11.18.0 build"]],
  )
})

test("gate local sem ambiente mantém o build isolado do app e sinaliza que é parcial", () => {
  const { status, saida } = executarGate([])
  assert.equal(status, 0)
  assert.equal(saida.complete, false)
  assert.deepEqual(saida.skipped, ["build"])
  assert.ok(saida.results.some(({ stage }) => stage === "build:app"))
})

test("gate não aceita misturar release e fast", () => {
  const { status, saida } = executarGate(["--release", "--fast"], true)
  assert.equal(status, 1)
  assert.equal(saida.green, false)
  assert.deepEqual(saida.results, [])
})
