#!/usr/bin/env node
// Carga das perguntas com "Resumo do Bivaque". O JSON entra por caminho em
// argumento. A conta autora já precisa existir (criar conta é ato do dono).
// Rodar de novo atualiza o resumo; a pergunta é reconhecida por autor e título.
import { readFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { configuration, resolveLocality } from "./seed-negocios-manaus.mjs"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CATEGORIES = [
  "servicos_locais",
  "saude_bem_estar",
  "educacao",
  "esporte_lazer",
  "alimentacao",
  "transporte",
  "moradia",
  "outros",
]
// Categorias de Negócios no banco, não as do arquivo da carga de negócios.
const BUSINESS_CATEGORIES = [
  "alimentacao",
  "casa_e_reformas",
  "assistencia_tecnica",
  "mudanca_e_transporte",
  "imoveis",
  "documentacao_e_financas",
  "saude_e_bem_estar",
  "beleza",
  "educacao_e_aulas",
  "automotivo",
  "eventos_e_festas",
  "pets",
]
// Mesmas palavras que o banco recusa no título da pergunta.
const COMMERCIAL =
  /(?<![\p{L}\p{N}_])(pag[ao]|pagamento|compr[aeo]|venda|an[uú]ncio|patroc[ií]n|pre[cç]o|promo[cç][aã]o|desconto|oferta|contrat|plano|assinatura|mensalidade)(?![\p{L}\p{N}_])/iu

const text = (value, min, max, field) => {
  const clean = typeof value === "string" ? value.trim() : ""
  if (clean.length < min || clean.length > max) throw new Error(`${field} fora do tamanho`)
  return clean
}

export function prepareQuestions(dataset) {
  if (!Array.isArray(dataset) || !dataset.length) throw new Error("Lista de perguntas vazia")
  const rows = dataset.map((item) => {
    const title = text(item.titulo, 3, 200, "Título")
    if (COMMERCIAL.test(title)) throw new Error("Título com termo comercial")
    if (!CATEGORIES.includes(item.categoria)) throw new Error("Categoria desconhecida")
    const source = item.fonte ?? null
    if (source && !String(source.url ?? "").startsWith("https://"))
      throw new Error("Fonte sem endereço https")
    const business = item.negocios ?? null
    if (business && !BUSINESS_CATEGORIES.includes(business.categoria))
      throw new Error("Categoria de Negócios desconhecida")
    return {
      question: { title, body: "", category: item.categoria },
      summary: {
        body: text(item.resumo, 10, 2000, "Resumo"),
        source_name: source ? text(source.nome, 2, 80, "Nome da fonte") : null,
        source_url: source ? text(source.url, 9, 300, "Endereço da fonte") : null,
        business_category: business ? text(business.categoria, 3, 60, "Categoria") : null,
        business_term: business?.termo ? text(business.termo, 3, 40, "Termo") : null,
      },
    }
  })
  if (new Set(rows.map((r) => r.question.title)).size !== rows.length)
    throw new Error("Título repetido")
  return rows
}

export async function importQuestions(config, rows) {
  const headers = {
    apikey: config.key,
    Authorization: `Bearer ${config.key}`,
    "Content-Type": "application/json",
  }
  const call = async (query, init) => {
    const response = await fetch(`${config.url}/rest/v1/${query}`, {
      ...init,
      headers: { ...headers, ...init?.headers },
    })
    if (!response.ok) throw new Error(`Gravação falhou (HTTP ${response.status})`)
    return init?.headers?.Prefer?.includes("return=minimal") ? null : response.json()
  }
  let created = 0
  for (const { question, summary } of rows) {
    const found = await call(
      `recommendation_requests?select=id&author_id=eq.${config.author}&title=eq.${encodeURIComponent(question.title)}`,
    )
    let id = found[0]?.id
    if (!id) {
      const [inserted] = await call("recommendation_requests?select=id", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          ...question,
          author_id: config.author,
          locality_id: config.locality,
        }),
      })
      id = inserted.id
      created += 1
    }
    await call("question_summaries?on_conflict=request_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ ...summary, request_id: id }),
    })
  }
  return { criadas: created, resumos: rows.length }
}

async function main() {
  const [mode, file, author, ...rest] = process.argv.slice(2)
  const importing = mode === "--import"
  if (!["--dry-run", "--import"].includes(mode) || !file || rest.length || (importing && !author))
    throw new Error(
      "Uso: node scripts/seed-perguntas.mjs --dry-run <arquivo.json> | --import <arquivo.json> <id-da-conta-autora>",
    )
  const rows = prepareQuestions(JSON.parse(await readFile(path.resolve(file), "utf8")))
  console.log(JSON.stringify({ perguntas: rows.length }, null, 2))
  if (!importing) return
  if (!UUID.test(author)) throw new Error("Identificador da conta autora inválido")
  const config = configuration()
  config.author = author
  config.locality = await resolveLocality(config)
  console.log(JSON.stringify(await importQuestions(config, rows), null, 2))
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Operação interrompida: ${error.message}`)
    process.exitCode = 1
  })
}
