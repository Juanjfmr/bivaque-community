#!/usr/bin/env node
// Carga local: o JSON e as fotos entram por caminho em argumento, nunca pelo
// repositório. Nada de telefone ou nome real é impresso.
import { randomUUID } from "node:crypto"
import { readFile, realpath, stat } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const categories = {
  alimentacao_delivery: "alimentacao",
  artigos_militares_costura: "casa_e_reformas",
  assistencia_tecnica_ti: "assistencia_tecnica",
  auto_mecanica_transporte: "automotivo",
  climatizacao_refrigeracao: "assistencia_tecnica",
  diaristas_faxina: "casa_e_reformas",
  educacao_esporte: "educacao_e_aulas",
  farmacias: "saude_e_bem_estar",
  gas_e_agua: "alimentacao",
  grafica_papelaria_festas: "eventos_e_festas",
  imobiliarias_corretores: "imoveis",
  lavanderia: "casa_e_reformas",
  manutencao_reformas: "casa_e_reformas",
  outros_revisar: null,
  pet_veterinaria: "pets",
  saude_beleza: "saude_e_bem_estar",
  utilidade_publica_vila: "documentacao_e_financas",
}
// Bairros oficiais de Manaus aceitos na carga; o resto entra sem bairro.
const neighborhoods = new Set([
  "Adrianópolis",
  "Aleixo",
  "Alvorada",
  "Betânia",
  "Cachoeirinha",
  "Centro",
  "Chapada",
  "Cidade Nova",
  "Cidade de Deus",
  "Colônia Oliveira Machado",
  "Colônia Santo Antônio",
  "Colônia Terra Nova",
  "Compensa",
  "Coroado",
  "Crespo",
  "Distrito Industrial",
  "Educandos",
  "Flores",
  "Japiim",
  "Jorge Teixeira",
  "Lírio do Vale",
  "Monte das Oliveiras",
  "Morro da Liberdade",
  "Novo Aleixo",
  "Parque 10",
  "Petrópolis",
  "Planalto",
  "Praça 14 de Janeiro",
  "Raiz",
  "Redenção",
  "Santa Luzia",
  "Santo Agostinho",
  "São Francisco",
  "São Geraldo",
  "São Jorge",
  "São José Operário",
  "São Lázaro",
  "Tarumã-Açu",
  "Zumbi dos Palmares",
])

function category(row) {
  if (row.categoria === "auto_mecanica_transporte")
    return {
      "Mecânica e estética automotiva": "automotivo",
      "Fretes e mudanças": "mudanca_e_transporte",
      "Transporte e locação": "mudanca_e_transporte",
    }[row.subcategoria]
  if (row.categoria === "saude_beleza")
    return { "Saúde e bem-estar": "saude_e_bem_estar", "Beleza e estética": "beleza" }[
      row.subcategoria
    ]
  if (row.categoria === "outros_revisar")
    return { "Dio Telecom": "assistencia_tecnica", "Authêntica Móveis": "casa_e_reformas" }[
      row.nome_exibicao
    ]
  return categories[row.categoria]
}

function canonicalPhone(phone) {
  if (typeof phone !== "string" || !/^[\d\s()+.-]+$/.test(phone))
    throw new Error("Telefone comercial inválido")
  const digits = phone.replace(/\D/g, "")
  const withoutCountry =
    digits.startsWith("55") && (digits.length === 12 || digits.length === 13)
      ? digits.slice(2)
      : digits
  const national = withoutCountry.replace(/^0(?=\d{10,11}$)/, "")
  if (!/^(?:[1-9]{2}9\d{8}|[1-9]{2}[2-5]\d{7}|800\d{7})$/.test(national))
    throw new Error("Telefone comercial inválido")
  return `+55${national}`
}

// Quem mora na vila ou entrega nela vem de um arquivo à parte, ligado pelo mesmo
// telefone da carga. A marca vai para a tabela que só quem mora na vila lê (decisão
// 0005); por isso o texto público não pode dizer a mesma coisa, e o arquivo também
// troca ou anula o texto e o contato que citam a vila.
const VILLAGE_FIELDS = ["nome_exibicao", "descricao_servico", "instagram", "link_cardapio_site"]
// No @ e no link as palavras vêm coladas ("@bolosdavila"): ali vale o trecho, não a palavra.
const GLUED_FIELDS = new Set(["instagram", "link_cardapio_site"])

// "named": cita a vila militar, nunca passa. "generic": só diz "vila", que pode ser
// outro lugar ou sobrenome; não passa em quem tem vínculo e vai para revisão nos demais.
export function villageMention(value, { glued = false } = {}) {
  if (!value) return null
  let text = String(value)
  if (glued) {
    try {
      text = decodeURIComponent(text)
    } catch {
      // Link com % solto: confere como está.
    }
  }
  const words = text
    .normalize("NFKD")
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
  const compact = words.replaceAll(" ", "")
  if (/ajuricaba|vilas?militar/.test(compact)) return "named"
  return (glued ? /vila/.test(compact) : /\bvilas?\b/.test(words)) ? "generic" : null
}

async function readVillage(villagePath) {
  let file
  try {
    file = JSON.parse(await readFile(villagePath, "utf8"))
  } catch {
    throw new Error("Falha ao ler JSON da vila")
  }
  const name = typeof file?.vila === "string" ? file.vila.trim() : ""
  if (name.length < 2 || name.length > 80 || !Array.isArray(file.negocios))
    throw new Error("Arquivo da vila inválido")
  const entries = new Map()
  for (const { telefone_normalizado, vinculo = null, ...rest } of file.negocios) {
    if (![null, "mora", "entrega"].includes(vinculo)) throw new Error("Vínculo com a vila inválido")
    const phone = canonicalPhone(telefone_normalizado)
    if (entries.has(phone)) throw new Error("Telefone repetido no arquivo da vila")
    entries.set(phone, {
      relation: { mora: "lives", entrega: "delivers" }[vinculo] ?? null,
      text: Object.fromEntries(
        VILLAGE_FIELDS.filter((field) => rest[field] !== undefined).map((f) => [f, rest[f]]),
      ),
    })
  }
  return { name, entries }
}

export async function prepare(datasetPath, { preview = false, villagePath = null } = {}) {
  let dataset
  try {
    dataset = JSON.parse(await readFile(datasetPath, "utf8"))
  } catch {
    throw new Error("Falha ao ler JSON da carga")
  }
  if (
    preview &&
    dataset?.versao === "3.2" &&
    dataset.importavel === false &&
    dataset.cidade_catalogo === "Manaus" &&
    Array.isArray(dataset.registros)
  ) {
    dataset = dataset.registros.map(({ estado, registro }) => {
      if (estado !== "candidata" || registro?.qtd_indicadores_unicos !== 0)
        throw new Error("Candidata inválida")
      return registro
    })
  }
  if (!Array.isArray(dataset)) throw new Error("O arquivo deve conter uma lista de negócios")
  const base = await realpath(path.dirname(datasetPath))
  const summary = {
    total: dataset.length,
    divulgacao_direta: 0,
    indicacao_terceiro: 0,
    categoria_revisao: 0,
    elegiveis: 0,
    fotos: 0,
    fotos_bytes: 0,
    com_instagram: 0,
    com_link: 0,
    com_telefone_secundario: 0,
    bairros_civis: 0,
    sem_bairro: 0,
    pulados: { categoria_sem_destino: 0 },
    bairros: {},
    categorias_origem: {},
    categorias_destino: {},
  }
  const village = villagePath === null ? null : await readVillage(villagePath)
  if (village)
    summary.vila = {
      mora: 0,
      entrega: 0,
      sem_vinculo: 0,
      textos_trocados: 0,
      revisar: [],
    }
  const villageMatched = new Set()
  const contacts = new Set()
  const records = []
  for (const [index, original] of dataset.entries()) {
    const villageEntry = village?.entries.get(canonicalPhone(original.telefone_normalizado))
    const row = villageEntry ? { ...original, ...villageEntry.text } : original
    if (!Object.hasOwn(categories, row.categoria))
      throw new Error("Categoria de origem desconhecida")
    summary.categorias_origem[row.categoria] = (summary.categorias_origem[row.categoria] ?? 0) + 1
    if (!["divulgacao_direta", "ambos", "indicacao_morador"].includes(row.origem))
      throw new Error("Origem desconhecida")
    if (row.origem === "indicacao_morador") summary.indicacao_terceiro++
    else summary.divulgacao_direta++
    const mapped = category(row)
    if (!mapped) {
      summary.categoria_revisao++
      summary.pulados.categoria_sem_destino++
      continue
    }
    const phone = canonicalPhone(row.telefone_normalizado)
    if (
      typeof row.nome_exibicao !== "string" ||
      row.nome_exibicao.trim().length < 2 ||
      row.nome_exibicao.trim().length > 80
    )
      throw new Error("Nome de negócio inválido")
    if (!Array.isArray(row.fotos_locais) || row.fotos_locais.length !== row.qtd_fotos_aprovadas)
      throw new Error("Lista de fotos inconsistente")
    const photos = []
    for (const photo of row.fotos_locais) {
      if (typeof photo !== "string" || !/^midias_aprovadas\/\d+\/\d+\.webp$/.test(photo))
        throw new Error("Caminho de foto inválido")
      const resolved = await realpath(path.join(base, photo))
      if (!resolved.startsWith(`${base}${path.sep}`) || !(await stat(resolved)).isFile())
        throw new Error("Foto fora da pasta da carga")
      const bytes = await readFile(resolved)
      if (
        bytes.length < 12 ||
        bytes.toString("ascii", 0, 4) !== "RIFF" ||
        bytes.toString("ascii", 8, 12) !== "WEBP"
      )
        throw new Error("Foto não é WebP")
      photos.push(resolved)
      summary.fotos++
      summary.fotos_bytes += bytes.length
    }
    if (row.instagram && !/^@[a-zA-Z0-9._]{1,59}$/.test(row.instagram))
      throw new Error("Instagram inválido")
    if (
      row.link_cardapio_site &&
      (!/^https?:\/\//.test(row.link_cardapio_site) || row.link_cardapio_site.length > 300)
    )
      throw new Error("Link inválido")
    if (typeof row.descricao_servico !== "string" || row.descricao_servico.length > 800)
      throw new Error("Descrição inválida")
    if (!Number.isSafeInteger(row.qtd_indicadores_unicos) || row.qtd_indicadores_unicos < 0)
      throw new Error("Contagem de indicações inválida")
    const secondaryRaw = row.telefones_secundarios?.[0] ?? null
    if (row.telefones_secundarios != null && !Array.isArray(row.telefones_secundarios))
      throw new Error("Telefones secundários inválidos")
    const secondary = secondaryRaw === null ? null : canonicalPhone(secondaryRaw)
    if (row.telefones_secundarios?.length > 1) throw new Error("Há mais de um telefone secundário")
    for (const contact of [phone, secondary]) {
      if (!contact) continue
      if (contacts.has(contact)) throw new Error("Contato duplicado ou compartilhado na carga")
      contacts.add(contact)
    }
    const neighborhood =
      row.bairro_referencia === "Vila Ajuricaba" ? "São Lázaro" : row.bairro_referencia
    const name = row.nome_exibicao.trim()
    records.push({
      row: { ...row, nome_exibicao: name },
      phone,
      secondary,
      mapped,
      photos,
      neighborhoods: neighborhoods.has(neighborhood) ? [neighborhood] : [],
      // Sem vínculo, a relação nula manda apagar a marca que houver.
      ...(villageEntry ? { village: { name: village.name, relation: villageEntry.relation } } : {}),
    })
    // Só a posição e o campo saem na mensagem, nunca o texto.
    for (const campo of village ? VILLAGE_FIELDS : []) {
      const mention = villageMention(row[campo], {
        glued: GLUED_FIELDS.has(campo),
      })
      if (mention === "named" || (mention && villageEntry?.relation))
        throw new Error(`Negócio ${index + 1} da carga ainda cita a vila em ${campo}`)
      if (mention) summary.vila.revisar.push({ negocio: index + 1, campo })
    }
    if (villageEntry) {
      villageMatched.add(phone)
      if (villageEntry.relation === "lives") summary.vila.mora++
      if (villageEntry.relation === "delivers") summary.vila.entrega++
      if (!villageEntry.relation) summary.vila.sem_vinculo++
      if (Object.keys(villageEntry.text).length) summary.vila.textos_trocados++
    }
    summary.elegiveis++
    summary.categorias_destino[mapped] = (summary.categorias_destino[mapped] ?? 0) + 1
    if (row.instagram) summary.com_instagram++
    if (row.link_cardapio_site) summary.com_link++
    if (secondary !== null) summary.com_telefone_secundario++
    if (neighborhoods.has(neighborhood)) {
      summary.bairros_civis++
      summary.bairros[neighborhood] = (summary.bairros[neighborhood] ?? 0) + 1
    } else {
      summary.sem_bairro++
    }
  }
  if (village && villageMatched.size !== village.entries.size)
    throw new Error("Há negócio no arquivo da vila que não está na carga")
  return { summary, records }
}

export function configuration() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error("Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY")
  }
  const parsed = new URL(url)
  if (
    parsed.protocol !== "https:" &&
    !(parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname))
  )
    throw new Error("URL do Supabase inválida")
  if (
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    (parsed.pathname !== "/" && parsed.pathname !== "")
  )
    throw new Error("URL do Supabase inválida")
  return { url: parsed.origin, key }
}

export async function resolveLocality(config) {
  const response = await fetch(
    `${config.url}/rest/v1/localities?select=id&slug=eq.manaus-am&city_name=eq.Manaus&state_code=eq.AM&country_code=eq.BR`,
    {
      headers: { apikey: config.key, Authorization: `Bearer ${config.key}` },
    },
  )
  if (!response.ok) throw new Error(`Consulta de localidade falhou (HTTP ${response.status})`)
  const rows = await response.json()
  if (
    !Array.isArray(rows) ||
    rows.length !== 1 ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rows[0].id ?? "")
  )
    throw new Error("Localidade Manaus não encontrada ou ambígua")
  return rows[0].id
}

async function rpc(config, name, payload) {
  const response = await fetch(`${config.url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  })
  if (!response.ok) throw new Error(`RPC ${name} falhou (HTTP ${response.status})`)
  const body = await response.text()
  return body ? JSON.parse(body) : null
}

async function saveVillageMark(config, id, { name, relation }) {
  const response = await fetch(
    `${config.url}/rest/v1/provider_village_marks?on_conflict=provider_id`,
    {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        provider_id: id,
        locality_id: config.locality,
        village: name,
        relation,
      }),
    },
  )
  if (!response.ok) throw new Error(`Marca da vila falhou (HTTP ${response.status})`)
}

async function restRows(config, query, method = "GET") {
  const response = await fetch(`${config.url}/rest/v1/${query}`, {
    method,
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      ...(method === "DELETE" ? { Prefer: "return=representation" } : {}),
    },
  })
  const table = query.split("?")[0]
  if (!response.ok) throw new Error(`Consulta a ${table} falhou (HTTP ${response.status})`)
  const rows = await response.json()
  if (!Array.isArray(rows)) throw new Error(`Resposta inválida de ${table}`)
  return rows
}

// A RPC devolve a ficha que já existe sem trocar o texto, e o dono pode ter escrito
// outro: o que vale é o que está gravado, não o que a carga mandou.
async function storedTextMentionsVillage(config, id) {
  const rows = await restRows(
    config,
    `provider_profiles?select=display_name,bio,instagram_handle,external_url,neighborhoods_served&id=eq.${id}`,
  )
  if (rows.length !== 1) throw new Error("Ficha gravada não encontrada para conferir a vila")
  const [stored] = rows
  return (
    [stored.display_name, stored.bio].some((text) => villageMention(text)) ||
    [stored.instagram_handle, stored.external_url].some((text) =>
      villageMention(text, { glued: true }),
    ) ||
    // Há bairro civil com "Vila" no nome; aqui só a vila militar pelo nome conta.
    (stored.neighborhoods_served ?? []).some((text) => villageMention(text) === "named")
  )
}

// A RPC devolve nulo para ficha já assumida pelo dono; a retirada vale para ela também,
// então acha a ficha pelo telefone.
async function removeVillageMark(config, importedId, phone) {
  const ids = importedId
    ? [importedId]
    : (
        await restRows(
          config,
          `provider_profiles?select=id&is_deleted=is.false&contact_phone=eq.${encodeURIComponent(phone)}`,
        )
      ).map(({ id }) => id)
  let removed = 0
  for (const id of ids)
    removed += (
      await restRows(
        config,
        `provider_village_marks?provider_id=eq.${id}&select=provider_id`,
        "DELETE",
      )
    ).length
  return { found: ids.length > 0, removed }
}

export async function importProfiles(config, records) {
  const totals = {
    processados: 0,
    ignorados: 0,
    fotos_anexadas: 0,
    fotos_pendentes_ou_ignoradas: 0,
  }
  if (records.some(({ village }) => village))
    totals.vila = {
      marcadas: 0,
      pendentes: 0,
      retiradas: 0,
      sem_vinculo_sem_ficha: 0,
    }
  for (const { row, phone, secondary, mapped, photos, neighborhoods, village } of records) {
    const id = await rpc(config, "import_cold_start_provider", {
      p_phone: phone,
      p_secondary_phone: secondary ?? null,
      p_display_name: row.nome_exibicao.trim(),
      p_category: mapped,
      p_bio: row.descricao_servico.trim() || null,
      p_instagram_handle: row.instagram || null,
      p_external_url: row.link_cardapio_site || null,
      p_seed_referrals_count: 0,
      p_neighborhoods_served: neighborhoods,
      p_locality_id: config.locality,
    })
    if (id !== null && (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)))
      throw new Error("Resposta inválida da importação")
    if (village && !village.relation) {
      const { found, removed } = await removeVillageMark(config, id, phone)
      totals.vila.retiradas += removed
      if (!found) totals.vila.sem_vinculo_sem_ficha++
    }
    if (id === null) {
      totals.ignorados++
      continue
    }
    totals.processados++
    if (village?.relation) {
      if (await storedTextMentionsVillage(config, id)) totals.vila.pendentes++
      else {
        await saveVillageMark(config, id, village)
        totals.vila.marcadas++
      }
    }
    for (const [position, photo] of photos.entries()) {
      const photoPath = `${id}/cold-start/${randomUUID()}.webp`
      const reservation = await rpc(config, "reserve_cold_start_provider_photo", {
        p_provider_id: id,
        p_photo_path: photoPath,
        p_position: position,
      })
      if (reservation === null) {
        totals.fotos_pendentes_ou_ignoradas++
        continue
      }
      if (typeof reservation !== "string" || !/^[0-9a-f-]{36}$/i.test(reservation))
        throw new Error("Resposta inválida da reserva")
      const response = await fetch(`${config.url}/storage/v1/object/provider-photos/${photoPath}`, {
        method: "POST",
        headers: {
          apikey: config.key,
          Authorization: `Bearer ${config.key}`,
          "Content-Type": "image/webp",
          "x-upsert": "false",
        },
        body: await readFile(photo),
      })
      if (!response.ok)
        throw new Error(
          `Upload falhou (HTTP ${response.status}); reserva será limpa pelo processo de manutenção`,
        )
      const attached = await rpc(config, "finalize_cold_start_provider_photo", {
        p_reservation_id: reservation,
      })
      if (attached === true) totals.fotos_anexadas++
      else if (attached === false) totals.fotos_pendentes_ou_ignoradas++
      else throw new Error("Resposta inválida da finalização")
    }
  }
  return totals
}

async function deleteStoredPhoto(config, photoPath) {
  if (typeof photoPath !== "string" || !photoPath || photoPath.length > 500)
    throw new Error("Caminho de exclusão inválido")
  const response = await fetch(`${config.url}/storage/v1/object/provider-photos`, {
    method: "DELETE",
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prefixes: [photoPath] }),
  })
  if (!response.ok) throw new Error(`Exclusão de foto falhou (HTTP ${response.status})`)
}

export async function cleanupPhotos(config) {
  let after = null
  let abandoned = 0
  while (true) {
    const rows = await rpc(config, "list_abandoned_cold_start_photos", { p_after: after })
    if (!Array.isArray(rows) || rows.length > 100) throw new Error("Lista de reservas inválida")
    for (const row of rows) {
      if (typeof row.id !== "string" || (after !== null && row.id <= after))
        throw new Error("Paginação de reservas inválida")
      await deleteStoredPhoto(config, row.photo_path)
      after = row.id
      abandoned++
    }
    if (rows.length < 100) break
  }
  let removed = 0
  while (true) {
    const rows = await rpc(config, "list_cold_start_photo_deletions", {})
    if (!Array.isArray(rows) || rows.length > 100) throw new Error("Fila de exclusão inválida")
    for (const row of rows) {
      await deleteStoredPhoto(config, row.photo_path)
      await rpc(config, "ack_cold_start_photo_deletion", { p_id: row.id })
      removed++
    }
    if (rows.length < 100) break
  }
  return { reservas_verificadas: abandoned, exclusoes_confirmadas: removed }
}

async function main() {
  const args = process.argv.slice(2)
  if (args.length === 1 && args[0] === "--cleanup") {
    console.log(JSON.stringify(await cleanupPhotos(configuration()), null, 2))
    return
  }
  const withVillage = args.length === 4 && args[2] === "--vila" && args[3].trim() !== ""
  if (
    (args.length !== 2 && !withVillage) ||
    !["--dry-run", "--import"].includes(args[0]) ||
    !args[1].trim()
  ) {
    throw new Error(
      "Uso: node scripts/seed-negocios-manaus.mjs --dry-run <arquivo.json> [--vila <vila.json>] | --import <arquivo.json> [--vila <vila.json>] | --cleanup",
    )
  }
  const { summary, records } = await prepare(path.resolve(args[1]), {
    preview: args[0] === "--dry-run",
    villagePath: withVillage ? path.resolve(args[3]) : null,
  })
  // A prévia imprime o resumo ANTES de recusar categoria pendente: quem opera vê
  // o que foi pulado e por quê, e só então recebe o erro.
  if (args[0] === "--dry-run") console.log(JSON.stringify(summary, null, 2))
  if (summary.categoria_revisao) throw new Error("Categoria pendente de revisão")
  if (args[0] === "--dry-run") return
  const config = configuration()
  config.locality = await resolveLocality(config)
  // Verifica a presença das duas RPCs antes de criar qualquer ficha.
  const probeId = "00000000-0000-4000-8000-000000000000"
  const probe = await rpc(config, "reserve_cold_start_provider_photo", {
    p_provider_id: probeId,
    p_photo_path: `${probeId}/cold-start/${randomUUID()}.webp`,
    p_position: 0,
  })
  if (probe !== null) throw new Error("Verificação da reserva retornou resultado inesperado")
  const finalized = await rpc(config, "finalize_cold_start_provider_photo", {
    p_reservation_id: probeId,
  })
  if (finalized !== false)
    throw new Error("Verificação da finalização retornou resultado inesperado")
  console.log(JSON.stringify(await importProfiles(config, records), null, 2))
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(
      `Operação interrompida: ${error.code ? "falha de leitura de arquivo" : error.message}`,
    )
    process.exitCode = 1
  })
}
