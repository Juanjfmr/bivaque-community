import { expect, type Page, test } from "@playwright/test"
import {
  alvosMenoresQue,
  ContaIndisponivel,
  CPF_SINTETICO,
  capturarFinais,
  capturarNoClaro,
  contarRascunhosDaEntrada,
  criarContaConfirmada,
  criarContaVerificada,
  criarConvitePendente,
  desmarcarGrupoPadrao,
  enderecoSintetico,
  esperarEtapaDaEntrada,
  esperarGruposDaCidade,
  esperarProvisionamento,
  lerCodigoDoEmail,
  MEMBRO_SEMEADO,
  marcarGrupoPadrao,
  marcarVinculoVerificadoPorEmail,
  medirContrastes,
  participacaoNoGrupo,
  percorrerFocoComTab,
  preencherCodigoDeEntrada,
  semearSessaoDeMembro,
} from "./entrada-real-ajuda"

// F01 — a entrada REAL do app no navegador (LAN-F01, lote B; RUN-001).
//
// Contra o Next que serve `/app` (baseURL 127.0.0.1:3000) e o Supabase local com
// seed. A tela é `apps/app/src/entrada/TelaDeEntrada.tsx`, que roda a máquina de
// estados v3 (conta, vinculo, cidade, grupos, inicio) sobre `/api/app/entry/*`.
//
// ENTRA-001: as telas de prévia da cidade, interesses, combinado e avisos saíram
// da entrada. Onde havia asserção de tela, há prova do comportamento equivalente:
// - aceite → POST /consent e POST /combinado depois da sessão e da ação explícita;
// - prévia da cidade → POST /provision e retomada no passo equivalente (Grupos);
// - interesses → GET /groups e Entrar otimista com ✓ na própria linha;
// - avisos → DELETE /entry/notices encerrando a própria sessão, 200 antes da Início.
// Nada virou skip nem asserção mais fraca.
//
// Pré-requisitos (o Lead mantém o stack):
//   * Supabase local com seed (`supabase db reset --local`);
//   * build do app copiado para `apps/web/public/app` (`npx pnpm@11.18.0 app:export`)
//     e o Next de `/app` no ar;
//   * `apps/web/.env.local` com as chaves (o harness lê daí quando o ambiente não
//     as define);
//   * Mailpit em `http://127.0.0.1:55324`.
//
// Execução só deste arquivo (ele grava no banco: lote serial):
//   npx playwright test tests/e2e/f01-entrada-real.spec.ts --workers=1
//
// Nada de CPF real: a tela recebe o sintético válido `52998224725` e a fixture
// marca o vínculo como `verified` pelo caminho canônico do banco (o Portal não
// responde no stack local). O e-mail completo nunca entra em log.
//
// @stateful: os casos criam/consomem conta no Auth local (e o primeiro grava
// vínculo e preferências), então rodam no lote serial.

// Grupos PÚBLICOS semeados em Manaus (supabase/seed.sql: 8 grupos, 2 privados).
// A rota /api/app/entry/groups devolve só os públicos da cidade da sessão.
const GRUPOS_PUBLICOS_SEMEADOS = [
  "Caminhada no Mindu",
  "Corrida às Terças",
  "Estudos para Concurso",
  "Pais e Filhos",
  "Reformas e Consertos",
  "Trocas de Livros",
] as const

const ROTA_DA_ENTRADA = "/app/entrar"

/**
 * A linha dos três documentos ficou na Conta, antes dos caminhos. Marcá-la é
 * ação explícita e habilita o e-mail; os três links continuam presentes.
 */
async function aceitarNaPorta(page: Page): Promise<void> {
  const linha = page.locator(".f01-aceite")
  await expect(linha.getByRole("link")).toHaveCount(3)
  const caixa = page.locator("#f01-aceite-termos")
  await caixa.check()
  await expect(caixa).toBeChecked()
}

/** Prova de que o aceite e o combinado foram gravados depois da sessão. */
function esperarAceite(
  page: Page,
): Promise<
  [Awaited<ReturnType<Page["waitForResponse"]>>, Awaited<ReturnType<Page["waitForResponse"]>>]
> {
  const consentimento = page.waitForResponse(
    (resposta) =>
      resposta.url().includes("/api/app/entry/consent") && resposta.request().method() === "POST",
    { timeout: 60_000 },
  )
  const combinado = page.waitForResponse(
    (resposta) =>
      resposta.url().includes("/api/app/entry/combinado") && resposta.request().method() === "POST",
    { timeout: 60_000 },
  )
  return Promise.all([consentimento, combinado])
}

/** O fim da entrada é DELETE /entry/notices; só a Início vem depois do 200. */
function esperarEncerramento(page: Page): Promise<Awaited<ReturnType<Page["waitForResponse"]>>> {
  return page.waitForResponse(
    (resposta) =>
      resposta.url().includes("/api/app/entry/notices") && resposta.request().method() === "DELETE",
    { timeout: 60_000 },
  )
}

test.describe("F01 — entrada real no app", { tag: "@stateful" }, () => {
  // RUN-025b (ADR-20261107 item 4): a cidade tem um grupo oficial marcado como
  // padrão pelo operador, e a conclusão da entrada coloca a pessoa nele sem
  // escolha. A marca volta ao estado do seed no fim do caso, sempre.
  let grupoPadraoMarcado: string | null = null
  test.afterEach(async () => {
    if (grupoPadraoMarcado === null) return
    const id = grupoPadraoMarcado
    grupoPadraoMarcado = null
    await desmarcarGrupoPadrao(id)
  })

  test("conta nova percorre a entrada real até o Início", async ({ page }, testInfo) => {
    test.setTimeout(240_000)
    const projeto = testInfo.project.name
    // Conta realmente nova: o endereço é gerado aqui e a conta nasce no envio
    // do OTP. O vínculo é marcado como verificado só depois do código, pelo
    // caminho canônico do banco (o Portal não responde no stack local).
    const email = enderecoSintetico(`entrada-${projeto}`)

    // Marca ANTES do provisionamento: é o fim da entrada que lê os padrões.
    const grupoPadrao = await marcarGrupoPadrao("Caminhada no Mindu")
    grupoPadraoMarcado = grupoPadrao

    await page.emulateMedia({ colorScheme: "light" })
    await page.goto(ROTA_DA_ENTRADA)

    // ── a porta: uma entrada só, com aceite explícito ───────────────────────
    await expect(
      page.getByRole("heading", { level: 1, name: "A comunidade militar da sua cidade." }),
      "O build servido em /app/entrar não é a entrada real (TelaDeEntrada): " +
        "rode `npx pnpm@11.18.0 app:export` e suba o Next antes do E2E.",
    ).toBeVisible({ timeout: 20_000 })
    await aceitarNaPorta(page)
    await capturarNoClaro(page, projeto, "porta")

    // ── e-mail e código de verdade ────────────────────────────────────────
    await page.getByRole("button", { name: "Continuar com e-mail" }).click()
    await esperarEtapaDaEntrada(page, "Qual é o seu e-mail?")
    await page.getByLabel("E-mail").fill(email)
    await capturarNoClaro(page, projeto, "email")

    const desde = new Date()
    await page.getByRole("button", { name: "Enviar código" }).click()
    await esperarEtapaDaEntrada(page, "Digite o código")
    const lido = await lerCodigoDoEmail(email, { desde })
    await capturarNoClaro(page, projeto, "codigo")

    // O aceite sai só depois do código (sessão criada) e da ação explícita.
    // As respostas substituem a antiga tela "O combinado": o registro existe,
    // ainda que a tela tenha saído do funil.
    const esperadoAceite = esperarAceite(page)
    await preencherCodigoDeEntrada(page, lido.codigo)
    const [respostaDoConsentimento, respostaDoCombinado] = await esperadoAceite
    expect(respostaDoConsentimento.status(), "POST /api/app/entry/consent").toBe(200)
    expect(respostaDoCombinado.status(), "POST /api/app/entry/combinado").toBe(200)
    await expect(
      page.getByRole("heading", { level: 1, name: "Antes de começar" }),
      "o aceite não é mais uma etapa separada no caminho por e-mail",
    ).toHaveCount(0)

    // A conta existe agora (o OTP a criou). O id vem do Auth local e o vínculo
    // é marcado como verificado antes da consulta do CPF.
    const userId = await marcarVinculoVerificadoPorEmail(email)
    expect(userId, "a conta nova precisa existir no Auth local").toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    )

    // ── Vínculo: CPF, verificação animada e nome na mesma etapa ────────────
    await esperarEtapaDaEntrada(page, "Qual é o seu CPF?")
    await page.getByLabel("CPF").fill(CPF_SINTETICO)
    await page.getByLabel("Nome", { exact: true }).fill("Pessoa")
    await page.getByLabel("Sobrenome").fill("Sintética")
    await capturarNoClaro(page, projeto, "vinculo")
    await page.getByRole("button", { name: "Continuar", exact: true }).click()
    await expect(page.getByText("Vínculo confirmado").first()).toBeVisible({ timeout: 30_000 })
    // O reparo separou consulta de confirmação do nome: só este botão avança.
    await page.getByRole("button", { name: "Confirmar nome e continuar", exact: true }).click()

    // ── cidade pelo catálogo (UF AM → Manaus) e momento "morando" ─────────
    await esperarEtapaDaEntrada(page, "Onde você está?")
    await expect(page.getByLabel("Estado (UF)")).toBeVisible({ timeout: 20_000 })
    await page.getByLabel("Estado (UF)").selectOption({ label: "AM" })

    const selectDaCidade = page.getByLabel("Cidade", { exact: true })
    await expect(selectDaCidade).toBeEnabled({ timeout: 30_000 })
    await expect(
      selectDaCidade.locator("option", { hasText: /^Manaus$/ }),
      "o catálogo de /api/localities/AM precisa trazer Manaus",
    ).toHaveCount(1, { timeout: 30_000 })
    await selectDaCidade.selectOption({ label: "Manaus" })

    // "Moro aqui" não pede data: a etapa não pode exigir calendário. O rádio é
    // visualmente escondido (sr-only) dentro do cartão; quem clica é o cartão.
    await page.getByText("Moro aqui", { exact: true }).click()
    await expect(page.getByRole("radio", { name: "Moro aqui" })).toBeChecked()
    await expect(page.getByLabel(/Data da (chegada|saída)/)).toHaveCount(0)
    await capturarNoClaro(page, projeto, "cidade")

    // O provisionamento nasce sozinho ao concluir cidade e momento. Ele precisa
    // terminar antes dos grupos: /groups lê o vínculo da sessão. A antiga prévia
    // da cidade não existe mais — o provão é o POST e o estado no banco.
    const provisionamento = esperarProvisionamento(page)
    await page.getByRole("button", { name: "Continuar", exact: true }).click()
    const respostaDoProvisionamento = await provisionamento
    if (respostaDoProvisionamento.status() !== 200) {
      throw new Error(
        `POST /api/app/entry/provision respondeu ${respostaDoProvisionamento.status()}: ` +
          `${(await respostaDoProvisionamento.text()).slice(0, 200)}`,
      )
    }

    // Retomada v2→v3: recarregar depois do provisionamento volta ao passo
    // equivalente (Grupos), não repete Cidade nem volta ao Início.
    const carregamentoDosGrupos = esperarGruposDaCidade(page)
    await page.reload()
    const respostaDosGrupos = await carregamentoDosGrupos
    await esperarEtapaDaEntrada(page, "Um grupo para começar?")
    await expect(page.getByRole("alert")).toHaveCount(0, { timeout: 30_000 })
    if (respostaDosGrupos.status() !== 200) {
      throw new Error(
        `GET /api/app/entry/groups respondeu ${respostaDosGrupos.status()}: ` +
          `${(await respostaDosGrupos.text()).slice(0, 200)}`,
      )
    }
    const corpoDosGrupos = (await respostaDosGrupos.json()) as { grupos?: readonly unknown[] }
    const gruposDaCidade = Array.isArray(corpoDosGrupos.grupos) ? corpoDosGrupos.grupos : []
    expect(
      gruposDaCidade.length,
      "a rota /groups deve devolver os grupos públicos de Manaus: o vínculo precisa existir " +
        "antes da etapa de grupos montar",
    ).toBeGreaterThan(0)

    // ── grupos opcionais da cidade (sem tela de interesses) ────────────────
    const linhaDoGrupo = page.locator(".f01-grupo").first()
    const botaoDoGrupo = linhaDoGrupo.getByRole("button")
    await expect(botaoDoGrupo, "o botão da linha entra no grupo").toHaveText("Entrar")
    const nomeDoGrupo = (await linhaDoGrupo.locator(".pc-linha-titulo").innerText()).trim()
    expect(
      [...GRUPOS_PUBLICOS_SEMEADOS],
      `o grupo "${nomeDoGrupo}" não é um dos grupos públicos semeados de Manaus`,
    ).toContain(nomeDoGrupo)

    await capturarNoClaro(page, projeto, "grupos")
    await botaoDoGrupo.click()
    await expect(botaoDoGrupo).toHaveAttribute("aria-pressed", "true")
    await expect(botaoDoGrupo).toHaveText(/Entrou/)
    await expect(
      page.getByRole("heading", { level: 1, name: "O que interessa a você?" }),
      "interesses não é mais uma etapa da entrada",
    ).toHaveCount(0)

    const encerramento = esperarEncerramento(page)
    await page.getByRole("button", { name: "Continuar com 1", exact: true }).click()
    expect((await encerramento).status(), "DELETE /api/app/entry/notices").toBe(200)

    // ── o Início do app ───────────────────────────────────────────────────
    await expect(page).toHaveURL(/\/app\/inicio$/, { timeout: 30_000 })
    await expect(
      page.getByRole("heading", { level: 1, name: /Sua rede em/ }),
      "o Início do app não abriu depois do fim da entrada",
    ).toBeVisible({ timeout: 30_000 })
    await capturarNoClaro(page, projeto, "inicio")
    await capturarFinais(page, projeto)

    // O tema claro não é só captura: a cor computada do título é a dos tokens
    // claros (texto escuro). Uma captura pode sair igual sem ninguém notar; a
    // cor não.
    const corNoClaro = await page.evaluate(() => {
      const alvo = document.querySelector("main h1") ?? document.querySelector("main")
      return alvo === null ? "" : getComputedStyle(alvo).color
    })
    const canaisDoTitulo = (corNoClaro.match(/[\d.]+/g) ?? []).map(Number).slice(0, 3)
    expect(canaisDoTitulo, "a cor do texto precisa ser computável no tema claro").toHaveLength(3)
    for (const canal of canaisDoTitulo) expect(canal).toBeLessThan(128)

    // A antiga etapa de avisos saiu: não pode reaparecer depois do encerramento.
    await expect(
      page.getByRole("heading", { level: 1, name: "Saiba quando responderem" }),
    ).toHaveCount(0)

    // Prova de que a entrada terminou sem rascunho: o DELETE apaga a linha.
    expect(
      await contarRascunhosDaEntrada(email),
      "entry_progress não pode guardar rascunho depois do fim da entrada",
    ).toBe(0)

    // Prova de persistência atravessando o banco: a rota de verificação lê, sob
    // RLS, o estado canônico e o vínculo da sessão que a própria entrada criou.
    // A sonda roda no contexto da página para levar o cookie da sessão (o
    // APIRequestContext do Playwright não herda o cookie HttpOnly).
    const sonda = await page.evaluate(async () => {
      const resposta = await fetch("/api/app/entry/verification", { credentials: "include" })
      const corpo = (await resposta.json().catch(() => null)) as {
        status?: string | null
        membroDaCidade?: boolean
      } | null
      return { status: resposta.status, corpo }
    })
    expect(sonda.status, "GET /api/app/entry/verification").toBe(200)
    expect(sonda.corpo?.status, "o vínculo precisa estar verificado no banco").toBe("verified")
    expect(sonda.corpo?.membroDaCidade, "a pessoa precisa ter vínculo com a cidade").toBe(true)

    // RUN-025b: o grupo padrão da cidade entrou SOZINHO — ninguém o escolheu
    // antes do provisionamento. O estado canônico é o banco, lido pelo service
    // role; a tela de grupos vem depois e não é prova de entrada automática.
    const participacao = await participacaoNoGrupo(userId, grupoPadrao)
    expect(
      participacao,
      "a conclusão da entrada não colocou a pessoa no grupo padrão da cidade",
    ).toEqual({ role: "member", status: "approved" })
  })

  test("provisionamento que falha mantém a pessoa na cidade, com Tentar de novo", async ({
    page,
  }, testInfo) => {
    test.setTimeout(180_000)
    const projeto = testInfo.project.name
    const email = enderecoSintetico(`provisiona-${projeto}`)
    await criarContaVerificada(email)

    await page.emulateMedia({ colorScheme: "light" })
    await page.goto(ROTA_DA_ENTRADA)
    await aceitarNaPorta(page)
    await page.getByRole("button", { name: "Continuar com e-mail" }).click()
    await esperarEtapaDaEntrada(page, "Qual é o seu e-mail?")
    await page.getByLabel("E-mail").fill(email)
    const desde = new Date()
    await page.getByRole("button", { name: "Enviar código" }).click()
    await esperarEtapaDaEntrada(page, "Digite o código")
    const lido = await lerCodigoDoEmail(email, { desde })
    const esperadoAceite = esperarAceite(page)
    await preencherCodigoDeEntrada(page, lido.codigo)
    const [aceite, combinado] = await esperadoAceite
    expect(aceite.status()).toBe(200)
    expect(combinado.status()).toBe(200)

    await esperarEtapaDaEntrada(page, "Qual é o seu CPF?")
    await page.getByLabel("CPF").fill(CPF_SINTETICO)
    await page.getByLabel("Nome", { exact: true }).fill("Pessoa")
    await page.getByLabel("Sobrenome").fill("Sintética")
    await page.getByRole("button", { name: "Continuar", exact: true }).click()
    await expect(page.getByText("Vínculo confirmado").first()).toBeVisible({ timeout: 30_000 })
    await page.getByRole("button", { name: "Confirmar nome e continuar", exact: true }).click()

    await esperarEtapaDaEntrada(page, "Onde você está?")
    await page.getByLabel("Estado (UF)").selectOption({ label: "AM" })
    const selectDaCidade = page.getByLabel("Cidade", { exact: true })
    await expect(selectDaCidade).toBeEnabled({ timeout: 30_000 })
    await selectDaCidade.selectOption({ label: "Manaus" })
    await page.getByText("Moro aqui", { exact: true }).click()

    // Todo provisionamento falha enquanto o teste quer provar o portão.
    let falhar = true
    await page.route("**/api/app/entry/provision", async (rota) => {
      if (falhar) {
        // Segura a resposta para o teste ver a etapa travada antes de liberar.
        await new Promise((resolver) => setTimeout(resolver, 700))
        await rota.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ erro: "provisionamento-indisponivel" }),
        })
        return
      }
      await rota.continue()
    })

    await page.getByRole("button", { name: "Continuar", exact: true }).click()
    await expect(page.getByRole("alert")).toContainText(
      "Não foi possível confirmar seu cadastro agora. Tente de novo.",
    )
    await esperarEtapaDaEntrada(page, "Onde você está?")

    // Sem o servidor confirmar, a etapa não avança para os grupos, mesmo
    // clicando de novo.
    await page.getByRole("button", { name: "Continuar", exact: true }).click()
    await esperarEtapaDaEntrada(page, "Onde você está?")
    await expect(
      page.getByRole("heading", { level: 1, name: "Um grupo para começar?" }),
    ).toHaveCount(0)
    // Deixa a segunda resposta atrasada assentar antes de liberar o servidor;
    // senão o próximo wait captura o 503 anterior.
    await page.waitForTimeout(900)

    // Agora o servidor responde: o Tentar de novo conclui e a etapa avança.
    falhar = false
    const confirmacao = esperarProvisionamento(page)
    await page.getByRole("button", { name: "Tentar de novo" }).click()
    await capturarNoClaro(page, projeto, "provisiona-retry")
    expect((await confirmacao).status()).toBe(200)
    await expect(page.getByRole("alert")).toHaveCount(0, { timeout: 30_000 })
    await esperarEtapaDaEntrada(page, "Um grupo para começar?")

    // Falha ao conferir o vínculo na retomada: mensagem fixa e Tentar de novo,
    // não "faltou dado do cadastro".
    await page.route("**/api/app/entry/verification", (rota) => rota.abort("failed"))
    await page.reload()
    await expect(page.getByRole("alert")).toContainText(
      "Não foi possível conferir seu vínculo agora. Tente de novo.",
    )
    await expect(page.getByRole("button", { name: "Tentar de novo" })).toBeVisible()
    await page.unroute("**/api/app/entry/verification")
  })

  test("erro do provedor aparece na porta com mensagem fixa e sem detalhe técnico", async ({
    page,
  }, testInfo) => {
    test.setTimeout(60_000)
    const projeto = testInfo.project.name
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto(`${ROTA_DA_ENTRADA}?erro=provedor`)
    await expect(
      page.getByRole("heading", { level: 1, name: "A comunidade militar da sua cidade." }),
    ).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole("alert")).toContainText(
      "Não foi possível entrar com o provedor agora. Tente de novo.",
    )
    await capturarNoClaro(page, projeto, "porta-erro-provedor")
  })

  test("rede cai na prévia do convite: mensagem fixa e botão volta ao normal", async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000)
    const projeto = testInfo.project.name
    const email = enderecoSintetico(`convite-rede-${projeto}`)
    const { codigo } = await criarConvitePendente(email)

    await page.emulateMedia({ colorScheme: "light" })
    await page.goto(`${ROTA_DA_ENTRADA}?convite=${codigo}`)
    await expect(
      page.getByRole("heading", { level: 1, name: "A comunidade militar da sua cidade." }),
    ).toBeVisible({ timeout: 20_000 })
    await expect(page.getByLabel("Código do convite")).toHaveValue(codigo, { timeout: 20_000 })
    // A prévia real agora acontece no Usar, antes de qualquer envio de código.
    await page.route("**/api/app/entry/invite/preview", (rota) => rota.abort("failed"))
    await page.getByRole("button", { name: "Usar", exact: true }).click()
    await expect(page.getByText("O convite está indisponível agora. Tente de novo.")).toBeVisible({
      timeout: 20_000,
    })
    await expect(page.getByRole("button", { name: "Usar", exact: true })).toBeEnabled()
    await capturarNoClaro(page, projeto, "convite-rede")
  })

  test("convite familiar entra sem CPF e sem cidade, pelo código do link", async ({
    page,
  }, testInfo) => {
    test.setTimeout(240_000)
    const projeto = testInfo.project.name
    const email = enderecoSintetico(`convite-${projeto}`)
    const { codigo } = await criarConvitePendente(email)

    await page.emulateMedia({ colorScheme: "light" })
    await page.goto(`${ROTA_DA_ENTRADA}?convite=${codigo}`)

    // O link abre a porta já no caminho do convite, com o código na memória do
    // fluxo (não no rascunho) e visível para conferência.
    await expect(
      page.getByRole("heading", { level: 1, name: "A comunidade militar da sua cidade." }),
    ).toBeVisible({ timeout: 20_000 })
    const campoDoConvite = page.getByLabel("Código do convite")
    await expect(campoDoConvite).toHaveValue(codigo, { timeout: 20_000 })
    await capturarNoClaro(page, projeto, "convite-porta")
    await page.getByRole("button", { name: "Usar", exact: true }).click()

    // ── e-mail e código de verdade ────────────────────────────────────────
    await esperarEtapaDaEntrada(page, /Convite de /)
    // RUN-135: a prévia sem sessão não revela o destinatário do outbox. O campo
    // vem vazio e editável; a pessoa digita o próprio e-mail para receber o código.
    const campoDoEmailDoConvite = page.getByLabel("E-mail")
    await expect(campoDoEmailDoConvite).toHaveValue("")
    await expect(campoDoEmailDoConvite).toBeEditable()
    await campoDoEmailDoConvite.fill(email)
    const desde = new Date()
    await page.getByRole("button", { name: "Enviar código" }).click()
    await esperarEtapaDaEntrada(page, "Digite o código")
    const lido = await lerCodigoDoEmail(email, { desde })
    const esperadoAceite = esperarAceite(page)
    const aceiteDoConvite = page.waitForResponse(
      (resposta) =>
        resposta.url().includes("/api/app/entry/invite") && resposta.request().method() === "POST",
      { timeout: 60_000 },
    )
    await preencherCodigoDeEntrada(page, lido.codigo)
    // O OTP só autentica: nome e confirmação explícita vêm antes do aceite.
    await esperarEtapaDaEntrada(page, "Confirme seu nome")
    await page.getByLabel("Nome", { exact: true }).fill("Familiar")
    await page.getByLabel("Sobrenome").fill("Convidada")
    await page.getByRole("button", { name: "Aceitar convite e continuar", exact: true }).click()
    const [aceite, combinado] = await esperadoAceite
    expect(aceite.status(), "POST /consent no convite").toBe(200)
    expect(combinado.status(), "POST /combinado no convite").toBe(200)
    const respostaDoConvite = await aceiteDoConvite
    if (respostaDoConvite.status() !== 200) {
      throw new Error(
        `POST /api/app/entry/invite respondeu ${respostaDoConvite.status()}: ` +
          `${(await respostaDoConvite.text()).slice(0, 200)}`,
      )
    }
    await expect(page.getByLabel("CPF"), "o convite não pede CPF").toHaveCount(0)
    await expect(
      page.getByRole("heading", { level: 1, name: "Qual é o seu CPF?" }),
      "o convite não passa pelo Vínculo",
    ).toHaveCount(0)
    await expect(
      page.getByRole("heading", { level: 1, name: "Onde você está?" }),
      "o convite não passa pela Cidade",
    ).toHaveCount(0)

    // ── o convite já criou o vínculo: segue direto para os grupos ─────────
    await esperarEtapaDaEntrada(page, "Um grupo para começar?")
    const linhaDoGrupo = page.locator(".f01-grupo").first()
    const botaoDoGrupo = linhaDoGrupo.getByRole("button")
    await expect(botaoDoGrupo, "o botão da linha entra no grupo").toHaveText("Entrar")
    await botaoDoGrupo.click()
    await expect(botaoDoGrupo).toHaveAttribute("aria-pressed", "true")
    await expect(botaoDoGrupo).toHaveText(/Entrou/)
    const encerramento = esperarEncerramento(page)
    await page.getByRole("button", { name: "Continuar com 1", exact: true }).click()
    expect((await encerramento).status(), "DELETE /entry/notices no convite").toBe(200)

    await expect(page).toHaveURL(/\/app\/inicio$/, { timeout: 30_000 })
    await expect(page.getByRole("heading", { level: 1, name: /Sua rede em/ })).toBeVisible({
      timeout: 30_000,
    })
    await capturarNoClaro(page, projeto, "convite-inicio")

    // O aceite do convite criou o vínculo com a cidade de quem convidou: a
    // sonda sob RLS confere o fato no banco, não só a tela.
    const sonda = await page.evaluate(async () => {
      const resposta = await fetch("/api/app/entry/verification", { credentials: "include" })
      const corpo = (await resposta.json().catch(() => null)) as {
        membroDaCidade?: boolean
      } | null
      return { status: resposta.status, corpo }
    })
    expect(sonda.status, "GET /api/app/entry/verification").toBe(200)
    expect(sonda.corpo?.membroDaCidade, "o convite precisa ter criado o vínculo").toBe(true)
    expect(
      await contarRascunhosDaEntrada(email),
      "entry_progress não pode manter rascunho pessoal após o aceite do convite",
    ).toBe(0)
  })

  test("código errado mostra a mensagem única de erro e o código certo ainda entra", async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000)
    const projeto = testInfo.project.name
    const email = enderecoSintetico(`entrada-erro-${projeto}`)
    await criarContaVerificada(email)

    await page.emulateMedia({ colorScheme: "light" })
    await page.goto(ROTA_DA_ENTRADA)

    // Mesma porta da jornada completa, sem as capturas: o alvo aqui é o caminho
    // de erro do código.
    await expect(
      page.getByRole("heading", { level: 1, name: "A comunidade militar da sua cidade." }),
      "O build servido em /app/entrar não é a entrada real (TelaDeEntrada).",
    ).toBeVisible({ timeout: 20_000 })
    await aceitarNaPorta(page)
    await page.getByRole("button", { name: "Continuar com e-mail" }).click()
    await esperarEtapaDaEntrada(page, "Qual é o seu e-mail?")
    await page.getByLabel("E-mail").fill(email)
    const desde = new Date()
    await page.getByRole("button", { name: "Enviar código" }).click()
    await esperarEtapaDaEntrada(page, "Digite o código")

    const lido = await lerCodigoDoEmail(email, { desde })
    test.skip(
      lido.codigo === "000000",
      "o código emitido coincidiu com o código errado do caso; rode de novo",
    )

    // O caminho de erro é único de propósito (ADR de entrada §2): errado, vencido
    // e reusado respondem a mesma frase, sem dizer qual foi.
    // O ícone do aviso entra como ligadura no mesmo parágrafo: por trecho, não
    // por texto exato.
    await preencherCodigoDeEntrada(page, "000000")
    await expect(page.getByText("Código errado ou vencido. Confira ou peça outro.")).toBeVisible({
      timeout: 20_000,
    })
    await expect(
      page.getByRole("heading", { level: 1, name: "Digite o código" }),
      "a tela não pode avançar com código errado",
    ).toBeVisible()
    await capturarNoClaro(page, projeto, "codigo-invalido")

    // Uma tentativa errada não queima o código: o certo ainda entra (o teto é 6).
    await preencherCodigoDeEntrada(page, lido.codigo)
    await esperarEtapaDaEntrada(page, "Qual é o seu CPF?")
    await expect(page.getByText("Código errado ou vencido. Confira ou peça outro.")).toHaveCount(0)
  })

  test("documento: sem vínculo no Portal, o envio entra para análise", async ({
    page,
  }, testInfo) => {
    test.setTimeout(180_000)
    const projeto = testInfo.project.name
    const email = enderecoSintetico(`entrada-doc-${projeto}`)
    // Sem vínculo pré-gravado: a rota do CPF consulta o Portal, que no stack
    // local não tem chave e responde "fora do ar". É o caminho de falha real.
    await criarContaConfirmada(email)

    await page.emulateMedia({ colorScheme: "light" })
    await page.goto(ROTA_DA_ENTRADA)
    await aceitarNaPorta(page)
    await page.getByRole("button", { name: "Continuar com e-mail" }).click()
    await esperarEtapaDaEntrada(page, "Qual é o seu e-mail?")
    await page.getByLabel("E-mail").fill(email)
    const desde = new Date()
    await page.getByRole("button", { name: "Enviar código" }).click()
    await esperarEtapaDaEntrada(page, "Digite o código")
    const lido = await lerCodigoDoEmail(email, { desde })
    const esperadoAceite = esperarAceite(page)
    await preencherCodigoDeEntrada(page, lido.codigo)
    const [aceite, combinado] = await esperadoAceite
    expect(aceite.status()).toBe(200)
    expect(combinado.status()).toBe(200)

    await esperarEtapaDaEntrada(page, "Qual é o seu CPF?")
    await page.getByLabel("CPF").fill(CPF_SINTETICO)
    await page.getByLabel("Nome", { exact: true }).fill("Pessoa")
    await page.getByLabel("Sobrenome").fill("Sintética")
    await page.getByRole("button", { name: "Continuar", exact: true }).click()

    // Análise e documento aparecem na MESMA tela do Vínculo (sem tela separada).
    await expect(page.getByText(/O Portal está fora do ar/)).toBeVisible({ timeout: 30_000 })
    await expect(page.getByLabel("Escolher arquivo")).toBeVisible()
    // PDF mínimo válido pela regra do servidor (assinatura `%PDF-` no offset 0).
    const pdf = Buffer.from(
      "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
    )
    await page.getByLabel("Escolher arquivo").setInputFiles({
      name: "identidade.pdf",
      mimeType: "application/pdf",
      buffer: pdf,
    })
    const envio = page.waitForResponse(
      (resposta) =>
        resposta.url().includes("/api/app/entry/document") &&
        resposta.request().method() === "POST",
      { timeout: 60_000 },
    )
    await page.getByRole("button", { name: "Enviar documento" }).click()
    const resposta = await envio
    expect(resposta.status(), `POST /api/app/entry/document respondeu ${resposta.status()}`).toBe(
      200,
    )
    await expect(page.getByText("Documento em análise")).toBeVisible({ timeout: 30_000 })
    await expect(
      page.getByRole("heading", { level: 1, name: "Qual é o seu CPF?" }),
      "o resultado fica na mesma tela do Vínculo",
    ).toBeVisible()
    // O próximo passo real de quem está em análise é a Início, não o carrossel.
    await page.getByRole("button", { name: "Ir para a Início" }).click()
    await expect(page).toHaveURL(/\/app\/inicio$/, { timeout: 30_000 })
    await capturarNoClaro(page, projeto, "documento-em-analise")
  })

  test("membro existente entra por código e chega ao Início", async ({ page }) => {
    test.setTimeout(90_000)
    const puts: string[] = []
    page.on("request", (request) => {
      const url = request.url()
      const gravaRascunho = request.method() === "PUT" && url.includes("/api/app/entry/progress")
      const provisiona = request.method() === "POST" && url.includes("/provision")
      if (gravaRascunho || provisiona) puts.push(`${request.method()} ${url}`)
    })
    await page.goto(ROTA_DA_ENTRADA)
    await aceitarNaPorta(page)
    await page.getByRole("button", { name: "Continuar com e-mail" }).click()
    await esperarEtapaDaEntrada(page, "Qual é o seu e-mail?")
    await page.getByLabel("E-mail").fill(MEMBRO_SEMEADO)
    const desde = new Date()
    await page.getByRole("button", { name: "Enviar código" }).click()
    await esperarEtapaDaEntrada(page, "Digite o código")
    const lido = await lerCodigoDoEmail(MEMBRO_SEMEADO, { desde })
    await preencherCodigoDeEntrada(page, lido.codigo)
    await expect(page).toHaveURL(/\/app\/inicio$/, { timeout: 30_000 })
    await expect(page.getByRole("heading", { level: 1, name: /Sua rede em/ })).toBeVisible()
    await page.waitForTimeout(700)
    expect(puts).toEqual([])
  })

  test("membro com sessão em /app/entrar cai no Início", async ({ page, context }, testInfo) => {
    test.setTimeout(90_000)
    const projeto = testInfo.project.name

    try {
      // A persona do seed (visual@) é verificada e já é membro de Manaus. O
      // password grant é o caminho confiável no stack local; o link do Mailpit não é.
      await semearSessaoDeMembro(context, MEMBRO_SEMEADO)
    } catch (erro: unknown) {
      if (erro instanceof ContaIndisponivel) {
        // Sem chave anônima no ambiente ou persona sem a senha sintética: o
        // password grant não é possível neste stack. Não é defeito da entrada —
        // o caso fica registrado como pulado, com o motivo.
        test.skip(
          true,
          `password grant indisponível para a persona semeada (${erro.message}); ` +
            "defina SUPABASE_ANON_KEY/NEXT_PUBLIC_SUPABASE_ANON_KEY (ou BIVAQUE_VISUAL_PASSWORD) " +
            "para habilitar este caso",
        )
      }
      throw erro
    }

    await page.emulateMedia({ colorScheme: "light" })
    await page.goto(ROTA_DA_ENTRADA)

    // Quem já é membro não repete a entrada: a tela devolve a pessoa ao Início.
    await expect(page).toHaveURL(/\/app\/inicio$/, { timeout: 30_000 })
    await expect(
      page.getByRole("heading", { level: 1, name: /Sua rede em/ }),
      "membro autenticado em /app/entrar deveria terminar no Início",
    ).toBeVisible({ timeout: 30_000 })
    await capturarNoClaro(page, projeto, "membro-inicio")
  })

  // Fecha o achado (b) da revisão de 10/11: o caso antigo só comparava "a cor
  // escura é diferente da clara", e captura sozinha não prova acessibilidade.
  // Aqui a porta é medida no navegador: contraste WCAG por texto, ordem de
  // tabulação com foco visível e alvo de toque de 44 px — e a captura do tema
  // claro continua, como evidência visual do mesmo ponto.
  test("porta no tema claro: contraste, foco de teclado e alvos de 44 px", async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000)
    const projeto = testInfo.project.name

    await page.emulateMedia({ colorScheme: "light" })
    await page.goto(ROTA_DA_ENTRADA)
    await expect(
      page.getByRole("heading", { level: 1, name: "A comunidade militar da sua cidade." }),
      "O build servido em /app/entrar não é a entrada real (TelaDeEntrada).",
    ).toBeVisible({ timeout: 20_000 })

    // Contraste no estilo COMPUTADO, com os tokens do tema claro: 4,5:1 no
    // texto comum e 3:1 no texto grande. O logo é logotipo (isento) e fica fora.
    const medidas = await medirContrastes(
      page,
      // A porta v3 é a Moldura da Conta (`.f01-etapa`), não a antiga `.f01-porta`.
      ".f01-etapa h1, .f01-etapa p, .f01-etapa button, .f01-etapa a",
    )
    expect(
      medidas.length,
      "a porta precisa ter texto medível no tema claro",
    ).toBeGreaterThanOrEqual(6)
    const abaixoDoMinimo = medidas.filter((medida) => medida.razao < medida.minimo)
    expect(
      abaixoDoMinimo,
      `contraste abaixo do mínimo no tema claro: ${JSON.stringify(abaixoDoMinimo)}`,
    ).toEqual([])

    // Tab de verdade: a porta tem três provedores, o código do convite, a Ajuda
    // e a caixa de aceite — todos distintos e com sinal de foco visível.
    const focos = await percorrerFocoComTab(page, 8)
    expect(focos.length, "a porta precisa ter foco alcançável por Tab").toBeGreaterThanOrEqual(5)
    expect(
      new Set(focos.map((foco) => foco.rotulo)).size,
      `a ordem de Tab repetiu controle: ${JSON.stringify(focos)}`,
    ).toBeGreaterThanOrEqual(5)
    const semSinal = focos.filter((foco) => !foco.comIndicador)
    expect(semSinal, `foco sem contorno visível: ${JSON.stringify(semSinal)}`).toEqual([])

    // Alvo de toque: 44x44 nos dois eixos. A caixa de aceite, os três links
    // legais dentro do rótulo e o link "Ajuda" moram dentro de uma frase e são
    // a exceção de alvo em linha (WCAG 2.5.8).
    const pequenos = await alvosMenoresQue(
      page,
      ".f01-etapa button, .f01-etapa input:not([type=hidden]):not([type=checkbox]), " +
        ".f01-etapa select, .f01-etapa textarea, " +
        ".f01-etapa a[href]:not(p a):not(label a)",
    )
    expect(pequenos, `alvos menores que 44 px: ${JSON.stringify(pequenos)}`).toEqual([])

    // A prova visual do mesmo ponto no tema claro, no diretório de capturas.
    await capturarNoClaro(page, projeto, "porta-acessibilidade")
  })
})
