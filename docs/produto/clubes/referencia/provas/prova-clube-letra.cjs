/* Área do sócio em 320, 375 e 430 px e com a letra em 200%: acusa rolagem lateral, texto cortado e alvo menor que 44 px. */
const { chromium } = require("playwright")
const U = process.env.APP_URL || "http://127.0.0.1:4871/", K = "bivaque-prototipo-v4", pasta = process.argv[2]
let ruim = 0
const TELAS = ["inicio", "reservar", "espaco:quadra", "espaco:salao", "reservas", "convidar", "agenda", "agenda:jogos", "agenda:aulas", "cardapio", "mensalidade", "mais", "avisos", "carteirinha", "familia", "falar", "entrar"]
const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}` }
const dados = { base: d(0), reservas: [{ id: "a", espaco: "bosque", data: d(4), ini: "10:00", fim: "15:00", pessoas: 12, estado: "esperando" }, { id: "b", espaco: "quadra", data: d(5), ini: "19:00", fim: "20:00", pessoas: 10, estado: "confirmada" }], convites: [{ id: "c", nome: "Maximiliana Albuquerque Cavalcanti", data: d(4), ligado: "r:a", codigo: "ABCD-2345", estado: "ativo" }], presencas: { manha: ["eu", "clara"] }, inscricoes: [{ turma: "natacao", quem: "clara", estado: "dentro" }, { turma: "futsal", quem: "clara", estado: "espera" }], lidos: [], mensagens: [{ id: "m", protocolo: "123456", assunto: "Algo quebrado no clube", texto: "A rede da quadra de areia soltou.", em: Date.now() }] }
const folhas = { inicio: [/Churrasqueira do bosque/, /Piscina fechada/], convidar: ["Novo convite", /Maximiliana/], agenda: [/Noite dos associados/], "agenda:jogos": [/^Futsal/], "agenda:aulas": [/^Ver inscrição$/], familia: ["Pedir renovação"], falar: ["Nova mensagem"], entrar: [/Clube da Serra/] }
const medir = () => {
  const m = document.querySelector(".moldura"), W = m.clientWidth, r = []
  const topo = document.querySelector('[role=dialog]') || [...document.querySelectorAll(".absolute.inset-0.z-10")].at(-1)
  for (const el of topo.querySelectorAll("*")) {
    const c = getComputedStyle(el), b = el.getBoundingClientRect()
    if (!b.width || !b.height || el.closest(".sr-only") || c.visibility === "hidden") continue
    const rola = el.closest(".overflow-x-auto")
    if (!rola && (b.right > W + 1 || b.left < -1)) r.push("fora: " + el.tagName + " " + (el.textContent || "").slice(0, 30))
    if (/auto|scroll/.test(c.overflowY) && !el.classList.contains("overflow-x-auto") && el.scrollWidth > el.clientWidth + 1) r.push("rola de lado: " + el.className.slice(0, 40))
    if (el.children.length === 0 && el.textContent.trim().length > 1 && !el.closest(".ms") && el.scrollWidth > el.clientWidth + 1 && c.display !== "inline" && !["SELECT", "OPTION", "TEXTAREA"].includes(el.tagName)) r.push("cortado: " + el.textContent.slice(0, 40))
    if (el.matches("button,[role=button],select,input:not([type=file])") && !el.closest("label") && b.height < 43.5 && !el.hidden && el.getAttribute("aria-hidden") !== "true" && c.position !== "fixed") r.push(`alvo ${Math.round(b.height)}: ` + (el.getAttribute("aria-label") || el.textContent).slice(0, 30))
  }
  return [...new Set(r)]
}
;(async () => {
  const b = await chromium.launch()
  await Promise.all([[320], [375], [430], [360, "200%"]].map(async ([w, letra]) => {
    const cx = await b.newContext({ viewport: { width: w, height: 740 }, reducedMotion: "reduce" })
    await Promise.all([0, 1, 2].map(async (parte) => { for (const id of TELAS.filter((_, i) => i % 3 === parte)) {
      const pg = await b.newContext({ viewport: { width: w, height: 740 }, reducedMotion: "reduce" }); const p = await pg.newPage()
      await p.addInitScript(([k, s, l]) => { localStorage.setItem(k, JSON.stringify(s)); if (l) document.documentElement.style.fontSize = l }, [K, { schema: 4, primeiraVez: false, visitas: 3, visitante: false, bairro: "Centro", nome: "Ana Campos", verificado: "email", aba: "explorar", pilha: [{ k: 0, tipo: "negocios" }, { k: 1, tipo: "clube", id: id.split(":")[0], alvo: id.split(":")[1] }], clube: { atual: "lago", vinculos: [{ clube: "lago", categoria: "ativa", numero: "004821", validade: d(200), estado: "ativo" }], dados: { lago: dados } } }, letra])
      await p.goto(U); if (letra) await p.addStyleTag({ content: `html{font-size:${letra}!important}` }); await p.waitForTimeout(900)
      const ver = async (n) => { const r = await p.evaluate(medir); if (r.length) { ruim++; console.log(`FAIL ${w}${letra || ""} ${n}: ${r.slice(0, 6).join(" ; ")}`) } else console.log(`PASS ${w}${letra || ""} ${n}`); if (pasta) await p.screenshot({ path: `${pasta}/L${w}${letra ? "x2" : ""}-${n.replace(":", "-")}.png` }) }
      await ver(id)
      for (const [i, n] of (folhas[id] || []).entries()) {
        await p.getByRole("button", { name: n }).and(p.locator("css=*:not([inert] *)")).filter({ visible: true }).first().click(); await p.waitForTimeout(500); await ver(id + "-folha" + i); await p.goBack(); await p.waitForTimeout(400)
      }
      await p.close()
    } }))
  }))
  await b.close(); console.log("ruins " + ruim); process.exit(ruim ? 1 : 0)
})().catch((e) => { console.log("PAROU " + e.message); process.exit(1) })
