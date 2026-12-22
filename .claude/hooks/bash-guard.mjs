// PreToolUse: bloqueia o que não tem volta antes de o comando rodar.
//
// O comando é separado em comandos simples e palavras, em vez de procurar texto
// solto: assim `git commit -m "remove o rm -rf"` e `grep process.env` passam, e
// `rm -r -f`, `git -C x push -f` e `bash -c "rm -rf x"` não.
// É uma rede de proteção contra engano, não uma sandbox.
//
// stdin: JSON {tool_name, tool_input}
// exit 0 = permite | exit 2 = bloqueia (stderr vira o motivo lido pelo modelo)

import { readFileSync } from "node:fs"

const block = (motivo) => {
  process.stderr.write(`BLOQUEADO: ${motivo}\n`)
  process.exit(2)
}

// Devolve { comandos: [[palavra]], internos: [texto de $(...) e crases] }.
// No PowerShell a barra invertida é separador de caminho, não escape.
function separar(texto, powershell) {
  const comandos = []
  const internos = []
  let palavras = []
  let palavra = null
  let aspas = null
  const fecharPalavra = () => {
    if (palavra !== null) palavras.push(palavra)
    palavra = null
  }
  const fecharComando = () => {
    fecharPalavra()
    if (palavras.length > 0) comandos.push(palavras)
    palavras = []
  }
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (aspas !== "'" && c === "$" && texto[i + 1] === "(") {
      let nivel = 1
      let fim = i + 2
      for (; fim < texto.length && nivel > 0; fim++) {
        if (texto[fim] === "(") nivel++
        else if (texto[fim] === ")") nivel--
      }
      internos.push(texto.slice(i + 2, nivel === 0 ? fim - 1 : fim))
      palavra = `${palavra ?? ""}$()`
      i = fim - 1
    } else if (aspas !== "'" && c === "`" && !powershell) {
      const fim = texto.indexOf("`", i + 1)
      internos.push(texto.slice(i + 1, fim === -1 ? texto.length : fim))
      palavra = `${palavra ?? ""}$()`
      i = fim === -1 ? texto.length : fim
    } else if (c === "\\" && !powershell && aspas !== "'") {
      i++
      if (texto[i] !== "\n" && i < texto.length) palavra = (palavra ?? "") + texto[i]
    } else if (aspas) {
      if (c === aspas) aspas = null
      else palavra += c
    } else if (c === '"' || c === "'") {
      aspas = c
      palavra ??= ""
    } else if (";|&\n(){}".includes(c)) {
      fecharComando()
    } else if (/[\s<>]/.test(c)) {
      fecharPalavra()
    } else {
      palavra = (palavra ?? "") + c
    }
  }
  fecharComando()
  return { comandos, internos }
}

const nomeDoPrograma = (palavra) =>
  palavra
    .split(/[/\\]/)
    .pop()
    .replace(/\.exe$/i, "")
    .toLowerCase()

const PREFIXOS = new Set(["sudo", "env", "command", "time", "nohup", "exec", "xargs", "then", "do"])
const SHELLS = new Set(["bash", "sh", "zsh", "eval", "pwsh", "powershell", "cmd"])

// Junta as letras das opções curtas: ["-r", "-fv"] vira "rfv".
const letras = (args) =>
  args
    .filter((arg) => /^-[a-z]+$/i.test(arg))
    .map((arg) => arg.slice(1))
    .join("")

function conferirGit(args) {
  let i = 0
  while (args[i]?.startsWith("-")) {
    i += ["-C", "-c", "--git-dir", "--work-tree"].includes(args[i]) ? 2 : 1
  }
  const sub = args[i]
  const resto = args.slice(i + 1)
  const tem = (...opcoes) => resto.some((arg) => opcoes.includes(arg))

  if (sub === "push") {
    const forca = resto.some((arg) => arg.startsWith("--force") || /^\+./.test(arg))
    if (forca || tem("--mirror") || letras(resto).includes("f")) {
      block("git push forçado reescreve o histórico remoto; peça ao dono")
    }
  }
  const descarta =
    (sub === "reset" && tem("--hard")) ||
    (sub === "clean" &&
      (tem("--force") || letras(resto).includes("f")) &&
      !tem("--dry-run") &&
      !letras(resto).includes("n")) ||
    (sub === "checkout" && (tem("--", ".", "--force") || letras(resto).includes("f"))) ||
    (sub === "restore" && (!tem("--staged", "-S") || tem("--worktree", "-W"))) ||
    (sub === "stash" && ["drop", "clear"].includes(resto[0]))
  if (descarta) {
    block(`git ${sub} assim descarta alterações sem volta, talvez de outra sessão; peça ao dono`)
  }
}

// `projects api-keys` fica de fora de propósito: imprime a chave service_role.
const REMOTO_SO_LEITURA = /\b(migration list|db diff|inspect db)\b/

function conferirSupabase(args) {
  const linha = args.join(" ")
  const remoto = args.some((arg) => arg === "--linked" || arg.startsWith("--db-url"))
  const empurra = /\bdb push\b/.test(linha) && !args.includes("--local")
  if (empurra || (remoto && !REMOTO_SO_LEITURA.test(linha))) {
    block("no Supabase remoto só leitura (migration list, db diff, inspect db); use --local")
  }
}

const ehEnv = (caminho) =>
  /(^|[/\\=@:])\.env([.*][\w.*-]*)?$/.test(caminho) && !/\.env\.example$/.test(caminho)

function conferirPalavras(palavras, powershell) {
  if (palavras.some(ehEnv)) block("arquivo .env guarda segredo; não leia nem altere")

  let i = 0
  while (
    i < palavras.length &&
    (/^\w+=/.test(palavras[i]) ||
      PREFIXOS.has(palavras[i]) ||
      (i > 0 && PREFIXOS.has(palavras[i - 1]) && palavras[i].startsWith("-")))
  ) {
    i++
  }
  if (i >= palavras.length) return
  const programa = nomeDoPrograma(palavras[i])
  const args = palavras.slice(i + 1)

  if (SHELLS.has(programa)) {
    const pwsh = programa === "pwsh" || programa === "powershell"
    for (const arg of args) if (/\s/.test(arg)) conferirComando(arg, pwsh)
    if (programa === "eval" || programa === "cmd") {
      conferirPalavras(
        args.filter((arg) => !/^\/\w$/.test(arg)),
        powershell,
      )
    }
  }
  const exec = args.findIndex((arg) => arg === "-exec" || arg === "-execdir")
  if (programa === "find" && exec !== -1) conferirPalavras(args.slice(exec + 1), powershell)

  const curtas = letras(args)
  if (programa === "rm") {
    const recursivo = /r/i.test(curtas) || args.includes("--recursive")
    if (recursivo && (curtas.includes("f") || args.includes("--force"))) {
      block("rm recursivo e forçado; apague só os arquivos necessários, pelo nome")
    }
  }
  if (["remove-item", "ri", "rm", "del", "rd", "rmdir", "erase"].includes(programa)) {
    if (args.some((a) => /^-r(ec\w*)?$/i.test(a)) && args.some((a) => /^-fo\w*$/i.test(a))) {
      block("Remove-Item recursivo e forçado; apague só os arquivos necessários, pelo nome")
    }
  }
  if (programa === "git") conferirGit(args)
  const supabase = palavras.findIndex((palavra) => nomeDoPrograma(palavra) === "supabase")
  if (supabase !== -1) conferirSupabase(palavras.slice(supabase + 1))
  if (palavras.includes("db:reset")) conferirSupabase(["db", "reset", ...args])
}

function conferirComando(texto, powershell) {
  const { comandos, internos } = separar(texto, powershell)
  for (const palavras of comandos) conferirPalavras(palavras, powershell)
  for (const interno of internos) conferirComando(interno, powershell)
}

let payload
try {
  payload = JSON.parse(readFileSync(0, "utf8"))
} catch {
  // Sem ler o pedido não dá para dizer que é seguro.
  block("payload do hook ilegível")
}

const entrada = payload?.tool_input ?? {}
if (typeof entrada.command === "string") {
  conferirComando(entrada.command, payload.tool_name === "PowerShell")
}
const arquivo = entrada.file_path ?? entrada.notebook_path
if (typeof arquivo === "string") {
  if (ehEnv(arquivo)) block("arquivo .env guarda segredo; não leia nem altere")
  if (/\.(key|pem|p12)$/.test(arquivo)) block("arquivo de chave não pode ser alterado")
}
