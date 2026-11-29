import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

// A suíte do apps/app já teve 15 casos vermelhos que ninguém via porque o job do
// CI rodava uma lista fixa de specs. Este teste trava o contrato pelo lado que
// não se esquece: o CI chama o script do pacote, e o script roda o config
// inteiro — sem lista de specs e sem recorte de tamanho. Spec nova entra na
// cobertura sem editar o workflow.
const root = join(import.meta.dirname, "../..")
const read = (caminho) => readFileSync(join(root, caminho), "utf8")

const passos = read(".github/workflows/bivaque-app-visual-smoke.yml")
  .split("\n")
  .map((linha) => linha.trim())
  .filter((linha) => linha.includes("test:e2e"))

test("o CI do app roda a suíte inteira, nos seis tamanhos", () => {
  assert.ok(passos.length > 0, "nenhum passo do CI roda a suíte do app")
  const inteira = passos.filter(
    (linha) => !linha.includes("tests/e2e/") && !linha.includes("--project"),
  )
  assert.ok(inteira.length > 0, `o job recorta a suíte: ${passos.join(" | ")}`)

  const script = JSON.parse(read("apps/app/package.json")).scripts["test:e2e"]
  assert.match(script, /playwright test --config playwright\.config\.ts$/)
})

test("a suíte inteira dos seis tamanhos é o lote do push na main, não o lote enxuto do PR", () => {
  // Given the visual smoke workflow with the two batches of HRN-008
  const workflow = read(".github/workflows/bivaque-app-visual-smoke.yml")
  const gateCompleto =
    "if: github.event_name != 'pull_request' || contains(github.event.pull_request.labels.*.name, 'ci:full')"

  // Then the full-suite command (no project cut) sits in the job gated to
  // push on main, dispatch and the label — in that order, before the lean job
  const indiceGate = workflow.indexOf(gateCompleto)
  const indiceSete = workflow.indexOf("--shard=${{ matrix.shard }}/7")
  const indiceEnxuto = workflow.indexOf("visual-enxuto:")
  assert.ok(indiceGate !== -1 && indiceSete !== -1, "job visual completo ausente")
  assert.ok(
    indiceGate < indiceSete && indiceSete < indiceEnxuto,
    "o passo completo não está no job do push na main",
  )

  // Negative: the lean batch is gated to the PR without the label and its
  // command is project-restricted — it never claims to be the whole suite
  assert.ok(
    workflow.includes(
      "if: github.event_name == 'pull_request' && !contains(github.event.pull_request.labels.*.name, 'ci:full')",
    ),
  )
  const trechoEnxuto = workflow.slice(indiceEnxuto)
  assert.match(
    trechoEnxuto,
    /--project=mobile-375 --project=desktop-1440 --shard=\$\{\{ matrix\.shard \}\}\/2/,
  )
  assert.doesNotMatch(trechoEnxuto, /--shard=\$\{\{ matrix\.shard \}\}\/7/)
})
