import assert from "node:assert/strict"
import { test } from "@playwright/test"
import { build } from "esbuild"

// Componente real; somente o transporte Supabase e next/image são substituídos.
// Sem banco, credenciais reais ou servidor de desenvolvimento.
const bundle = await build({
  stdin: {
    contents: `import React from "react"
      import { createRoot } from "react-dom/client"
      import { OperatorMfa } from "./apps/web/app/(admin)/operator-mfa"
      createRoot(document.getElementById("root")).render(
        React.createElement(OperatorMfa, {factorId: window.initialFactor, startedFactorId: window.startedFactor}))`,
    resolveDir: process.cwd(),
    loader: "tsx",
  },
  bundle: true,
  write: false,
  platform: "browser",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "synthetic-mfa",
      setup(builder) {
        builder.onResolve({ filter: /lib\/supabase\/client$/ }, () => ({
          path: "auth",
          namespace: "fixture",
        }))
        builder.onResolve({ filter: /^next\/image$/ }, () => ({
          path: "image",
          namespace: "fixture",
        }))
        builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
          contents:
            path === "image"
              ? `import React from "react"; export default function Image({unoptimized, ...props}) { return React.createElement("img", props) }`
              : `export function createBrowserClient() { return { auth: { mfa: {
          listFactors: async () => ({data: {totp: [], all: []}, error: null}),
          enroll: async () => { window.calls.push("enroll"); return {data: {id: "synthetic-factor", totp: {
            qr_code: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E", secret: "SYNTHETIC-MANUAL-CODE", // fixture example.invalid
            uri: "otpauth://totp/Bivaque:teste@example.invalid?secret=SYNTHETIC-MANUAL-CODE&issuer=Bivaque"
          }}, error: null} },
          challengeAndVerify: async (args) => { window.calls.push(args); return {error: window.verifyOk ? null : {message: "private-provider-details", code: "mfa_verification_failed"}} }
        } } } }`,
          loader: "js",
          resolveDir: process.cwd(),
        }))
      },
    },
  ],
})

test("MFA: cadastro, desafio, validação e falha sem segredo em logs", async ({ browser }) => {
  for (const initialFactor of [null, "verified-factor"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const logs = []
    page.on("console", (message) => logs.push(message.text()))
    page.on("pageerror", (error) => logs.push(error.message))
    await page.setContent('<html lang="pt-BR"><body><div id="root"></div></body></html>')
    await page.evaluate((factor) => {
      window.initialFactor = factor
      window.calls = []
    }, initialFactor)
    await page.addScriptTag({ content: bundle.outputFiles[0].text })
    if (!initialFactor) {
      await page.getByRole("button", { name: "Cadastrar autenticador" }).click()
      await page.getByAltText("QR de cadastro no autenticador").waitFor()
      assert.equal(await page.getByText("SYNTHETIC-MANUAL-CODE").count(), 1)
      assert.match(
        await page.getByRole("link", { name: "Abrir no autenticador" }).getAttribute("href"),
        /^otpauth:\/\/totp\/Bivaque/,
      )
      await page.getByRole("button", { name: "Copiar chave" }).waitFor()
    } else {
      assert.equal(await page.getByRole("button", { name: "Cadastrar autenticador" }).count(), 0)
      assert.equal(await page.getByRole("img").count(), 0)
    }
    const input = page.getByLabel("Código do autenticador (6 dígitos, obrigatório)")
    await input.fill("123")
    await page.getByRole("button", { name: "Confirmar acesso" }).click()
    assert.equal(await input.evaluate((element) => element.validity.valid), false)
    assert.equal(
      (await page.evaluate(() => window.calls)).filter((call) => typeof call === "object").length,
      0,
    )
    await input.fill("012345")
    await page.getByRole("button", { name: "Confirmar acesso" }).click()
    await page.getByRole("alert").filter({ hasText: "Código recusado" }).waitFor()
    assert.equal(await input.inputValue(), "")
    assert.equal(await input.evaluate((element) => element === document.activeElement), true)
    assert.deepEqual(await page.evaluate(() => window.calls.at(-1)), {
      factorId: initialFactor ?? "synthetic-factor",
      code: "012345",
    })
    assert.equal(
      (await page.locator("body").innerText()).includes("private-provider-details"),
      false,
    )
    assert.equal(
      logs.some((message) => /SYNTHETIC-MANUAL-CODE|012345|private-provider-details/.test(message)),
      false,
    )
    await page.evaluate(() => {
      window.verifyOk = true
    })
    await input.fill("012345")
    await Promise.all([
      page.waitForEvent("framenavigated"),
      page.getByRole("button", { name: "Confirmar acesso" }).click(),
    ])
    assert.equal(await page.getByText("SYNTHETIC-MANUAL-CODE").count(), 0)
    await page.close()
  }
})

test("MFA: recarregar no meio do cadastro mantém a chave e só troca a pedido", async ({
  browser,
}) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.setContent('<html lang="pt-BR"><body><div id="root"></div></body></html>')
  await page.evaluate(() => {
    window.initialFactor = null
    window.startedFactor = "started-factor"
    window.calls = []
  })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  await page.getByText("Você já começou o cadastro").waitFor()
  assert.equal(await page.getByRole("button", { name: "Cadastrar autenticador" }).count(), 0)
  await page.getByLabel("Código do autenticador (6 dígitos, obrigatório)").fill("012345")
  await page.getByRole("button", { name: "Confirmar acesso" }).click()
  await page.getByRole("alert").filter({ hasText: "Código recusado" }).waitFor()
  assert.deepEqual(await page.evaluate(() => window.calls), [
    { factorId: "started-factor", code: "012345" },
  ])
  await page.getByRole("button", { name: "começar com outra chave" }).click()
  await page.getByText("SYNTHETIC-MANUAL-CODE").waitFor()
  assert.equal(await page.getByText("Você já começou o cadastro").count(), 0)
  assert.equal(await page.evaluate(() => window.calls.at(-1)), "enroll")
  await page.close()
})
