import assert from "node:assert/strict"
import { test } from "node:test"
import { cleanupPhotos, importProfiles } from "../../scripts/seed-negocios-manaus.mjs"

const record = {
  row: {
    nome_exibicao: "Negócio Exemplo",
    descricao_servico: "Serviço",
    instagram: "",
    link_cardapio_site: "",
    qtd_indicadores_unicos: 2,
  },
  phone: "+5592999999999",
  secondary: "+5592999999998",
  mapped: "alimentacao",
  photos: [],
  neighborhoods: [],
}
const config = {
  url: "https://example.invalid",
  key: "fake",
  locality: "00000000-0000-4000-8000-000000000001",
}

test("a carga usa a RPC e respeita conflitos e supressões", async () => {
  const oldFetch = globalThis.fetch
  const requests = []
  globalThis.fetch = async (url, init) => {
    requests.push({ url, init })
    return new Response(
      JSON.stringify(requests.length === 1 ? "00000000-0000-4000-8000-000000000002" : null),
    )
  }
  try {
    assert.deepEqual(await importProfiles(config, [record, record]), {
      processados: 1,
      ignorados: 1,
      fotos_anexadas: 0,
      fotos_pendentes_ou_ignoradas: 0,
    })
    assert.match(requests[0].url, /import_cold_start_provider$/)
    const body = JSON.parse(requests[0].init.body)
    assert.equal(body.p_phone, record.phone)
    assert.equal(body.p_secondary_phone, record.secondary)
    assert.equal(body.p_seed_referrals_count, 0)
    assert.equal(body.p_locality_id, config.locality)
  } finally {
    globalThis.fetch = oldFetch
  }
})

test("falha da RPC interrompe a carga sem revelar o corpo remoto", async () => {
  const oldFetch = globalThis.fetch
  globalThis.fetch = async () => new Response("dados privados", { status: 500 })
  try {
    await assert.rejects(importProfiles(config, [record]), /HTTP 500/)
  } finally {
    globalThis.fetch = oldFetch
  }
})

test("a limpeza não confirma exclusão antes do Storage aceitar", async () => {
  const oldFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init })
    if (url.endsWith("list_abandoned_cold_start_photos")) return new Response("[]")
    if (url.endsWith("list_cold_start_photo_deletions"))
      return new Response(
        JSON.stringify([
          { id: "00000000-0000-4000-8000-000000000001", photo_path: "example.webp" },
        ]),
      )
    if (init.method === "DELETE") return new Response("failure", { status: 500 })
    throw new Error("confirmação indevida")
  }
  try {
    await assert.rejects(cleanupPhotos(config), /HTTP 500/)
    assert.equal(
      calls.some(({ url }) => url.endsWith("ack_cold_start_photo_deletion")),
      false,
    )
  } finally {
    globalThis.fetch = oldFetch
  }
})

import { mkdtemp, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { prepare, resolveLocality } from "../../scripts/seed-negocios-manaus.mjs"

test("classifica categorias e bairros e normaliza telefones", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "seed-test-"))
  const mappings = [
    ["gas_e_agua", "", "alimentacao"],
    ["climatizacao_refrigeracao", "", "assistencia_tecnica"],
    ["auto_mecanica_transporte", "Mecânica e estética automotiva", "automotivo"],
    ["auto_mecanica_transporte", "Fretes e mudanças", "mudanca_e_transporte"],
    ["auto_mecanica_transporte", "Transporte e locação", "mudanca_e_transporte"],
    ["saude_beleza", "Saúde e bem-estar", "saude_e_bem_estar"],
    ["saude_beleza", "Beleza e estética", "beleza"],
    ["outros_revisar", "", "assistencia_tecnica", "Dio Telecom"],
    ["outros_revisar", "", "casa_e_reformas", "Authêntica Móveis"],
  ]
  const rows = mappings.map(([categoria, subcategoria, , name], i) => ({
    categoria,
    subcategoria,
    nome_exibicao: name || "Negócio Exemplo",
    origem: "divulgacao_direta",
    telefone_normalizado: i === 0 ? "+5508001234567" : `929999999${String(i).padStart(2, "0")}`,
    telefones_secundarios: i === 0 ? ["+5592999999999"] : [],
    fotos_locais: [],
    qtd_fotos_aprovadas: 0,
    descricao_servico: "",
    qtd_indicadores_unicos: 0,
    bairro_referencia: i === 0 ? "Vila Ajuricaba" : "Desconhecido",
  }))
  try {
    const file = path.join(dir, "fixture.json")
    await writeFile(file, JSON.stringify(rows))
    const { records } = await prepare(file)
    assert.deepEqual(
      records.map((r) => r.mapped),
      mappings.map((r) => r[2]),
    )
    assert.equal(records[0].phone, "+558001234567")
    assert.equal(records[0].secondary, "+5592999999999")
    assert.deepEqual(records[0].neighborhoods, ["São Lázaro"])
    assert.deepEqual(records[1].neighborhoods, [])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("consulta Manaus e recusa resultado ausente", async () => {
  const oldFetch = globalThis.fetch
  try {
    globalThis.fetch = async (url) => {
      assert.match(url, /localities\?select=id&slug=eq\.manaus-am/)
      return new Response(JSON.stringify([{ id: config.locality }]))
    }
    assert.equal(await resolveLocality(config), config.locality)
    globalThis.fetch = async () => new Response("[]")
    await assert.rejects(resolveLocality(config), /não encontrada/)
  } finally {
    globalThis.fetch = oldFetch
  }
})

test("reserva, envia e finaliza foto na ordem", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "seed-photo-"))
  const file = path.join(dir, "foto.webp")
  await writeFile(file, "fixture")
  const oldFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init })
    if (url.endsWith("import_cold_start_provider"))
      return new Response(JSON.stringify("00000000-0000-4000-8000-000000000002"))
    if (url.endsWith("reserve_cold_start_provider_photo"))
      return new Response(JSON.stringify("00000000-0000-4000-8000-000000000003"))
    if (url.includes("/storage/v1/object/")) return new Response("{}")
    if (url.endsWith("finalize_cold_start_provider_photo")) return new Response("true")
    throw new Error("requisição inesperada")
  }
  try {
    const result = await importProfiles(config, [{ ...record, photos: [file] }])
    assert.equal(result.fotos_anexadas, 1)
    assert.deepEqual(
      calls.map((c) =>
        c.url
          .split("/")
          .at(-1)
          .replace(/\.webp$/, ".webp"),
      ),
      [
        "import_cold_start_provider",
        "reserve_cold_start_provider_photo",
        calls[2].url.split("/").at(-1),
        "finalize_cold_start_provider_photo",
      ],
    )
    assert.equal(
      JSON.parse(calls[1].init.body).p_photo_path,
      calls[2].url.split("/provider-photos/")[1],
    )
    assert.equal(
      JSON.parse(calls[3].init.body).p_reservation_id,
      "00000000-0000-4000-8000-000000000003",
    )
  } finally {
    globalThis.fetch = oldFetch
    await rm(dir, { recursive: true, force: true })
  }
})
test("bloqueia contatos compartilhados e restringe o envelope privado à prévia", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "seed-test-"))
  const file = path.join(dir, "casos.json")
  const row = {
    ...record.row,
    telefone_normalizado: record.phone,
    categoria: "gas_e_agua",
    origem: "ambos",
    fotos_locais: [],
    qtd_fotos_aprovadas: 0,
    qtd_indicadores_unicos: 0,
  }
  try {
    await writeFile(
      file,
      JSON.stringify([
        row,
        { ...row, telefone_normalizado: record.secondary, telefones_secundarios: [record.phone] },
      ]),
    )
    await assert.rejects(prepare(file), /compartilhado/)
    for (const telefone_normalizado of ["00000000000", "erro92999999999"]) {
      await writeFile(file, JSON.stringify([{ ...row, telefone_normalizado }]))
      await assert.rejects(prepare(file), /inválido/)
    }
    await writeFile(
      file,
      JSON.stringify({
        versao: "3.2",
        cidade_catalogo: "Manaus",
        importavel: false,
        registros: [{ estado: "candidata", registro: row }],
      }),
    )
    await assert.rejects(prepare(file), /lista de negócios/)
    assert.equal((await prepare(file, { preview: true })).records.length, 1)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("o arquivo da vila liga pelo telefone, troca o texto público e recusa o que sobra", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "seed-vila-"))
  const row = (i, nome_exibicao, descricao_servico = "") => ({
    categoria: "gas_e_agua",
    subcategoria: "",
    nome_exibicao,
    origem: "divulgacao_direta",
    telefone_normalizado: `9299999990${i}`,
    fotos_locais: [],
    qtd_fotos_aprovadas: 0,
    descricao_servico,
    qtd_indicadores_unicos: 0,
    bairro_referencia: null,
  })
  const file = path.join(dir, "carga.json")
  const villagePath = path.join(dir, "vila.json")
  const run = async (negocios) => {
    await writeFile(villagePath, JSON.stringify({ vila: "Vila Exemplo", negocios }))
    return prepare(file, { villagePath })
  }
  const mark = (i, extra) => ({ telefone_normalizado: `+55 92 99999-990${i}`, ...extra })
  try {
    await writeFile(
      file,
      JSON.stringify([
        row(1, "Exemplo Um", "Bolos. Local: Vila Militar Exemplo."),
        row(2, "Exemplo Dois"),
        row(3, "Exemplo Três"),
      ]),
    )
    const one = mark(1, { vinculo: "mora", descricao_servico: "Bolos." })
    const { summary, records } = await run([one, mark(2, { vinculo: "entrega" })])
    assert.deepEqual(summary.vila, { mora: 1, entrega: 1, textos_trocados: 1 })
    assert.deepEqual(records[0].village, { name: "Vila Exemplo", relation: "lives" })
    assert.equal(records[0].row.descricao_servico, "Bolos.")
    assert.deepEqual(records[1].village, { name: "Vila Exemplo", relation: "delivers" })
    assert.equal(records[2].village, undefined)

    await assert.rejects(run([mark(1, { vinculo: "mora" })]), /ainda cita a vila/)
    await assert.rejects(run([one, mark(9, { vinculo: "mora" })]), /não está na carga/)
    await assert.rejects(run([one, one]), /repetido/)
    await assert.rejects(run([{ ...one, vinculo: "outro" }]), /Vínculo/)

    // Sem o arquivo da vila, a carga é a de sempre.
    const plain = await prepare(file)
    assert.equal("vila" in plain.summary, false)
    assert.equal(plain.records[0].village, undefined)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("a marca da vila vai para a tabela própria, nunca para a ficha", async () => {
  const oldFetch = globalThis.fetch
  const id = "00000000-0000-4000-8000-000000000002"
  const requests = []
  globalThis.fetch = async (url, init) => {
    requests.push({ url, init })
    if (url.includes("/provider_village_marks")) return new Response(null, { status: 201 })
    return new Response(JSON.stringify(requests.length === 1 ? id : null))
  }
  try {
    const village = { name: "Vila Exemplo", relation: "lives" }
    const marked = { ...record, village }
    const totals = await importProfiles(config, [marked, marked])
    assert.equal(totals.marcas_da_vila, 1)
    assert.equal(requests.length, 3)
    assert.doesNotMatch(requests[0].init.body, /Vila/)
    assert.deepEqual(JSON.parse(requests[1].init.body), {
      provider_id: id,
      locality_id: config.locality,
      village: "Vila Exemplo",
      relation: "lives",
    })
  } finally {
    globalThis.fetch = oldFetch
  }
})
