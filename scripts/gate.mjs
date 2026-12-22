#!/usr/bin/env node
// gate.mjs — porta de qualidade única do repositório.
//
// Existe para que "verifiquei" seja um comando só, determinístico e impossível
// de rodar pela metade. Agente que roda `lint` e declara pronto não passou pelo
// gate; agente que roda `node scripts/gate.mjs` passou ou não passou.
//
//   node scripts/gate.mjs           # lint + typecheck + typecheck:e2e + build + test + secrets
//   node scripts/gate.mjs --fast    # só lint + typecheck + typecheck:e2e (loop de edição)
//   node scripts/gate.mjs --release # exige build integrado, sem etapas omitidas
//   node scripts/gate.mjs --json    # saída estruturada
//
// Exit 0 significa que as etapas executadas passaram; confira complete no JSON.

import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"

const args = process.argv.slice(2)
const FAST = args.includes("--fast")
const RELEASE = args.includes("--release")
const AS_JSON = args.includes("--json")

const PNPM = ["npx", "pnpm@11.18.0"]

// O build entra porque typecheck NAO o substitui. Em 08/09/2026 dez commits
// saíram com "gate verde" enquanto `next build` estava quebrado: avatar.tsx
// usava useState sem "use client", e o limite servidor/cliente só é resolvido
// pelo bundler. tsc não olha para ele. Quem descobriu foi o E2E, depois de a
// suíte rodar ZERO teste e ainda assim retornar sucesso.
const stages = [
  { name: "lint", pnpmArgs: ["lint"], why: "biome check ." },
  { name: "typecheck", pnpmArgs: ["typecheck"], why: "tsc --noEmit em todos os workspaces" },
  {
    // Os specs e2e não são um workspace, então `tsc --noEmit` (pnpm -r) não os
    // enxerga. Sem este estágio, um `signInAs(page)` que devia ser
    // `signInAs(context)` só aparecia dentro do navegador, depois de subir a
    // stack inteira. O tsconfig de tests/e2e reusa a base estrita.
    name: "typecheck:e2e",
    pnpmArgs: ["exec", "tsc", "-p", "tests/e2e/tsconfig.json"],
    why: "tsc -p tests/e2e — tipos dos specs e2e, que o tsc dos workspaces não cobre",
  },
  {
    name: "build",
    pnpmArgs: ["build"],
    why: "build integrado: Vite, exportação para /app e Next",
    slow: true,
    needsEnv: true,
  },
  {
    name: "build:app",
    pnpmArgs: ["--filter", "@bivaque/app", "build"],
    why: "Vite — build estático do app",
    slow: true,
    fallbackBuild: true,
  },
  { name: "test", pnpmArgs: ["test"], why: "unit + privacy + scope", slow: true },
  {
    name: "secrets",
    pnpmArgs: ["test:secrets"],
    why: "varredura de credencial inline",
    slow: true,
  },
]

// Next inlina NEXT_PUBLIC_* em tempo de build, então sem o env o build falha
// por falta de configuração e não por defeito no código. Numa máquina sem a
// stack local de pé isso deixaria o gate vermelho para todo mundo, por motivo
// errado.
//
// A saída então PULA o estágio — e diz que pulou, na linha do resumo. Pular em
// silêncio é exatamente o que produziu o problema que este estágio existe para
// pegar: um verde que afirmava mais do que tinha verificado.
const ENV_FILE = "apps/web/.env.local"
const hasEnv =
  existsSync(ENV_FILE) ||
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)

const skipped = []
const selected = (FAST ? stages.filter((stage) => !stage.slow) : stages).filter((stage) => {
  if (stage.needsEnv && !hasEnv) {
    skipped.push(stage.name)
    return false
  }
  return !stage.fallbackBuild || !hasEnv
})
const results = []
const bloqueio =
  RELEASE && FAST
    ? "--release não pode ser combinado com --fast"
    : RELEASE && !hasEnv
      ? `Build integrado exige ${ENV_FILE} ou as variáveis públicas do Supabase`
      : null

for (const stage of bloqueio ? [] : selected) {
  const started = Date.now()
  if (!AS_JSON) process.stdout.write(`\n── ${stage.name} ── ${stage.why}\n`)

  const run = spawnSync(PNPM[0], [PNPM[1], ...stage.pnpmArgs], {
    stdio: AS_JSON ? "pipe" : "inherit",
    shell: true,
    encoding: "utf8",
  })

  const ok = run.status === 0
  results.push({
    stage: stage.name,
    ok,
    status: run.status,
    seconds: Math.round((Date.now() - started) / 1000),
    output: AS_JSON ? `${run.stdout ?? ""}${run.stderr ?? ""}`.slice(-4000) : undefined,
  })

  // Falha cedo: typecheck vermelho torna a saída dos testes ruído.
  if (!ok) break
}

const failed = results.find((result) => !result.ok)

const green = !failed && !bloqueio
const complete = green && !FAST && skipped.length === 0

if (AS_JSON) {
  console.log(
    JSON.stringify(
      { green, complete, fast: FAST, release: RELEASE, skipped, results, bloqueio },
      null,
      2,
    ),
  )
} else {
  console.log("\n────────────────────────────────")
  for (const result of results)
    console.log(`${result.ok ? "  ok " : "FAIL "} ${result.stage} (${result.seconds}s)`)
  for (const name of skipped) console.log(`PULOU ${name} (falta ${ENV_FILE})`)

  if (bloqueio) {
    console.error(`GATE VERMELHO — ${bloqueio}.`)
  } else if (failed) {
    console.log(`\nGATE VERMELHO — parou em \`${failed.stage}\`.`)
    console.log("Antes de atribuir a falha ao seu diff, confirme que ela reproduz num estado")
    console.log("limpo. Armadilhas: .claude/skills/gate-before-done/SKILL.md.")
  } else {
    const ressalvas = []
    if (FAST) ressalvas.push("--fast: testes não rodaram")
    if (skipped.length > 0) ressalvas.push(`${skipped.join(", ")} não rodou`)
    console.log(complete ? "\nGATE VERDE." : `\nGATE PARCIAL (${ressalvas.join("; ")}).`)
    if (FAST) console.log("--fast não autoriza declarar pronto. Rode o gate completo antes.")
    if (skipped.includes("build"))
      console.log(
        `O build isolado não prova a publicação conjunta. Suba a stack e escreva ${ENV_FILE} antes de declarar pronto.`,
      )
  }
}

process.exit(green ? 0 : 1)
