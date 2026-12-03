import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { pathToFileURL } from "node:url"

const repo = "Juanjfmr/bivaque-community"
const workflows = ["pull-request-ci.yml", "bivaque-app-visual-smoke.yml"]

export function conferirDispatch(workflow, sha, consultar) {
  assert.ok(workflows.includes(workflow), "workflow desconhecido")
  assert.match(sha, /^[0-9a-f]{40}$/, "informe o SHA completo")
  const paginas = consultar(
    "repos/" + repo + "/actions/workflows/" + workflow + "/runs?head_sha=" + sha + "&per_page=100",
  )
  assert.ok(Array.isArray(paginas) && paginas.length)
  const runs = paginas.flatMap((pagina) => {
    assert.ok(Array.isArray(pagina.workflow_runs))
    return pagina.workflow_runs
  })
  assert.equal(runs.length, paginas[0].total_count, "consulta incompleta, repita a conferência")
  return runs.map((run) => {
    assert.equal(run.head_sha, sha)
    assert.ok(Number.isSafeInteger(run.id) && run.status)
    const url = "https://github.com/" + repo + "/actions/runs/" + run.id
    const recuperar = ["failure", "timed_out"].includes(run.conclusion)
      ? " | gh run rerun " + run.id + " --failed --repo " + repo
      : ""
    return url + " | " + (run.conclusion ?? run.status) + recuperar
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [workflow, sha] = process.argv.slice(2)
  const resultados = conferirDispatch(workflow, sha, (url) =>
    JSON.parse(execFileSync("gh", ["api", "--paginate", "--slurp", url], { encoding: "utf8" })),
  )
  if (resultados.length) {
    console.log(resultados.join("\n"))
    process.exitCode = 1
  } else {
    console.log("Consulta completa. Nenhuma execução encontrada para esse workflow e SHA.")
  }
}
