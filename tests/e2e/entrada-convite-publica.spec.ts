import { expect, test } from "@playwright/test"
import { seedSession } from "./helpers/session"

// O Next registra o service worker na primeira carga. Uma chamada feita enquanto
// ele assume o controle não passa pelo page.route — a resposta real chega no
// lugar do dublê e a entrada fica presa. Bloquear o worker durante o teste
// remove essa corrida sem mudar o produto.
test.use({ serviceWorkers: "block" })

// PORT-006 (lote 4 da entrada), ADR-20261022-entrada-do-prototipo itens 2, 6 e 7:
// as três rotas que precisam funcionar SEM sessão — o convite de familiar, a
// conta apagada e a Ajuda — e o que a Ajuda só mostra para quem entrou.
//
// Os specs rodam contra o servidor de produção do Playwright (127.0.0.1:3000)
// com o seed de desenvolvimento: o pgTAP do código (limite de tentativas,
// negativo de e-mail) fica em supabase/tests/family-invite-code.sql, que é onde
// ele tem banco sem seed para criar as tentativas.

test.describe("entrada pública — sem sessão", () => {
  test("a conta apagada é uma página pública e oferece a volta", async ({ page }) => {
    // Given alguém que acabou de pedir a exclusão e perdeu a sessão
    await page.goto("/conta-apagada")

    // Then a página abre (não o /login) com o texto do protótipo
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sua conta foi apagada.")
    await expect(page.getByText("Obrigado por ter feito parte.")).toBeVisible()

    // And a única ação leva para casa
    const voltar = page.getByRole("link", { name: "Voltar ao início" })
    await expect(voltar).toHaveAttribute("href", "/")
  })

  // SEC-017: a tela antiga /convite saiu da web. O link antigo leva o código à
  // porta do app (o fluxo inteiro está em f01-entrada-real.spec.ts); aqui só
  // status e Location.
  test("o link antigo do convite responde 307 para a porta do app, com o código", async () => {
    const base = process.env["APP_URL"] ?? "http://127.0.0.1:3000"
    const comCodigo = await fetch(`${base}/convite?codigo=7k4m-9qrt`, { redirect: "manual" })
    expect(comCodigo.status).toBe(307)
    const destino = new URL(comCodigo.headers.get("location") ?? "", base)
    expect(destino.pathname).toBe("/app/entrar")
    expect(destino.searchParams.get("convite")).toBeTruthy()

    const semCodigo = await fetch(`${base}/convite?legado=1`, { redirect: "manual" })
    expect(semCodigo.status).toBe(307)
    expect(new URL(semCodigo.headers.get("location") ?? "", base).pathname).toBe("/app/entrar")
  })

  test("a Ajuda abre sem login, com as perguntas e o e-mail de contato", async ({ page }) => {
    // Given quem não consegue entrar
    await page.goto("/ajuda")

    // Then a página abre, com os quatro assuntos do protótipo
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ajuda")
    for (const topic of ["Conta e entrada", "Comunidade", "Anúncios e negócios", "Segurança"]) {
      await expect(page.getByRole("heading", { name: topic })).toBeVisible()
    }

    // And a pergunta sobre o convite explica o caminho novo (a resposta abre
    // ao tocar na pergunta, como no protótipo)
    await page.getByText("Sou cônjuge ou dependente. Como entro?").click()
    await expect(page.getByText("Pelo convite de quem é militar", { exact: false })).toBeVisible()

    // And "Meus chamados" é de quem tem conta
    await expect(page.getByRole("heading", { name: "Meus chamados" })).toHaveCount(0)

    // And o contato de quem está fora é o e-mail do suporte
    const contato = page.getByRole("link", { name: "Fale com a gente" })
    await expect(contato).toHaveAttribute("href", /^mailto:/)
  })

  test("as páginas legais continuam públicas e na pele da entrada", async ({ page }) => {
    for (const [path, title, header] of [
      [
        "/privacidade",
        "Política de privacidade",
        "Versão 3 · atualizada em 25 de dezembro de 2026",
      ],
      ["/termos-de-uso", "Termo de Uso", "Versão 1 · 25 de novembro de 2026"],
      ["/codigo-de-conduta", "Código de conduta", "Versão 3 · 25 de novembro de 2026"],
    ] as const) {
      await page.goto(path)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title)
      // O documento vem da fonte versionada: o cabeçalho com a versão aparece
      // sem os asteriscos de markdown.
      await expect(page.getByText(header, { exact: false })).toBeVisible()
      await expect(page.getByText("**Versão", { exact: false })).toHaveCount(0)
    }
  })

  test("a raiz é a página inicial, com o link para entrar", async ({ page }) => {
    await page.goto("/")
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "O app das famílias militares",
      }),
    ).toBeVisible()
    await expect(page.getByRole("link", { name: "Entrar", exact: true }).first()).toHaveAttribute(
      "href",
      "/login",
    )
  })
})

test.describe("Ajuda com sessão", () => {
  test.beforeEach(async ({ context }) => {
    await seedSession(context)
  })

  test("mostra Meus chamados para quem entrou", async ({ page }) => {
    await page.goto("/ajuda")

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ajuda")
    await expect(page.getByRole("heading", { name: "Meus chamados" })).toBeVisible()
    // A persona do seed não tem chamado: vazio de verdade, com frase própria.
    await expect(page.getByText("Nenhum chamado ainda", { exact: false })).toBeVisible()
    await expect(
      page.getByText("Não foi possível carregar seus chamados", { exact: false }),
    ).toHaveCount(0)
  })
})
