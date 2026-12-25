#!/usr/bin/env node
// Carga de saúde e escolas. O JSON entra por caminho em argumento, nunca pelo
// repositório. Pode rodar de novo: a chave de origem atualiza em vez de duplicar.
// Rua e número não são gravados. Lugar em nome de pessoa física entra sem
// telefone (pode ser a casa dela).
import { readFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { configuration, resolveLocality } from "./seed-negocios-manaus.mjs"

const normalize = (text) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()

const clean = (value, max) => {
  const text = typeof value === "string" ? value.trim() : ""
  return text ? text.slice(0, max) : null
}

const words_of = (text) => ` ${normalize(text).replace(/[^a-z0-9]+/g, " ")} `

// O INEP só manda o endereço corrido: o bairro sai dele quando é um dos bairros
// oficiais que a lista de saúde já traz. Vale o que aparece mais perto do fim.
function neighborhoodIn(address, known) {
  const text = words_of(String(address ?? "").split(/\d{5}-?\d{3}/)[0])
  let best = null
  let end = -1
  for (const name of known) {
    const needle = words_of(name)
    const at = text.lastIndexOf(needle)
    if (at >= 0 && at + needle.length > end) [best, end] = [name, at + needle.length]
  }
  return best
}

function toRow(item, kind, known) {
  const name = clean(item.nome, 120)
  const source = clean(item.fonte, 160)
  if (!name || name.length < 2 || !source || !/^\d{4}-\d{2}-\d{2}$/.test(item.data ?? ""))
    throw new Error("Registro sem nome, fonte ou data")
  if (!/^(cnes|inep)-\d+$/.test(item.id ?? "")) throw new Error("Identificador de origem inválido")
  const person = item.pessoaFisica === true
  const specialties = (item.especialidades ?? []).map((s) => String(s).trim()).filter(Boolean)
  const neighborhood = clean(item.bairro ?? neighborhoodIn(item.endereco, known), 80)
  const digits = String(item.telefone ?? "").replace(/\D/g, "")
  const phone = !person && digits.length >= 8 && digits.length <= 13 ? digits : null
  const childcare = kind === "school" && item.creche === true
  const words = [
    name,
    item.tipo,
    ...specialties,
    neighborhood,
    ...(kind === "school"
      ? ["escola colegio", item.rede, ...(item.etapas ?? []), childcare && "creche"]
      : ["saude", item.atendeSus && "sus"]),
  ]
  return {
    source_key: item.id,
    kind,
    name,
    service_type: item.tipo,
    specialties,
    neighborhood,
    phone,
    has_childcare: childcare,
    source,
    source_date: item.data,
    search_text: normalize(words.filter(Boolean).join(" ")).slice(0, 4000),
  }
}

export function prepareServices(dataset) {
  if (!Array.isArray(dataset?.saude) || !Array.isArray(dataset?.escolas))
    throw new Error("O arquivo deve ter as listas saude e escolas")
  const known = new Set(
    dataset.saude.filter((item) => item.bairroOficial && item.bairro).map((item) => item.bairro),
  )
  const rows = [
    ...dataset.saude.map((item) => toRow(item, "health", known)),
    ...dataset.escolas.map((item) => toRow(item, "school", known)),
  ]
  if (new Set(rows.map((row) => row.source_key)).size !== rows.length)
    throw new Error("Identificador de origem repetido")
  const count = (test) => rows.filter(test).length
  return {
    rows,
    summary: {
      saude: count((r) => r.kind === "health"),
      escolas: count((r) => r.kind === "school"),
      creches: count((r) => r.has_childcare),
      com_telefone: count((r) => r.phone),
      com_bairro: count((r) => r.neighborhood),
    },
  }
}

export async function importServices(config, rows) {
  for (let start = 0; start < rows.length; start += 500) {
    const response = await fetch(
      `${config.url}/rest/v1/local_services?on_conflict=locality_id,source_key`,
      {
        method: "POST",
        headers: {
          apikey: config.key,
          Authorization: `Bearer ${config.key}`,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(
          rows.slice(start, start + 500).map((row) => ({ ...row, locality_id: config.locality })),
        ),
      },
    )
    if (!response.ok) throw new Error(`Gravação falhou (HTTP ${response.status})`)
  }
  return { gravados: rows.length }
}

async function main() {
  const [mode, file, ...rest] = process.argv.slice(2)
  if (!["--dry-run", "--import"].includes(mode) || !file || rest.length)
    throw new Error("Uso: node scripts/seed-locais.mjs --dry-run|--import <arquivo.json>")
  const { rows, summary } = prepareServices(JSON.parse(await readFile(path.resolve(file), "utf8")))
  console.log(JSON.stringify(summary, null, 2))
  if (mode === "--dry-run") return
  const config = configuration()
  config.locality = await resolveLocality(config)
  console.log(JSON.stringify(await importServices(config, rows), null, 2))
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Operação interrompida: ${error.message}`)
    process.exitCode = 1
  })
}
