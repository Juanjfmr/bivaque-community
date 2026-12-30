import { createHash } from "node:crypto"
import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test"
import {
  criarContaVerificada,
  enderecoSintetico,
  provisionarMembroDescartavel,
  urlDoSupabase,
} from "../entrada-real-ajuda"
import { readEnvLocal, signInAsWithPassword } from "../helpers/session"

/**
 * Apoio das jornadas do app novo (11a).
 *
 * Cada teste cria contas sintéticas próprias: verifica o vínculo, provisiona a
 * cidade pela rota real da entrada e confirma o nível 2 pelas RPCs públicas do
 * banco (o mesmo caminho de `work_email_begin`/`confirm`, com a chave de
 * serviço que o CI já injeta). Assim três viewports em paralelo e uma nova
 * tentativa do CI nunca disputam a mesma persona da semeadura.
 */

export const CIDADE_MANAUS = { ibge: "1302603", nome: "Manaus" } as const
export const CIDADE_RIO = { ibge: "3304557", nome: "Rio de Janeiro" } as const

/**
 * A Climatiza Manaus (seed) só tem alcance na comunidade Vila Ajuricaba, e a
 * RLS de `provider_profiles` (`private.can_see_provider`) esconde a ficha de
 * quem não é membro aprovado dela. A jornada de Negócios entra nessa vila.
 */
export const COMUNIDADE_VILA_AJURICABA = "71000000-0000-4000-8000-000000000001"

export type Cidade = Readonly<{ ibge: string; nome: string }>

export type Persona = Readonly<{
  email: string
  userId: string
  senha: string
  nome: string
}>

export type OpcoesDaPersona = Readonly<{
  prefixo?: string
  nome?: string
  cidade?: Cidade
  /** Comunidade cuja aprovação a persona recebe (necessária para ver negócios de alcance comunitário). */
  comunidade?: string
}>

/** Sufixo curto e único por chamada (os três projetos rodam ao mesmo tempo). */
export function marca(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function textoUnico(rotulo: string): string {
  return `${rotulo} ${marca()}`
}

function chaveDeServico(): string {
  const chave =
    process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? readEnvLocal("SUPABASE_SERVICE_ROLE_KEY")
  if (!chave) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY é necessária para criar as contas sintéticas do teste.",
    )
  }
  return chave
}

async function chamarRpcDeServico(
  nome: string,
  corpo: Readonly<Record<string, unknown>>,
): Promise<{ ok: boolean; status: number; texto: string }> {
  const chave = chaveDeServico()
  const resposta = await fetch(`${urlDoSupabase()}/rest/v1/rpc/${nome}`, {
    method: "POST",
    headers: {
      apikey: chave,
      Authorization: `Bearer ${chave}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(corpo),
  })
  return { ok: resposta.ok, status: resposta.status, texto: await resposta.text() }
}

/**
 * Confirma a conta no nível 2 sem passar pelo documento: `work_email_begin`
 * guarda o hash que o teste escolhe e `work_email_confirm` aceita o mesmo hash,
 * gravando `private.member_confirmations`. As duas RPCs são públicas para o
 * serviço e não conhecem regra de e-mail; o e-mail é sintético.
 */
async function confirmarNivelDois(email: string, userId: string): Promise<void> {
  const emailHash = createHash("sha256").update(email).digest("hex")
  const codeHash = createHash("sha256").update(`11a-nivel-dois:${email}`).digest("hex")
  const inicio = await chamarRpcDeServico("work_email_begin", {
    p_user_id: userId,
    p_email_hash: emailHash,
    p_code_hash: codeHash,
  })
  if (!inicio.ok) {
    throw new Error(
      `work_email_begin recusou (HTTP ${inicio.status}): ${inicio.texto.slice(0, 200)}`,
    )
  }
  const confirmacao = await chamarRpcDeServico("work_email_confirm", {
    p_user_id: userId,
    p_code_hash: codeHash,
  })
  if (!confirmacao.ok || !confirmacao.texto.includes("confirmed")) {
    throw new Error(
      `work_email_confirm não confirmou (HTTP ${confirmacao.status}): ${confirmacao.texto.slice(0, 200)}`,
    )
  }
}

/** Aprova a persona numa comunidade pelo papel de serviço (dado sintético, chip local). */
async function entrarNaComunidade(userId: string, comunidadeId: string): Promise<void> {
  const chave = chaveDeServico()
  const resposta = await fetch(`${urlDoSupabase()}/rest/v1/community_memberships`, {
    method: "POST",
    headers: {
      apikey: chave,
      Authorization: `Bearer ${chave}`,
      "content-type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      community_id: comunidadeId,
      user_id: userId,
      role: "member",
      status: "approved",
    }),
  })
  if (!resposta.ok) {
    throw new Error(
      `A entrada na comunidade ${comunidadeId} falhou (HTTP ${resposta.status}): ` +
        `${(await resposta.text()).slice(0, 200)}`,
    )
  }
}

/** Cinco lugares inventados da "lista oficial" em Manaus, com a palavra única no nome. */
export async function semearLugares(palavra: string): Promise<{ apagar: () => Promise<void> }> {
  const chave = chaveDeServico()
  const headers = {
    apikey: chave,
    Authorization: `Bearer ${chave}`,
    "content-type": "application/json",
  }
  const rest = `${urlDoSupabase()}/rest/v1`
  const cidade = await fetch(`${rest}/localities?ibge_code=eq.${CIDADE_MANAUS.ibge}&select=id`, {
    headers,
  })
  const locality_id = ((await cidade.json()) as { id: string }[])[0]?.id
  const linha = (n: number, name: string, extra: Record<string, unknown>) => ({
    locality_id,
    source_key: `${palavra}-${n}`,
    kind: "health",
    name: `${name} ${palavra}`,
    service_type: "Clínica",
    specialties: [],
    neighborhood: "Centro",
    address: null,
    phone: null,
    takes_sus: false,
    is_public: false,
    source: "Fonte sintética de teste",
    source_date: "2026-12-22",
    offer_text: "clinica saude",
    search_text: `${name} ${palavra} clinica saude`
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase(),
    ...extra,
  })
  const linhas = [
    linha(1, "Clínica Infantil", { specialties: ["Pediatra"], phone: "9230000000" }),
    linha(2, "Posto", {
      service_type: "Posto de saúde",
      specialties: ["Clínico geral", "Pediatra", "Dentista"],
      address: "Rua Inventada, 10",
      phone: "9230000001",
      takes_sus: true,
      is_public: true,
    }),
    linha(3, "Clínica das Flores", {
      specialties: ["Pediatra", "Cardiologista"],
      neighborhood: "Flores",
    }),
    linha(4, "Consultório", { service_type: "Consultório", specialties: ["Psicólogo"] }),
    linha(5, "Escola", {
      kind: "school",
      service_type: "Escola municipal",
      specialties: ["Creche", "Educação Infantil"],
      is_public: true,
    }),
  ]
  const gravou = await fetch(`${rest}/local_services`, {
    method: "POST",
    headers: { ...headers, Prefer: "return=minimal" },
    body: JSON.stringify(linhas),
  })
  if (!gravou.ok) throw new Error(`Semear lugares falhou (HTTP ${gravou.status})`)
  return {
    apagar: async () => {
      await fetch(`${rest}/local_services?source_key=like.${palavra}-*`, {
        method: "DELETE",
        headers,
      })
    },
  }
}

/** Cria uma conta nova (nível 2) já membro da cidade escolhida, com a sessão instalada. */
export async function criarPersona(
  page: Page,
  baseURL: string | undefined,
  opcoes: OpcoesDaPersona = {},
): Promise<Persona> {
  const cidade = opcoes.cidade ?? CIDADE_MANAUS
  const email = enderecoSintetico(`11a-${opcoes.prefixo ?? "membro"}`)
  const conta = await criarContaVerificada(email)
  await signInAsWithPassword(page.context(), conta.email, conta.senha)
  const nome = opcoes.nome ?? `Pessoa ${marca()}`
  await provisionarMembroDescartavel(page, baseURL, { nome, ibge: cidade.ibge })
  await confirmarNivelDois(conta.email, conta.userId)
  if (opcoes.comunidade !== undefined) await entrarNaComunidade(conta.userId, opcoes.comunidade)
  return { email: conta.email, userId: conta.userId, senha: conta.senha, nome }
}

/** Uma segunda conta, num contexto separado com o mesmo tamanho de tela. */
export async function criarPersonaEmOutroContexto(
  browser: Browser,
  page: Page,
  baseURL: string | undefined,
  opcoes: OpcoesDaPersona = {},
): Promise<{ context: BrowserContext; page: Page; persona: Persona }> {
  const viewport = page.viewportSize()
  const context = await browser.newContext({
    baseURL: baseURL ?? "http://127.0.0.1:3000",
    ...(viewport === null ? {} : { viewport }),
  })
  const outraPagina = await context.newPage()
  observarParaDiagnostico(outraPagina)
  const persona = await criarPersona(outraPagina, baseURL, opcoes)
  return { context, page: outraPagina, persona }
}

export function idDaUrl(page: Page, padrao: RegExp): string {
  const achado = padrao.exec(page.url())
  const id = achado?.[1]
  if (id === undefined) throw new Error(`A URL ${page.url()} não trouxe o id esperado.`)
  return id
}

/** Telefone celular brasileiro sintético e único (11 dígitos, DDD 92). */
export function telefoneSintetico(): string {
  const sufixo = String(Math.floor(Math.random() * 90_000_000) + 10_000_000)
  return `(92) 9${sufixo.slice(0, 4)}-${sufixo.slice(4)}`
}

/** Foto PNG opaca de 64x48 (xadrez): transparente ou quebrada esconderia uma foto que não abre. */
const FOTO_SINTETICA = Buffer.from(
  [
    "iVBORw0KGgoAAAANSUhEUgAA",
    "AEAAAAAwCAIAAAAuKetIAAAA",
    "aUlEQVR42u3ZsQmAMBAF0EQy",
    "ilNZOJYDWGSkVJnEyhkuIFF8",
    "vz4OHvzi4PLVjhRJP2toft23",
    "R/cv6eMBAAAAAAAAAAAAmJfy",
    "tvs+ul+FAAAAAAAAAAAAAIaT",
    "/QdUCAAAAAAAAAAA4LeAGztO",
    "FXWWjUFIAAAAAElFTkSuQmCC",
  ].join(""),
  "base64",
)

/** Põe uma foto sintética no primeiro CampoFoto e espera a prévia pronta. */
/** Uma foto diferente da primeira: a tela junta fotos iguais em uma só. */
const SEGUNDA_FOTO_SINTETICA = Buffer.from(
  [
    "iVBORw0KGgoAAAANSUhEUgAA",
    "AEAAAAAwCAIAAAAuKetIAAAA",
    "WUlEQVR42u3XwQkAIAwDwI7j",
    "EA7hYL4d0TmcoQVB8CDvkHsm",
    "2pip7NVTud0fAAAAAAAAAAAA",
    "AABlwGuDsv0AAAAAAAAAAAAA",
    "AHWARwYAAAAAAAAAAADwLeAA",
    "LBVo8Z3opvUAAAAASUVORK5C",
    "YII=",
  ].join(""),
  "base64",
)

export async function escolherFotoSintetica(page: Page): Promise<void> {
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "foto-11a.png",
    mimeType: "image/png",
    buffer: FOTO_SINTETICA,
  })
  await expect(page.getByRole("img", { name: "Prévia da foto" })).toBeVisible({ timeout: 15_000 })
}

/** O anúncio aceita várias fotos; a primeira vira a capa. */
export async function escolherFotosDoAnuncio(page: Page, quantas = 1): Promise<void> {
  for (let indice = 0; indice < quantas; indice += 1) {
    await page.getByLabel("Escolher fotos").setInputFiles({
      name: `foto-${indice}.png`,
      mimeType: "image/png",
      buffer: indice === 0 ? FOTO_SINTETICA : SEGUNDA_FOTO_SINTETICA,
    })
    await expect(page.getByRole("button", { name: `Remover foto ${indice + 1}` })).toBeVisible({
      timeout: 15_000,
    })
  }
}

export async function publicarPergunta(page: Page, titulo: string, detalhes = ""): Promise<string> {
  await page.goto("/app/comunidade")
  /* sem nenhuma pergunta e no computador o botão é direto; no celular a ação fica no Criar */
  const direto = page.getByRole("button", { name: /^Fazer (uma|a primeira) pergunta$/ }).first()
  const criar = page.locator("main").getByRole("button", { name: "Criar", exact: true })
  await expect(direto.or(criar).first()).toBeVisible()
  if (await direto.isVisible()) await direto.click()
  else {
    await criar.click()
    await page.getByRole("menuitem", { name: /^Fazer uma pergunta/ }).click()
  }
  await page.waitForURL(/\/app\/perguntar/)
  await page.getByLabel("Sua pergunta").fill(titulo)
  if (detalhes !== "") {
    await page.getByRole("button", { name: "Adicionar detalhes" }).click()
    await page.getByLabel("Detalhes").fill(detalhes)
  }
  await page.getByRole("button", { name: "Publicar pergunta" }).click()
  await page.waitForURL(/\/app\/pergunta\/[0-9a-f-]+/)
  await expect(page.getByRole("heading", { name: titulo })).toBeVisible()
  return idDaUrl(page, /\/app\/pergunta\/([0-9a-f-]+)/)
}

export async function responderPergunta(
  page: Page,
  perguntaId: string,
  resposta: string,
): Promise<void> {
  await page.goto(`/app/pergunta/${perguntaId}`)
  await page.getByLabel("Sua resposta").fill(resposta)
  await page.getByRole("button", { name: "Enviar resposta" }).click()
  // No cartão, não no campo: o texto digitado já casaria antes de o envio terminar.
  await expect(page.getByRole("article").getByText(resposta, { exact: true })).toBeVisible()
}

export type OpcoesDoAnuncio = Readonly<{
  titulo: string
  preco?: string
  descricao?: string
  bairro?: string
  comFoto?: boolean
  /** Quantas fotos, até duas; sem dizer, uma. */
  fotos?: number
}>

/** Publica um desapego pela tela e devolve o id do anúncio aberto. */
export async function criarAnuncio(page: Page, opcoes: OpcoesDoAnuncio): Promise<string> {
  await page.goto("/app/anunciar")
  await expect(page.getByRole("heading", { name: "Anunciar um desapego" })).toBeVisible()
  if (opcoes.comFoto ?? true) await escolherFotosDoAnuncio(page, opcoes.fotos)
  await page.getByLabel("O que é").fill(opcoes.titulo)
  await page.getByLabel("Preço em reais").fill(opcoes.preco ?? "450")
  await page.getByLabel("Descrição").fill(opcoes.descricao ?? textoUnico("Item sintético"))
  // Condição "Usado, bom estado" já vem escolhida; bairro e categoria ficam atrás de "Mudar".
  await page.getByRole("button", { name: /Mudar$/ }).click()
  await page.getByLabel("Bairro da retirada").fill(opcoes.bairro ?? "Centro")
  await page.getByRole("button", { name: "Casa e móveis", exact: true }).click()
  const publicar = page.getByRole("button", { name: "Publicar", exact: true })
  await expect(publicar).toBeEnabled({ timeout: 15_000 })
  await publicar.click()
  await page.waitForURL(/\/app\/anuncio\/[0-9a-f-]+/)
  await expect(page.getByRole("heading", { name: opcoes.titulo })).toBeVisible()
  return idDaUrl(page, /\/app\/anuncio\/([0-9a-f-]+)/)
}

/** Abre o anúncio pela tela, clica em "Tenho interesse" e devolve o id da conversa. */
export async function abrirInteresse(page: Page, anuncioId: string): Promise<string> {
  await page.goto(`/app/anuncio/${anuncioId}`)
  await page.getByRole("button", { name: "Tenho interesse" }).click()
  await page.waitForURL(/\/app\/conversa\/[0-9a-f-]+/)
  await expect(page.getByLabel("Sua mensagem")).toBeVisible()
  return idDaUrl(page, /\/app\/conversa\/([0-9a-f-]+)/)
}

export async function enviarMensagem(page: Page, texto: string): Promise<void> {
  await page.getByLabel("Sua mensagem").fill(texto)
  await page.getByRole("button", { name: "Enviar", exact: true }).click()
  await expect(page.getByText(texto, { exact: true })).toBeVisible()
}

/** Espera a resposta da API que a própria tela disparou (sem interceptar nem trocar o corpo). */
export async function esperarResposta(
  page: Page,
  metodo: string,
  trechoDaUrl: string,
  status = 200,
): Promise<void> {
  const resposta = await page.waitForResponse(
    (r) =>
      r.request().method() === metodo && r.url().includes(trechoDaUrl) && r.status() === status,
  )
  await resposta.finished()
}

export async function lerCorpoDaApi(page: Page, caminho: string): Promise<unknown> {
  const resposta = await page.request.get(caminho)
  expect(resposta.status(), `GET ${caminho}`).toBe(200)
  return resposta.json()
}

// ── Diagnóstico de falha (só no log; nunca cookies nem chaves) ──────────────

const paginasObservadas = new Set<Page>()
const falhasDaApi = new WeakMap<Page, string[]>()

function observarParaDiagnostico(page: Page): void {
  if (paginasObservadas.has(page)) return
  paginasObservadas.add(page)
  const falhas: string[] = []
  falhasDaApi.set(page, falhas)
  page.on("response", (resposta) => {
    if (!resposta.url().includes("/api/app/") || resposta.status() < 400) return
    const caminho = new URL(resposta.url()).pathname
    falhas.push(`${resposta.request().method()} ${caminho} -> ${resposta.status()}`)
  })
}

/**
 * Numa falha do teste, imprime URL, chamadas `/api/app/*` com erro e os
 * primeiros 600 caracteres da tela de cada página observada. Dados sintéticos;
 * nunca lê cookie nem cabeçalho. Registrar no topo do spec que importa apoio.
 */
export function registrarDiagnosticoDeFalha(): void {
  test.beforeEach(async ({ page }) => {
    observarParaDiagnostico(page)
  })
  test.afterEach(async ({ page }, testInfo) => {
    observarParaDiagnostico(page)
    if (testInfo.status === testInfo.expectedStatus) {
      paginasObservadas.clear()
      return
    }
    for (const observada of paginasObservadas) {
      const erros = (falhasDaApi.get(observada) ?? []).join(", ") || "nenhuma"
      const texto = await observada
        .locator("body")
        .innerText({ timeout: 2_000 })
        .then((valor) => valor.replace(/\s+/g, " ").slice(0, 600))
        .catch(() => "(tela indisponível)")
      console.log(
        `[11d] ${testInfo.title} | URL=${observada.url()} | /api/app com erro: ${erros} | tela: ${texto}`,
      )
    }
    paginasObservadas.clear()
  })
}
