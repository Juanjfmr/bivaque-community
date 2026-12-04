// O CI é a única prova que o repositório tem contra "deve estar funcionando".
// Estes testes leem os YAML dos workflows e travam as quatro medidas do HRN-005
// (ADR-20261114, emenda de 16/11): cancelamento por PR, Claude só sob demanda,
// label ci:full removida no merge e caches com fallback. E as do HRN-008 (emenda
// de 29/11): CI completo em todo PR não leve sem depender de label, Visual de PR
// enxuto (3 shards, 2 projetos) com o completo guardado para main/dispatch/label
// e Provas do app de loja fora do pull_request. E a do HRN-009 (emenda de
// 29/11): o Visual de PR só dispara nos paths visuais, a mesma lista que a
// trava de merge usa para legitimar a ausência do check. Sem eles, apagar um
// `concurrency:` ou trocar o cache por um download silencioso não faz nada falhar
// até o próximo fechamento caro.

import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import { GLOBS_DO_VISUAL } from "../../scripts/agents/merge-seguro.mjs"

const root = join(import.meta.dirname, "..", "..")
const workflows = join(root, ".github", "workflows")

const ler = (nome) => readFileSync(join(workflows, nome), "utf8")
const lerPacote = () => JSON.parse(readFileSync(join(root, "package.json"), "utf8"))
const pinDoPlaywright = () => lerPacote().devDependencies["@playwright/test"]

const COM_CANCELAMENTO = ["pull-request-ci.yml", "bivaque-app-visual-smoke.yml"]

test("todo workflow de PR cancela o run anterior, e só em pull_request", () => {
  for (const nome of COM_CANCELAMENTO) {
    // Given a workflow that runs on pull_request
    const workflow = ler(nome)

    // When its concurrency block is read
    // Then it groups by workflow and PR number, falling back to the ref
    assert.match(
      workflow,
      /concurrency:\n {2}group: \$\{\{ github\.workflow \}\}-\$\{\{ github\.event\.pull_request\.number \|\| github\.ref \}\}/,
      nome,
    )
    // And it cancels only on pull_request: a main push is never cancelled
    assert.match(
      workflow,
      /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/,
      nome,
    )
    assert.doesNotMatch(workflow, /cancel-in-progress: true/, nome)
  }
})

test("a label ci:full sai sozinha quando o PR é mergeado", () => {
  // Given the cleanup workflow
  const nome = "ci-label-cleanup.yml"
  assert.equal(existsSync(join(workflows, nome)), true)
  const workflow = ler(nome)

  // Then it listens to a closed pull request and only acts on a real merge
  assert.match(workflow, /pull_request:\n {4}types: \[closed\]/)
  assert.match(workflow, /github\.event\.pull_request\.merged == true/)
  // With the least permission that removes a label from a PR
  assert.match(workflow, /permissions:\n {2}contents: read\n {2}pull-requests: write/)
  assert.doesNotMatch(workflow, /contents: write/)
  // And deletes exactly the ci:full label through the API
  assert.match(workflow, /gh api -X DELETE "repos\/\$GH_REPO\/issues\/\$PR\/labels\/ci%3Afull"/)
})

test("os navegadores vêm de cache com fallback no cache miss", () => {
  const pin = pinDoPlaywright()

  for (const [nome, blocos] of [
    ["pull-request-ci.yml", 2], // ci-core e o matrix e2e-stateful
    ["bivaque-app-visual-smoke.yml", 2], // lote completo e lote enxuto do PR
  ]) {
    // Given a workflow that installs Playwright Chromium
    const workflow = ler(nome)

    // Then the browsers directory is cached under the pinned version and the lockfile
    const caches = workflow.match(/path: ~\/\.cache\/ms-playwright/g) ?? []
    assert.equal(caches.length, blocos, `${nome}: cache por bloco de install`)
    assert.match(workflow, new RegExp(`key: \\$\\{\\{ runner\\.os \\}\\}-playwright-${pin}-`), nome)
    assert.match(workflow, /hashFiles\('pnpm-lock\.yaml'\)/, nome)

    // And the install stays as the cache-miss fallback, unchanged
    const instalar = workflow.match(
      /- name: (?:Install Playwright Chromium|Install Chromium)\n {8}if: steps\.playwright-browsers\.outputs\.cache-hit != 'true'\n {8}run: pnpm exec playwright install --with-deps chromium/g,
    )
    assert.equal(instalar?.length ?? 0, blocos, `${nome}: install só no cache miss`)
  }
})

test("Supabase inicia nos quatro contextos e o Kong é ajustado após reset", () => {
  const pr = ler("pull-request-ci.yml")
  const loja = ler("app-loja-provas.yml")
  const ensaio = ler("ensaio-migracoes.yml")
  const action = readFileSync(join(root, ".github/actions/supabase-local/action.yml"), "utf8")
  for (const workflow of [pr, loja, ensaio]) {
    assert.match(workflow, /uses: \.\/\.github\/actions\/supabase-local/)
  }
  assert.match(action, /pnpm exec supabase start/)
  assert.match(action, /docker load/)
  assert.match(action, /for delay in 0 10 30 60/)
  assert.match(action, /KONG_UPSTREAM_KEEPALIVE_IDLE_TIMEOUT=10/)
  assert.match(action, /custom_nginx\.template/)
  assert.match(action, /confirmation\.html/)
  for (const job of [
    pr.split("  ci-core:")[1].split("  e2e-stateful:")[0],
    pr.split("  e2e-stateful:")[1],
  ]) {
    const reset = job.indexOf("supabase db reset --local\n")
    const ajuste = job.indexOf("kong-after-reset: 'true'")
    assert.ok(reset >= 0 && ajuste > reset, "ajuste deve seguir o reset com seed")
    assert.match(job, /start-stack: 'false'/)
  }
  assert.ok(
    ensaio.indexOf('git checkout "$PRODUCAO_REF"') <
      ensaio.indexOf("uses: ./.github/actions/supabase-local"),
  )
})

test("release de migrations fica restrito a producao ou disparo manual", () => {
  const workflow = ler("deploy-migrations.yml")
  const triggers = workflow
    .slice(workflow.indexOf("on:"), workflow.indexOf("permissions:"))
    .replace(/^\s*#.*$/gm, "")
  assert.match(triggers, /branches:\s*\n\s*- producao/)
  assert.match(triggers, /workflow_dispatch:/)
  assert.doesNotMatch(triggers, /pull_request|\bmain\b/)
  assert.match(workflow, /environment: production/)
})

test("matriz stateful escolhe mobile no PR comum e os três projetos no completo", () => {
  const workflow = ler("pull-request-ci.yml")
  assert.match(workflow, /types: \[opened, synchronize, reopened, labeled, unlabeled\]/)
  assert.match(
    workflow,
    /github\.event_name != 'pull_request' \|\| contains\(github\.event\.pull_request\.labels\.\*\.name, 'ci:full'\)/,
  )
  assert.match(
    workflow,
    /fromJSON\([^\n]*\["mobile-375",\s*"tablet-768",\s*"desktop-1440"\][^\n]*\["mobile-375"\]/,
  )
})

test("cada passo de E2E é seguido da anotação de flake, que nunca muda o exit code", () => {
  for (const nome of ["pull-request-ci.yml", "bivaque-app-visual-smoke.yml"]) {
    // Given a workflow with E2E steps
    const workflow = ler(nome)
    const passos =
      workflow.match(/run: (?:pnpm [^\n]*test:e2e|node scripts\/ci\/visual-enxuto\.mjs)[^\n]*/g) ??
      []

    // Then every one of them produces the JSON report the annotation reads
    assert.ok(passos.length > 0, nome)
    assert.equal(
      (workflow.match(/PLAYWRIGHT_JSON_OUTPUT_FILE: /g) ?? []).length,
      passos.length,
      `${nome}: um relatório json por passo de E2E`,
    )
    assert.equal(
      (workflow.match(/node scripts\/ci\/anotar-flakes\.mjs /g) ?? []).length,
      passos.length,
      `${nome}: uma anotação por passo de E2E`,
    )
    // And the annotation runs even when the E2E step failed
    assert.match(workflow, /- name: Annotate flaky E2E tests\n {8}if: always\(\)/)
  }

  // And the script exists, and retries were not touched (they stay at 1)
  assert.equal(existsSync(join(root, "scripts", "ci", "anotar-flakes.mjs")), true)
  assert.match(readFileSync(join(root, "playwright.config.ts"), "utf8"), /retries: process\.env/)
  assert.doesNotMatch(readFileSync(join(root, "playwright.config.ts"), "utf8"), /failOnFlakyTests/)
})

test("a trava de merge é um script conferido, não um rito lembrado", () => {
  // Given the merge script and the lesson that names it
  const script = join(root, "scripts", "agents", "merge-seguro.mjs")
  assert.equal(existsSync(script), true)

  // Then it checks the same-SHA proofs before merging by squash
  const codigo = readFileSync(script, "utf8")
  assert.match(codigo, /merge_method: "squash"/)
  assert.match(codigo, /sha: headSha/)
  assert.match(codigo, /check-runs/)

  // And the lesson file sends every merge through it
  const licoes = readFileSync(join(root, "docs", "agents", "LICOES.md"), "utf8")
  assert.match(licoes, /merge-seguro\.mjs/)
})

test("PR leve pula a stack; o completo roda em todo PR não leve, sem label", () => {
  // Given the PR CI workflow
  const workflow = ler("pull-request-ci.yml")

  // Then a classifier job reads the PR files with read-only permission
  assert.match(workflow, /\n {2}changes:\n/)
  assert.match(workflow, /node scripts\/ci\/pr-leve\.mjs "\$PR"/)
  // And the classifier comes from the base, never from the PR itself
  assert.match(
    workflow,
    /ref: \$\{\{ github\.event\.pull_request\.base\.sha \}\}\n {10}sparse-checkout: scripts\/ci/,
  )
  assert.match(workflow, /pull-requests: read/)
  assert.doesNotMatch(workflow, /pull-requests: write/)

  // Ambos os jobs completos rodam em PR não leve ou com ci:full, mesmo que leve.
  const gate =
    "needs: changes\n    if: needs.changes.outputs.leve != 'true' || contains(github.event.pull_request.labels.*.name, 'ci:full')"
  assert.equal(workflow.split(gate).length - 1, 2, "ci-core e e2e-stateful")

  // Fast não pode depender de label ou de classificação.
  const fast = workflow.split("  fast:")[1].split("  ci-core:")[0]
  assert.doesNotMatch(fast, /^ {4}(?:if|needs):/m)

  // And the aggregator runs on every pull_request and demands the classifier
  // and fast green, whatever the label state
  assert.match(workflow, /needs: \[changes, fast, ci-core, e2e-stateful\]/)
  assert.match(workflow, /\n {4}if: always\(\)\n {4}runs-on: ubuntu-24\.04/)
  assert.doesNotMatch(workflow, /if: always\(\) && /)
  assert.match(workflow, /if \[ "\$ch" != "success" \] \|\| \[ "\$fa" != "success" \]; then/)
  assert.match(
    workflow,
    /"\$leve" != "true".*"\$full" = "true".*"\$core" != "success".*"\$st" != "success"/,
  )
})

test("agregador recusa jobs faltantes quando o CI completo é exigido", (t) => {
  const bash =
    process.platform === "win32"
      ? join(process.env["ProgramFiles"] ?? "C:/Program Files", "Git/bin/bash.exe")
      : "bash"
  if (process.platform === "win32" && !existsSync(bash)) return t.skip("bash não instalado")
  const workflow = ler("pull-request-ci.yml")
  const script = workflow.split("- name: Aggregate CI results\n        run: |\n")[1]
  assert.ok(script, "agregador ausente")
  const execute = ({ leve, full, core, stateful, fast = "success" }) => {
    const values = {
      "needs.changes.result": "success",
      "needs.changes.outputs.leve": leve,
      "needs.fast.result": fast,
      "needs.ci-core.result": core,
      "needs.e2e-stateful.result": stateful,
      "contains(github.event.pull_request.labels.*.name, 'ci:full')": full,
    }
    const command = script.replace(/\$\{\{\s*(.*?)\s*\}\}/g, (_, key) => {
      assert.ok(Object.hasOwn(values, key), `expressão inesperada: ${key}`)
      return values[key]
    })
    return spawnSync(bash, ["-e", "-c", command], { encoding: "utf8" }).status
  }
  assert.equal(execute({ leve: "false", full: "false", core: "success", stateful: "success" }), 0)
  assert.equal(execute({ leve: "false", full: "false", core: "success", stateful: "skipped" }), 1)
  assert.equal(execute({ leve: "true", full: "false", core: "skipped", stateful: "skipped" }), 0)
  assert.equal(execute({ leve: "true", full: "true", core: "skipped", stateful: "skipped" }), 1)
  assert.equal(
    execute({ leve: "true", full: "false", core: "skipped", stateful: "skipped", fast: "failure" }),
    1,
  )
})

test("Visual de PR roda o lote enxuto; o completo fica para main, dispatch e label", () => {
  // Given the visual smoke workflow with its two batches
  const workflow = ler("bivaque-app-visual-smoke.yml")

  // Then a PR without the label runs the lean batch: the whole suite restricted
  // to the two guard projects, in three shards
  assert.match(
    workflow,
    /visual-enxuto:\n {4}name: Visual enxuto \/ shard \$\{\{ matrix\.shard \}\}/,
  )
  assert.match(
    workflow,
    /if: github\.event_name == 'pull_request' && !contains\(github\.event\.pull_request\.labels\.\*\.name, 'ci:full'\)/,
  )
  assert.match(workflow, /shard: \[1, 2, 3\]/)
  assert.match(workflow, /run: node scripts\/ci\/visual-enxuto\.mjs \$\{\{ matrix\.shard \}\}/)

  // And the full batch keeps all seven shards with every project, gated to
  // push on main, dispatch or the label
  assert.match(workflow, /shard: \[1, 2, 3, 4, 5, 6, 7\]/)
  assert.match(
    workflow,
    /if: github\.event_name != 'pull_request' \|\| contains\(github\.event\.pull_request\.labels\.\*\.name, 'ci:full'\)/,
  )
  assert.match(
    workflow,
    /run: pnpm --filter @bivaque\/app test:e2e --shard=\$\{\{ matrix\.shard \}\}\/7 /,
  )

  // Negative: the lean command is not the whole suite and the full command has
  // no project cut — the batches can never trade places
  assert.doesNotMatch(
    workflow,
    /test:e2e --project=mobile-375 --project=desktop-1440 --shard=\$\{\{ matrix\.shard \}\}\/7/,
  )
  assert.doesNotMatch(workflow, /--shard=\$\{\{ matrix\.shard \}\}\/7 --project/)

  // And the gate check keeps its name, aggregates both batches and fails when
  // any executed shard failed
  assert.match(workflow, /name: App mobile-first \/ 320-360-375-430-768-1440/)
  assert.match(workflow, /needs: \[visual, visual-enxuto\]/)
  assert.match(workflow, /for r in "\$cheio" "\$enxuto"; do/)
})

test("Visual de PR só dispara nos paths visuais, a mesma lista da trava de merge", () => {
  // Given the visual smoke workflow and the merge gate that legitimizes a
  // missing visual from the same list of paths
  const workflow = ler("bivaque-app-visual-smoke.yml")

  // Then the pull_request paths are exactly the visual list of HRN-009, in the
  // same order — the workflow and merge-seguro are one list, and any
  // divergence (path a mais, a menos, ou renomeado só num lado) fails here
  const bloco = workflow.slice(
    workflow.indexOf("  pull_request:"),
    workflow.indexOf("  workflow_dispatch:"),
  )
  const paths = [...bloco.slice(bloco.indexOf("paths:")).matchAll(/- '([^']+)'/g)].map((m) => m[1])
  assert.deepEqual(paths, GLOBS_DO_VISUAL)

  // Negative: push on main and workflow_dispatch stay unfiltered — the only
  // `paths:` of the file is the pull_request one above
  assert.equal((workflow.match(/\n {4}paths:/g) ?? []).length, 1)
})

test("Provas do app de loja não roda em pull_request; só por dispatch", () => {
  // Given the store app proofs workflow
  const workflow = ler("app-loja-provas.yml")

  // Then the only trigger left is the manual dispatch
  assert.match(workflow, /on:\n {2}workflow_dispatch:\n/)
  // Negative: no pull_request trigger, no paths for it, nothing
  assert.doesNotMatch(workflow, /pull_request/)
})
