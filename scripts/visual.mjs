#!/usr/bin/env node
// Roda as fotos das abas dentro da imagem oficial do Playwright, a mesma no CI e
// na máquina, para as referências baterem pixel a pixel. Argumentos vão para o
// `playwright test` (ex.: --update-snapshots). Ver docs/operacao/fotos-das-abas.md.
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const raiz = join(import.meta.dirname, "..")
const pacote = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8"))
const imagem = `mcr.microsoft.com/playwright:v${pacote.devDependencies["@playwright/test"]}-noble`

// O node_modules montado é o da máquina: os binários nativos precisam ser de Linux.
if (process.platform !== "linux") {
  console.error("test:visual exige Linux (ou WSL), com pnpm install feito nele.")
  process.exit(1)
}

const run = spawnSync(
  "docker",
  [
    "run",
    "--rm",
    "--ipc=host",
    `--user=${process.getuid()}:${process.getgid()}`,
    "--env=HOME=/tmp",
    `--env=CI=${process.env["CI"] ?? ""}`,
    `--volume=${raiz}:/repo`,
    "--workdir=/repo",
    imagem,
    "node_modules/.bin/playwright",
    "test",
    "--config=playwright.visual.config.ts",
    ...process.argv.slice(2),
  ],
  { stdio: "inherit" },
)
process.exit(run.status ?? 1)
