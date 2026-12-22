// O PreToolUse firewall (.claude/hooks/bash-guard.mjs) decide o que o agente
// pode executar. Ele ja falhou aberto uma vez: a extracao por
// grep -o '"command":"[^"]*"' parava na primeira aspa escapada do JSON, e um
// comando iniciado por atribuicao com aspas escapava de todas as regras.
// Estes testes existem para que essa classe de bypass nao volte silenciosamente.

import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const guard = path.join(repoRoot, ".claude", "hooks", "bash-guard.mjs")

// Devolve "allow" ou "block" rodando o guard com um payload real.
function verdict(payload) {
  const result = spawnSync(process.execPath, [guard], {
    input: JSON.stringify(payload),
    encoding: "utf8",
  })
  return result.status === 0 ? "allow" : "block"
}

const bash = (command) => verdict({ tool_name: "Bash", tool_input: { command } })
const write = (file_path) => verdict({ tool_name: "Write", tool_input: { file_path } })

test("comando perigoso escondido atras de uma aspa continua bloqueado", () => {
  // A regressao original: identico ao caso abaixo, mas precedido de uma
  // atribuicao com aspas. Antes do parser JSON isto era PERMITIDO.
  assert.equal(bash('DIR="/tmp/x" && rm -rf / --no-preserve-root'), "block")
  assert.equal(bash('X="a" && cat .env'), "block")
  assert.equal(bash('P="origin" && git push --force origin main'), "block")
})

test("regras destrutivas valem na forma simples", () => {
  assert.equal(bash("rm -rf /tmp/x"), "block")
  assert.equal(bash("rm -fr /tmp/x"), "block")
  assert.equal(bash("git push --force origin main"), "block")
  assert.equal(bash("cat .env"), "block")
})

test("supabase --linked permite leitura e barra escrita", () => {
  assert.equal(bash("npx supabase migration list --linked"), "allow")
  assert.equal(bash("npx supabase db diff --linked"), "allow")
  assert.equal(bash("npx supabase inspect db table-sizes --linked"), "allow")

  assert.equal(bash("npx supabase db push --linked"), "block")
  assert.equal(bash("npx supabase db reset --linked"), "block")
  assert.equal(bash("npx supabase db dump --linked"), "block")
  // api-keys e leitura, mas imprime a service_role key: fica bloqueado.
  assert.equal(bash("npx supabase projects api-keys --linked"), "block")
})

test("comandos comuns seguem passando", () => {
  assert.equal(bash("git status"), "allow")
  assert.equal(bash("npx supabase migration list"), "allow")
  assert.equal(bash('node -e "console.log(1)"'), "allow")
})

test("arquivos de segredo nao podem ser escritos, mas o template pode", () => {
  assert.equal(write(".env"), "block")
  assert.equal(write("apps/web/.env.local"), "block")
  assert.equal(write("certs/server.key"), "block")
  assert.equal(write("certs/server.pem"), "block")

  // Bug da versao anterior: a isencao comparava com o glob literal
  // "*.env.example" e nunca casava, entao o template era sempre bloqueado.
  assert.equal(write(".env.example"), "allow")
  assert.equal(write("apps/web/.env.example"), "allow")
  assert.equal(write("apps/mobile/package.json"), "allow")
})

test("payload ilegivel falha fechado", () => {
  const result = spawnSync(process.execPath, [guard], { input: "nao e json", encoding: "utf8" })
  assert.notEqual(result.status, 0)
})

test("formas alternativas do mesmo comando destrutivo tambem sao bloqueadas", () => {
  for (const comando of [
    "rm -r -f x",
    "rm --recursive --force x",
    "sudo rm -rf x",
    'bash -c "rm -rf x"',
    'echo "$(rm -rf x)"',
    "find . -name dist -exec rm -rf {} +",
    "ls | xargs rm -rf",
    "git -C outra push -f",
    "git push origin +main",
    "git push --force-with-lease",
    "git reset --hard HEAD~1",
    "git clean -fd",
    "git checkout -- a.ts",
    "git checkout .",
    "git restore a.ts",
    "git stash drop",
    "cat < apps/web/.env.local",
    "npx supabase db push",
    "npx pnpm@11.18.0 db:reset --linked",
  ]) {
    assert.equal(bash(comando), "block", comando)
  }
  const powershell = (command) => verdict({ tool_name: "PowerShell", tool_input: { command } })
  assert.equal(powershell("Remove-Item C:\\x -Recurse -Force"), "block")
  assert.equal(powershell("git push --force"), "block")
  assert.equal(powershell("Get-ChildItem C:\\x"), "allow")
})

test("o fluxo normal de trabalho nao e barrado", () => {
  for (const comando of [
    "grep -rn process.env apps/web",
    "cp .env.example saida.txt",
    'git commit -m "remove o rm -rf e o git push --force do script"',
    "git push -u origin minha-branch",
    "git checkout -b nova",
    "git restore --staged a.ts",
    "git clean -nd",
    "git stash pop",
    "rm arquivo.txt",
    // supabase/AGENTS.md manda rodar os dois estados do banco local.
    "npx pnpm@11.18.0 exec supabase db reset --local --no-seed",
    "npx pnpm@11.18.0 db:reset",
  ]) {
    assert.equal(bash(comando), "allow", comando)
  }
})

test("settings.json registra scripts que existem", () => {
  // Em 11/2026 o guard virou .mjs, o registro continuou em .sh e a trava ficou
  // desligada sem aviso.
  const { hooks } = JSON.parse(
    readFileSync(path.join(repoRoot, ".claude", "settings.json"), "utf8"),
  )
  const scripts = Object.values(hooks)
    .flat()
    .flatMap((grupo) => grupo.hooks)
    .flatMap((hook) => hook.args)
  assert.ok(scripts.some((script) => script.endsWith("bash-guard.mjs")))
  for (const script of scripts) {
    // biome-ignore lint/suspicious/noTemplateCurlyInString: marcador do Claude Code, não template
    const caminho = script.replace("${CLAUDE_PROJECT_DIR}", repoRoot)
    assert.ok(existsSync(caminho), `hook registrado sem arquivo: ${script}`)
  }
})

test("o filtro de credencial le o prompt inteiro, mesmo com aspas", () => {
  const scrubber = path.join(repoRoot, ".claude", "hooks", "secret-scrubber.mjs")
  const enviar = (prompt) =>
    spawnSync(process.execPath, [scrubber], { input: JSON.stringify({ prompt }) }).status
  const falso = `ghp_${"a".repeat(36)}`
  assert.equal(enviar(`diga "oi" e use ${falso}`), 2)
  assert.equal(enviar('diga "oi"'), 0)
})
