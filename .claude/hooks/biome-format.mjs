// PostToolUse: formata com o Biome o arquivo que acabou de ser editado.
// Nunca bloqueia; quem reprova formatação é o gate.

import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const biome = path.join(raiz, "node_modules", "@biomejs", "biome", "bin", "biome")

try {
  const arquivo = JSON.parse(readFileSync(0, "utf8"))?.tool_input?.file_path
  if (
    typeof arquivo === "string" &&
    /\.(ts|tsx|js|jsx|mjs|json|css)$/.test(arquivo) &&
    existsSync(biome)
  ) {
    spawnSync(process.execPath, [biome, "check", "--write", arquivo], {
      cwd: raiz,
      stdio: "ignore",
    })
  }
} catch {
  // Formatar é conveniência.
}
