#!/usr/bin/env node
// Carga de saúde e escolas. O JSON entra por caminho em argumento, nunca pelo
// repositório. Pode rodar de novo: a chave de origem atualiza em vez de duplicar.
// O endereço entra (decisão 0004), menos onde `showsAddress` diz que não. Entra sem
// telefone o lugar de pessoa física, o que divide o número com um deles e o
// consultório com celular (pode ser pessoal).
import { readFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { REVIEWED_ESTABLISHMENTS } from "./locais-estabelecimentos.mjs"
import { schoolType, specialtyLabels, spokenWords } from "./locais-rotulos.mjs"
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

// Único ponto que decide quem fica sem endereço: o que pode ser a casa de uma pessoa
// (decisão do dono, 30/12). Sai o marcado como pessoa física e, no particular, o nome que não seja
// claramente de estabelecimento (na dúvida, só o bairro). Escola, rede pública, hospital
// e farmácia mostram. Para mostrar todos, devolva sempre `true` e rode a carga de novo;
// as linhas já gravadas são preenchidas.
const ALWAYS_ESTABLISHMENT = /^(hospital|farm[aá]cia|escola)/i
const ESTABLISHMENT =
  /\b(cl[ií]nica|cl[ií]nic|instituto|centro|laborat[oó]rio|hospital|policl[ií]nica|funda[cç][aã]o)\b/i
const PERSON_TITLE = /\b(dr|dra|doutor|doutora)\b/i
export const showsAddress = (item) => {
  if (item.pessoaFisica === true) return false
  if (item.rede === "pública" || ALWAYS_ESTABLISHMENT.test(item.tipo)) return true
  if (item.id.startsWith("inep-") || REVIEWED_ESTABLISHMENTS.has(item.id)) return true
  return ESTABLISHMENT.test(item.nome) && !PERSON_TITLE.test(item.nome)
}

const LOWER = new Set("da de do das dos e em na no para com a o".split(" "))
const titleCase = (text) =>
  text
    .split(/\s+/)
    .map((word, i) => {
      if (/^(?:ii|iii|iv|vi|vii|viii|ix|xi|xii|xiii|xiv|xv)$/i.test(word)) return word.toUpperCase()
      if (i && LOWER.has(word.toLowerCase())) return word.toLowerCase()
      return word.slice(0, 1).toUpperCase() + word.slice(1).toLowerCase()
    })
    .join(" ")

// Rua e número, sem CEP, "s/n" nem o bairro que o INEP repete no fim: a tela já mostra
// o bairro. Ele só sai depois de número, "S/N" ou ponto, para não cortar nome de rua.
function streetOf(address, neighborhood) {
  let text = String(address ?? "").split(/\.?\s*\d{5}-?\d{3}/)[0]
  const tail = neighborhood ? words_of(neighborhood).trim().split(" ") : []
  while (tail.length) {
    const words = text.trim().split(/\s+/)
    const before = words.slice(0, -tail.length)
    const same = words_of(words.slice(-tail.length).join(" ")).trim() === tail.join(" ")
    if (!same || !/(?:\d\w*|s\/?n|\.)$/i.test(before.at(-1) ?? "")) break
    text = before.join(" ")
  }
  const street = titleCase(
    text.replace(/[\s,]*\bs\/?n\b[\s.,]*/gi, ", ").replace(/^[\s.,]+|[\s.,]+$/g, ""),
  )
  return street.length < 2 ? null : clean(street, 200)
}

const digitsOf = (item) => String(item.telefone ?? "").replace(/\D/g, "")

const personalMobile = (item, digits) =>
  item.tipo === "Consultório" && /^\d{2}(?:[6-9]\d{7}|9\d{8})$/.test(digits)

function toRow(item, kind, known, personPhones) {
  const name = clean(item.nome, 120)
  const source = clean(item.fonte, 160)
  if (!name || name.length < 2 || !source || !/^\d{4}-\d{2}-\d{2}$/.test(item.data ?? ""))
    throw new Error("Registro sem nome, fonte ou data")
  if (!/^(cnes|inep)-\d+$/.test(item.id ?? "")) throw new Error("Identificador de origem inválido")
  const person = item.pessoaFisica === true
  const school = kind === "school"
  const raw = (item.especialidades ?? []).map((s) => String(s).trim()).filter(Boolean)
  const childcare = school && item.creche === true
  const type = school ? schoolType(item.rede) : item.tipo
  const specialties = school
    ? [
        childcare && "Creche",
        item.preEscola === true && "Pré-escola",
        ...(item.etapas ?? []),
      ].filter(Boolean)
    : specialtyLabels(raw)
  const sus = !school && item.atendeSus === true
  const isPublic = school
    ? ["municipal", "estadual", "federal"].includes(item.rede)
    : sus || item.rede === "pública"
  const neighborhood = clean(item.bairro ?? neighborhoodIn(item.endereco, known), 80)
  const digits = digitsOf(item)
  const hidden = person || personPhones.has(digits) || personalMobile(item, digits)
  const phone = !hidden && digits.length >= 8 && digits.length <= 13 ? digits : null
  // O que o lugar faz, em palavras de busca: vale mais do que o nome na ordem.
  const offer = [
    type,
    ...specialties,
    ...raw,
    ...spokenWords([type, ...specialties]),
    school ? "escola colegio" : "saude",
    sus && "sus",
    isPublic ? "publico" : "particular",
  ]
  const joined = (list) => normalize(list.filter(Boolean).join(" ")).slice(0, 4000)
  return {
    source_key: item.id,
    kind,
    name,
    service_type: type,
    specialties,
    neighborhood,
    address: showsAddress(item) ? streetOf(item.endereco, neighborhood) : null,
    phone,
    has_childcare: childcare,
    takes_sus: sus,
    is_public: isPublic,
    source,
    source_date: item.data,
    offer_text: joined(offer),
    search_text: joined([name, neighborhood, ...offer]),
  }
}

export function prepareServices(dataset) {
  if (!Array.isArray(dataset?.saude) || !Array.isArray(dataset?.escolas))
    throw new Error("O arquivo deve ter as listas saude e escolas")
  const known = new Set(
    dataset.saude.filter((item) => item.bairroOficial && item.bairro).map((item) => item.bairro),
  )
  const personPhones = new Set(
    dataset.saude
      .filter((item) => item.pessoaFisica === true)
      .map(digitsOf)
      .filter(Boolean),
  )
  const rows = [
    ...dataset.saude.map((item) => toRow(item, "health", known, personPhones)),
    ...dataset.escolas.map((item) => toRow(item, "school", known, personPhones)),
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
      com_endereco: count((r) => r.address),
      saude_so_com_bairro: dataset.saude.filter((item) => !showsAddress(item)).length,
    },
  }
}

export async function importServices(config, rows) {
  if (!rows.length) throw new Error("Carga vazia")
  const loadedAt = new Date().toISOString()
  const auth = { apikey: config.key, Authorization: `Bearer ${config.key}` }
  for (let start = 0; start < rows.length; start += 500) {
    const response = await fetch(
      `${config.url}/rest/v1/local_services?on_conflict=locality_id,source_key`,
      {
        method: "POST",
        headers: {
          ...auth,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(
          rows
            .slice(start, start + 500)
            .map((row) => ({ ...row, locality_id: config.locality, loaded_at: loadedAt })),
        ),
      },
    )
    if (!response.ok) throw new Error(`Gravação falhou (HTTP ${response.status})`)
  }
  // Só depois de tudo gravado: quem saiu das bases sai da busca.
  const stale = await fetch(
    `${config.url}/rest/v1/local_services?locality_id=eq.${config.locality}&loaded_at=lt.${loadedAt}`,
    { method: "DELETE", headers: { ...auth, Prefer: "return=minimal" } },
  )
  if (!stale.ok) throw new Error(`Limpeza falhou (HTTP ${stale.status})`)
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
