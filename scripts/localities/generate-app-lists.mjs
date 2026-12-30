#!/usr/bin/env node
// Listas de cidades e bairros que a entrada do app abre sob demanda, antes da conta.
//
// Fonte: as cargas já aplicadas do IBGE (municípios e bairros do Censo 2022) e a
// dos bairros do protótipo. São dados públicos de referência; indo no app, a busca
// não exige leitura anônima nova no banco. Rode de novo quando uma carga nova entrar:
//
//   node scripts/localities/generate-app-lists.mjs

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const MIGRATIONS = "supabase/migrations"
const DESTINO = "apps/app/src/entrada/dados"
const ler = (nome) => readFileSync(join(MIGRATIONS, nome), "utf8")
const TEXTO = "'((?:[^']|'')*)'"
const campos = (sql, padrao) =>
  [...sql.matchAll(padrao)].map((achado) => achado.slice(1).map((t) => t.replaceAll("''", "'")))
const ordenar = (nomes) => [...nomes].sort((a, b) => a.localeCompare(b, "pt-BR"))

// slug, nome, UF, país, código IBGE
const cidades = campos(
  ler("20260817022707_locality_catalog_data.sql"),
  new RegExp(`\\(${TEXTO}, ${TEXTO}, '([A-Z]{2})', 'BR', '(\\d{7})'\\)`, "g"),
).map(([, nome, uf, ibge]) => ({ nome, uf, ibge }))
const porIbge = new Map(cidades.map((cidade) => [cidade.ibge, cidade]))
const porNome = new Map(cidades.map((cidade) => [`${cidade.nome}/${cidade.uf}`, cidade]))

const nomesPorUf = {}
for (const { nome, uf } of cidades) {
  nomesPorUf[uf] ??= new Set()
  nomesPorUf[uf].add(nome)
}

// O mesmo lugar com o nome curto que a carga do protótipo já tem.
const REPETIDOS = new Set(["1302603/Parque 10 de Novembro", "1302603/Dom Pedro I"])
const bairros = new Map()
const somar = (cidade, bairro) => {
  if (cidade === undefined || REPETIDOS.has(`${cidade.ibge}/${bairro}`)) return
  if (!bairros.has(cidade.ibge)) bairros.set(cidade.ibge, new Set())
  bairros.get(cidade.ibge).add(bairro)
}
for (const [nome, uf, bairro] of campos(
  ler("20261022120100_neighborhood_catalog_data.sql"),
  new RegExp(`\\(${TEXTO}, '([A-Z]{2})', ${TEXTO}, ${TEXTO}, -?\\d`, "g"),
))
  somar(porNome.get(`${nome}/${uf}`), bairro)
for (const [ibge, bairro] of campos(
  ler("20261107140757_ibge_bairros_censo_2022.sql"),
  new RegExp(`\\('(\\d{7})', ${TEXTO}, -?\\d`, "g"),
))
  somar(porIbge.get(ibge), bairro)

const gravar = (arquivo, dados) =>
  writeFileSync(join(DESTINO, arquivo), `${JSON.stringify(dados, null, 2)}\n`)

rmSync(DESTINO, { recursive: true, force: true })
mkdirSync(join(DESTINO, "bairros"), { recursive: true })
const ufs = Object.keys(nomesPorUf).sort()
gravar("cidades.json", Object.fromEntries(ufs.map((uf) => [uf, ordenar(nomesPorUf[uf]).join("|")])))
for (const uf of ufs) {
  const daUf = [...bairros].filter(([ibge]) => porIbge.get(ibge).uf === uf).sort()
  gravar(
    `bairros/${uf}.json`,
    Object.fromEntries(daUf.map(([ibge, nomes]) => [ibge, ordenar(nomes).join("|")])),
  )
}
console.log(`${cidades.length} cidades; bairros de ${bairros.size} municípios`)
