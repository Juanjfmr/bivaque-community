import assert from "node:assert/strict"
import test from "node:test"
import { conferirDispatch } from "../../scripts/ci/conferir-dispatch.mjs"
import { conferir, distribuir } from "../../scripts/ci/visual-enxuto.mjs"

test("lotes incluem arquivos novos e independem da ordem de descoberta", () => {
  const nomes = ["medido", "novo", "outro", "novo2"]
  const lotes = distribuir(nomes, { medido: 50 })
  assert.deepEqual(lotes, distribuir([...nomes].reverse(), { medido: 50 }))
  assert.equal(
    lotes.reduce((s, lote) => s + lote.segundos, 0),
    110,
  )
  assert.deepEqual(lotes.flatMap((lote) => lote.arquivos).sort(), nomes.sort())
  assert.throws(() => conferir(new Map([["teste", "arquivo"]]), new Map()))
})

test("preflight considera páginas, execuções ativas e terminais no SHA exato", () => {
  const sha = "a".repeat(40)
  const workflow = "bivaque-app-visual-smoke.yml"
  const estados = ["queued", "in_progress", "completed", "completed"]
  const runs = estados.map((status, i) => ({
    id: i + 1,
    status,
    head_sha: sha,
    conclusion: [null, null, "success", "failure"][i],
  }))
  const resultados = conferirDispatch(workflow, sha, (url) => {
    assert.ok(url.includes("/" + workflow + "/runs?head_sha=" + sha))
    return [runs.slice(0, 2), runs.slice(2)].map((workflow_runs) => ({
      total_count: 4,
      workflow_runs,
    }))
  })
  assert.equal(resultados.length, 4)
  assert.match(resultados[3], /rerun 4 --failed/)
  assert.deepEqual(
    conferirDispatch(workflow, sha, () => [{ total_count: 0, workflow_runs: [] }]),
    [],
  )
  assert.throws(() =>
    conferirDispatch(workflow, sha, () => [{ total_count: 5, workflow_runs: runs }]),
  )
})
