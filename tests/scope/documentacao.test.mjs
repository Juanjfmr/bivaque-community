import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import test from "node:test"

// TRAVA DE DOCUMENTAÇÃO.
//
// A documentação nova tem formato conferido aqui:
// - docs/decisoes: ADR com nome, cabeçalho, status, seções e índice no README;
// - docs/produto: uma especificação por jornada, com as seções obrigatórias;
// - docs/operacao: runbook com dono e data da última conferência.
// A pasta antiga docs/decisions está congelada: só encolhe até a migração acabar.

const root = join(import.meta.dirname, "..", "..")

const ler = (caminho) => readFileSync(join(root, caminho), "utf8").replace(/\r\n/g, "\n")

/** Arquivos .md de uma pasta, fora README.md e MODELO.md. */
const documentos = (pasta) =>
  existsSync(join(root, pasta))
    ? readdirSync(join(root, pasta))
        .filter((nome) => nome.endsWith(".md") && nome !== "README.md" && nome !== "MODELO.md")
        .sort()
    : []

const dataValida = (texto) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto ?? "")) return false
  const data = new Date(`${texto}T00:00:00Z`)
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(texto)
}

/** Lê o cabeçalho entre as linhas "---" no topo do arquivo, campo por campo. */
function cabecalho(texto, arquivo) {
  const bloco = texto.match(/^---\n([\s\S]*?)\n---\n/)
  assert.ok(bloco, `${arquivo}: falta o cabeçalho entre linhas "---" no topo`)
  const campos = {}
  for (const linha of bloco[1].split("\n")) {
    const campo = linha.match(/^([a-z_]+):\s*(.*)$/)
    assert.ok(campo, `${arquivo}: linha de cabeçalho fora do formato "campo: valor": "${linha}"`)
    campos[campo[1]] = campo[2].trim()
  }
  return campos
}

const secoes = (texto) => new Set([...texto.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim()))

// ── Decisões ────────────────────────────────────────────────────────────────

const DECISOES = "docs/decisoes"
const NOME_ADR = /^(\d{4})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/
const STATUS_ADR = ["proposta", "aceita", "substituída", "recusada"]
const SECOES_ADR = ["Contexto", "Decisão", "Alternativas", "Consequências"]

test("ADR nova tem nome, cabeçalho, status e seções no formato", () => {
  const arquivos = documentos(DECISOES)
  const ids = new Set(arquivos.map((nome) => nome.slice(0, 4)))
  for (const nome of arquivos) {
    const arquivo = `${DECISOES}/${nome}`
    assert.match(nome, NOME_ADR, `${arquivo}: o nome segue o padrão 0001-titulo-curto.md`)
    const texto = ler(arquivo)
    const campos = cabecalho(texto, arquivo)
    assert.equal(campos.id, nome.slice(0, 4), `${arquivo}: o id do cabeçalho é o número do nome`)
    assert.ok(campos.titulo, `${arquivo}: falta o título`)
    assert.ok(
      STATUS_ADR.includes(campos.status),
      `${arquivo}: status "${campos.status}" não existe; use ${STATUS_ADR.join(", ")}`,
    )
    assert.ok(dataValida(campos.data), `${arquivo}: data de criação inválida`)
    if (campos.status === "aceita" || campos.status === "substituída") {
      assert.ok(
        dataValida(campos.aceita_em),
        `${arquivo}: ADR ${campos.status} traz aceita_em, a data do aceite do dono`,
      )
    } else {
      assert.ok(!campos.aceita_em, `${arquivo}: só ADR aceita ou substituída traz aceita_em`)
    }
    if (campos.status === "substituída") {
      const substituta = campos.substituida_por ?? ""
      assert.ok(
        ids.has(substituta) && substituta !== campos.id,
        `${arquivo}: substituida_por aponta o número de outra ADR desta pasta`,
      )
    } else {
      assert.ok(!campos.substituida_por, `${arquivo}: só ADR substituída traz substituida_por`)
    }
    const presentes = secoes(texto)
    for (const secao of SECOES_ADR) {
      assert.ok(presentes.has(secao), `${arquivo}: falta a seção "## ${secao}"`)
    }
  }
})

test("o índice de docs/decisoes lista exatamente as ADRs da pasta, com o mesmo status", () => {
  const readme = ler(`${DECISOES}/README.md`)
  const linhas = [
    ...readme.matchAll(/^\|\s*\[(\d{4})\]\(([^)]+)\)\s*\|[^|]*\|\s*([^|]+?)\s*\|\s*$/gm),
  ]
  const noIndice = new Map(linhas.map((m) => [m[2], m[3].replace(/`/g, "")]))
  const arquivos = documentos(DECISOES)
  assert.deepEqual(
    [...noIndice.keys()].sort(),
    arquivos,
    "cada ADR da pasta tem uma linha no índice, e só elas",
  )
  for (const nome of arquivos) {
    const campos = cabecalho(ler(`${DECISOES}/${nome}`), nome)
    assert.equal(noIndice.get(nome), campos.status, `${nome}: o status no índice é o do cabeçalho`)
  }
})

// A pasta antiga só encolhe. Ao apagar arquivo dela, baixe o teto.
const LEGADO = "docs/decisions"
const TETO_LEGADO = 79
const ULTIMA_DATA_LEGADO = 20261212

test("a pasta antiga docs/decisions não recebe arquivo novo", () => {
  const nomes = existsSync(join(root, LEGADO)) ? readdirSync(join(root, LEGADO)) : []
  assert.ok(
    nomes.length <= TETO_LEGADO,
    `${LEGADO} tem ${nomes.length} arquivos e o teto é ${TETO_LEGADO}: decisão nova vai em ${DECISOES}`,
  )
  for (const nome of nomes) {
    const data = nome.match(/^ADR-(\d{8})/)
    if (data) {
      assert.ok(
        Number(data[1]) <= ULTIMA_DATA_LEGADO,
        `${LEGADO}/${nome}: ADR nova na pasta congelada; escreva em ${DECISOES}`,
      )
    }
  }
})

// ── Produto ─────────────────────────────────────────────────────────────────

const PRODUTO = "docs/produto"
const NOME_ESPECIFICACAO = /^(F\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/
const STATUS_ESPECIFICACAO = ["rascunho", "vigente"]
const SECOES_ESPECIFICACAO = [
  "Objetivo",
  "Regras",
  "Telas e estados",
  "Critérios de aceite",
  "Fora do escopo",
]

test("especificação de produto tem nome, cabeçalho e seções no formato", () => {
  const readme = ler(`${PRODUTO}/README.md`)
  for (const nome of documentos(PRODUTO)) {
    const arquivo = `${PRODUTO}/${nome}`
    const partes = nome.match(NOME_ESPECIFICACAO)
    assert.ok(partes, `${arquivo}: o nome segue o padrão F01-nome-da-jornada.md`)
    const texto = ler(arquivo)
    const campos = cabecalho(texto, arquivo)
    assert.equal(campos.jornada, partes[1], `${arquivo}: a jornada do cabeçalho é a do nome`)
    assert.ok(campos.titulo, `${arquivo}: falta o título`)
    assert.ok(
      STATUS_ESPECIFICACAO.includes(campos.status),
      `${arquivo}: status "${campos.status}" não existe; use ${STATUS_ESPECIFICACAO.join(" ou ")}`,
    )
    assert.ok(dataValida(campos.conferido_em), `${arquivo}: conferido_em inválido`)
    const presentes = secoes(texto)
    for (const secao of SECOES_ESPECIFICACAO) {
      assert.ok(presentes.has(secao), `${arquivo}: falta a seção "## ${secao}"`)
    }
    assert.ok(
      readme.includes(`](${nome})`),
      `${arquivo}: a tabela de jornadas do README aponta para este arquivo`,
    )
  }
})

// ── Operação ────────────────────────────────────────────────────────────────

const OPERACAO = "docs/operacao"
const DIAS_PARA_AVISO = 90

test("runbook tem dono e data da última conferência", () => {
  for (const nome of documentos(OPERACAO)) {
    const arquivo = `${OPERACAO}/${nome}`
    assert.match(
      nome,
      /^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/,
      `${arquivo}: o nome é nome-do-procedimento.md`,
    )
    const campos = cabecalho(ler(arquivo), arquivo)
    assert.ok(campos.titulo, `${arquivo}: falta o título`)
    assert.ok(campos.dono, `${arquivo}: falta o dono`)
    assert.ok(dataValida(campos.conferido_em), `${arquivo}: conferido_em inválido`)
    const dias = Math.floor(
      (Date.now() - Date.parse(`${campos.conferido_em}T00:00:00Z`)) / 86_400_000,
    )
    assert.ok(dias >= -1, `${arquivo}: conferido_em está no futuro`)
    if (dias > DIAS_PARA_AVISO) {
      console.warn(
        `AVISO: ${arquivo} não é conferido há ${dias} dias; ensaie o procedimento e atualize a data.`,
      )
    }
  }
})

// ── Links ───────────────────────────────────────────────────────────────────

test("links relativos da documentação nova levam a arquivos que existem", () => {
  const arquivos = [
    "README.md",
    "AGENTS.md",
    ...[DECISOES, PRODUTO, OPERACAO].flatMap((pasta) =>
      existsSync(join(root, pasta))
        ? readdirSync(join(root, pasta))
            .filter((nome) => nome.endsWith(".md"))
            .map((nome) => `${pasta}/${nome}`)
        : [],
    ),
  ]
  for (const arquivo of arquivos) {
    for (const link of ler(arquivo).matchAll(/\]\(([^)\s]+)\)/g)) {
      const alvo = link[1]
      if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(alvo)) continue
      const caminho = join(root, dirname(arquivo), decodeURIComponent(alvo.split("#")[0]))
      assert.ok(existsSync(caminho), `${arquivo}: link quebrado para ${alvo}`)
    }
  }
})
