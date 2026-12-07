// scripts/captura-beta.mjs
// Uso: node scripts/captura-beta.mjs <lote> <antes|depois> <rota1,rota2,...>
// Ex.: node scripts/captura-beta.mjs lote-04-comunidade depois /app/inicio,/app/comunidade

import fs from "node:fs"
import path from "node:path"
import { chromium } from "@playwright/test"

const [lote, fase, rotasArg] = process.argv.slice(2)
if (!lote || !fase || !rotasArg) {
  console.error("Uso: node scripts/captura-beta.mjs <lote> <antes|depois> <rota1,rota2>")
  process.exit(1)
}

const baseUrl = process.env.BIVAQUE_BASE_URL ?? "http://127.0.0.1:3000"
const rotas = rotasArg
  .split(",")
  .map((r) => r.trim())
  .filter(Boolean)
const viewports = [
  { nome: "375x812", width: 375, height: 812 },
  { nome: "1440x900", width: 1440, height: 900 },
]

const outDir = path.resolve(".visual", "beta", lote, fase)
fs.mkdirSync(outDir, { recursive: true })

const browser = await chromium.launch({ headless: true })
const relatorio = []

try {
  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      colorScheme: "light",
      reducedMotion: "reduce",
      ...(process.env.PLAYWRIGHT_STORAGE_STATE
        ? { storageState: process.env.PLAYWRIGHT_STORAGE_STATE }
        : {}),
    })
    const page = await context.newPage()

    for (const rota of rotas) {
      const slug = rota.replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9_-]+/g, "_") || "raiz"
      const url = `${baseUrl}${rota.startsWith("/") ? rota : `/${rota}`}`

      await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(300)

      const metricas = await page.evaluate(() => {
        const overflowPx = Math.max(
          0,
          Math.ceil(document.documentElement.scrollWidth - window.innerWidth),
        )
        const alvosPequenos = Array.from(
          document.querySelectorAll("button, a, [role='button'], input, select"),
        )
          .filter((el) => {
            const style = window.getComputedStyle(el)
            const rect = el.getBoundingClientRect()
            return (
              style.visibility !== "hidden" &&
              style.display !== "none" &&
              rect.width > 0 &&
              rect.height > 0 &&
              (rect.width < 44 || rect.height < 44)
            )
          })
          .slice(0, 10)
          .map((el) => {
            const r = el.getBoundingClientRect()
            return {
              tag: el.tagName.toLowerCase(),
              texto: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 32),
              w: Math.round(r.width),
              h: Math.round(r.height),
            }
          })

        return { overflowPx, alvosPequenos }
      })

      const arquivo = path.join(outDir, `${slug}__${vp.nome}.png`)
      await page.screenshot({ path: arquivo, fullPage: true })
      relatorio.push({ rota, viewport: vp.nome, arquivo, ...metricas })
    }

    await context.close()
  }
} finally {
  await browser.close()
}

fs.writeFileSync(path.join(outDir, "relatorio.json"), JSON.stringify(relatorio, null, 2))
console.log(JSON.stringify(relatorio, null, 2))

const comOverflow = relatorio.filter((r) => r.overflowPx > 0)
if (comOverflow.length > 0) {
  console.error(`FALHA VISUAL: overflow horizontal em ${comOverflow.length} captura(s).`)
  process.exit(2)
}
