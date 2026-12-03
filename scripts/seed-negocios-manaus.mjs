#!/usr/bin/env node
// Prévia local da carga. Não escreva o JSON ou as fotos no repositório.
import { readFile, realpath, stat } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const categories = {
  alimentacao_delivery: "alimentacao",
  artigos_militares_costura: "casa_e_reformas",
  assistencia_tecnica_ti: "assistencia_tecnica",
  auto_mecanica_transporte: "automotivo",
  climatizacao_refrigeracao: "casa_e_reformas",
  diaristas_faxina: "casa_e_reformas",
  educacao_esporte: "educacao_e_aulas",
  farmacias: "saude_e_bem_estar",
  gas_e_agua: "casa_e_reformas",
  grafica_papelaria_festas: "eventos_e_festas",
  imobiliarias_corretores: "imoveis",
  lavanderia: "casa_e_reformas",
  manutencao_reformas: "casa_e_reformas",
  outros_revisar: null,
  pet_veterinaria: "pets",
  saude_beleza: "saude_e_bem_estar",
  utilidade_publica_vila: "documentacao_e_financas",
}
const neighborhoods = new Set([
  "Betânia", "Cidade Nova", "Crespo", "Distrito Industrial", "Educandos", "Flores",
  "Petrópolis", "São Lázaro",
])

export async function prepare(datasetPath) {
  let dataset
  try { dataset = JSON.parse(await readFile(datasetPath, "utf8")) } catch { throw new Error("Falha ao ler JSON da carga") }
  if (!Array.isArray(dataset)) throw new Error("O arquivo deve conter uma lista de negócios")
  const base = await realpath(path.dirname(datasetPath))
  const summary = { total: dataset.length, divulgacao_direta: 0, indicacao_terceiro: 0, categoria_revisao: 0, elegiveis: 0, fotos: 0, bairros_civis: 0, categorias_origem: {}, categorias_destino: {} }
  const seen = new Set()
  const records = []
  for (const row of dataset) {
    if (!Object.hasOwn(categories, row.categoria)) throw new Error("Categoria de origem desconhecida")
    summary.categorias_origem[row.categoria] = (summary.categorias_origem[row.categoria] ?? 0) + 1
    if (!["divulgacao_direta", "ambos", "indicacao_morador"].includes(row.origem)) throw new Error("Origem desconhecida")
    if (row.origem === "indicacao_morador") summary.indicacao_terceiro++
    else summary.divulgacao_direta++
    const mapped = row.categoria === "outros_revisar"
      ? ({ "Dio Telecom": "assistencia_tecnica", "Authêntica Móveis": "casa_e_reformas" })[row.nome_exibicao]
      : categories[row.categoria]
    if (!mapped) { summary.categoria_revisao++; continue }
    const phone = String(row.telefone_normalizado ?? "").replace(/\D/g, "")
    if (!/^\d{10,11}$/.test(phone)) throw new Error("Telefone comercial inválido")
    if (seen.has(phone)) throw new Error("Telefone comercial duplicado na carga")
    seen.add(phone)
    if (typeof row.nome_exibicao !== "string" || row.nome_exibicao.trim().length < 2 || row.nome_exibicao.trim().length > 80) throw new Error("Nome de negócio inválido")
    if (!Array.isArray(row.fotos_locais) || row.fotos_locais.length !== row.qtd_fotos_aprovadas) throw new Error("Lista de fotos inconsistente")
    const photos = []
    for (const photo of row.fotos_locais) {
      if (typeof photo !== "string" || !/^midias_aprovadas\/\d+\/\d+\.webp$/.test(photo)) throw new Error("Caminho de foto inválido")
      const resolved = await realpath(path.join(base, photo))
      if (!resolved.startsWith(`${base}${path.sep}`) || !(await stat(resolved)).isFile()) throw new Error("Foto fora da pasta da carga")
      const bytes = await readFile(resolved)
      if (bytes.length < 12 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") throw new Error("Foto não é WebP")
      photos.push(resolved)
      summary.fotos++
    }
    records.push({ row, phone: `+55${phone}`, mapped, photos, neighborhoods: neighborhoods.has(row.bairro_referencia) ? [row.bairro_referencia] : [] })
    summary.elegiveis++
    summary.categorias_destino[mapped] = (summary.categorias_destino[mapped] ?? 0) + 1
    if (neighborhoods.has(row.bairro_referencia)) summary.bairros_civis++
  }
  return { summary, records }
}

async function main() {
  const args = process.argv.slice(2)
  if (args.length !== 2 || !["--dry-run", "--import"].includes(args[0])) {
    throw new Error("Uso: node scripts/seed-negocios-manaus.mjs --dry-run|--import <arquivo.json>")
  }
  const { summary } = await prepare(path.resolve(args[1]))
  if (summary.categoria_revisao) throw new Error("Categoria pendente de revisão")
  if (args[0] === "--dry-run") { console.log(JSON.stringify(summary, null, 2)); return }
  throw new Error("Importação bloqueada até estar disponível a RPC segura de anexos e retomada")

}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(`Operação interrompida: ${error.code ? "falha de leitura de arquivo" : error.message}`); process.exitCode = 1 })
}
