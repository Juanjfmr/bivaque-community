// UserPromptSubmit: recusa prompt com credencial antes que chegue ao modelo.
// Não repete o valor encontrado.

import { readFileSync } from "node:fs"

const CREDENCIAL =
  /ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9_-]{20,}|sbp_[a-f0-9]{40}|AIza[0-9A-Za-z_-]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/

const entrada = readFileSync(0, "utf8")
let prompt = entrada
try {
  prompt = JSON.parse(entrada)?.prompt ?? ""
} catch {
  // Sem JSON válido, confere o texto inteiro.
}

if (CREDENCIAL.test(prompt)) {
  process.stderr.write(
    "BLOQUEADO: o prompt parece conter uma credencial. Use variável de ambiente ou os secrets do CI.\n",
  )
  process.exit(2)
}
