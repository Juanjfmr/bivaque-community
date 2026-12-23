/* Reprova palavra partida no meio ("uma letra por linha") na vitrine do design system.
   Precisa de navegador, por isso fica fora do vitest. Com o Vite de pé:
   node apps/app/tests/ds-quebra.mjs http://localhost:5173/app/dev/ds
   CHROMIUM_PATH aponta outro navegador quando o do Playwright não está instalado. */
import { chromium } from "playwright"

const url = process.argv[2] ?? "http://localhost:5173/app/dev/ds"
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
let falhas = 0
for (const [largura, altura, letra] of [
  [375, 812, 100],
  [375, 812, 200],
  [1366, 800, 100],
]) {
  const page = await browser.newPage({ viewport: { width: largura, height: altura } })
  await page.goto(url, { waitUntil: "networkidle" })
  await page.addStyleTag({ content: `html{font-size:${letra}%!important}` })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(500)
  const partidas = await page.evaluate(() => {
    const achadas = []
    const nos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const faixa = document.createRange()
    for (let no = nos.nextNode(); no; no = nos.nextNode()) {
      const pai = no.parentElement
      if (!pai.checkVisibility() || pai.closest(".sr-only, style, script")) continue
      // hífen é ponto de quebra legítimo
      for (const palavra of no.data.matchAll(/[^\s\-–—/]+/g)) {
        faixa.setStart(no, palavra.index)
        faixa.setEnd(no, palavra.index + palavra[0].length)
        const linhas = new Set([...faixa.getClientRects()].map((r) => Math.round(r.top)))
        if (linhas.size < 2) continue
        // só vale partir a palavra que não cabe numa linha do bloco inteiro da tela
        const medida = document.createElement("span")
        medida.textContent = palavra[0]
        medida.style.cssText = "position:absolute;white-space:nowrap;visibility:hidden"
        pai.append(medida)
        const cabe = medida.getBoundingClientRect().width <= innerWidth / 2
        medida.remove()
        if (cabe) achadas.push(`${palavra[0]} (${pai.closest("section")?.id || pai.tagName})`)
      }
    }
    return achadas
  })
  const rolagem = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  console.log(
    `${largura}px ${letra}%: ${partidas.length} palavra(s) partida(s), sobra ${rolagem}px`,
  )
  for (const p of partidas) console.log(`  ${p}`)
  falhas += partidas.length + (rolagem > 0 ? 1 : 0)
  await page.close()
}
await browser.close()
process.exit(falhas ? 1 : 0)
