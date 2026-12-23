/* Área do sócio: percorre cada tarefa, volta pelo aparelho em cada tela e acusa erro no console.
   node ferramentas/prova-clube.cjs [pasta das capturas]   (APP_URL aponta para o dist servido) */
const { chromium } = require("playwright")
const U = process.env.APP_URL || "http://127.0.0.1:4871/", K = "bivaque-prototipo-v4", pasta = process.argv[2]
let ruim = 0
const ok = (c, t) => { if (!c) ruim++; console.log((c ? "PASS " : "FAIL ") + t) }
const hoje = new Date()
const dia = (n) => { const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` }
const base = { schema: 4, primeiraVez: false, visitas: 3, visitante: false, bairro: "Centro", nome: "Ana Campos", verificado: "email", aba: "explorar" }
const jornadas = {
  async reservar({ p, t, volta, foto, abrir }) {
    await abrir("Sócio de um clube"); await foto("01-inicio")
    await t("button", "Reservar").click(); await p.waitForTimeout(500); await foto("02-reservar"); await t("button", /^Quadra poliesportiva/).click(); await p.waitForTimeout(600); await foto("02b-espaco")
    const dias = p.getByRole("radiogroup", { name: "Dia" }).getByRole("radio")
    const antes = await dias.first().getAttribute("aria-checked")
    await p.getByRole("radiogroup", { name: "Dia" }).evaluate((el) => el.scrollBy(400, 0)); await p.waitForTimeout(200)
    ok(antes === await dias.first().getAttribute("aria-checked"), "deslizar os dias não troca o dia escolhido")
    ok(await p.getByRole("button", { name: "Revisar reserva" }).isDisabled(), "sem horário não dá para revisar")
    let n = 10
    for (; n < 25; n++) { await dias.nth(n).click(); if (await p.getByRole("radiogroup", { name: "Horário" }).getByRole("radio", { disabled: false }).count() && await p.getByRole("radiogroup", { name: "Horário" }).getByRole("radio", { name: /ocupado/ }).count()) break }
    ok(await p.getByRole("radio", { name: /ocupado/ }).first().isDisabled(), "horário ocupado não aceita toque")
    await p.getByRole("radiogroup", { name: "Horário" }).getByRole("radio", { disabled: false }).first().click()
    await foto("03-reservar-escolhido")
    await p.getByRole("button", { name: "Revisar reserva" }).click(); await p.waitForTimeout(500); await foto("04-revisar")
    await p.getByRole("button", { name: "Confirmar reserva" }).click(); await p.waitForTimeout(400)
    ok(await p.getByRole("heading", { name: "Reserva confirmada" }).count() === 1, "reserva confirmada"); await foto("05-confirmada")
    await p.getByRole("button", { name: "Pronto" }).click(); await p.waitForTimeout(700)
    ok(await t("heading", "Reservar").first().isVisible(), "Pronto volta aos espaços")
    await t("button", /^Minhas reservas/).click(); await p.waitForTimeout(500); await foto("06-reservas")
    const quadras = () => t("button", /Quadra poliesportiva/).count()
    ok(await quadras() === 2, "a nova reserva entra na lista")
    await t("button", /Quadra poliesportiva/).last().click(); await p.waitForTimeout(500); await foto("07-reserva-detalhe")
    await p.getByRole("button", { name: "Cancelar reserva" }).click(); await p.waitForTimeout(400); await foto("08-cancelar")
    await volta(); ok(await p.getByRole("alertdialog").count() === 0 && await p.getByRole("button", { name: "Cancelar reserva" }).count() === 1, "voltar fecha só a confirmação")
    await p.getByRole("button", { name: "Cancelar reserva" }).click(); await p.waitForTimeout(400)
    await p.getByRole("alertdialog").getByRole("button", { name: "Cancelar reserva" }).click(); await p.waitForTimeout(800)
    ok(await quadras() === 1, "cancelada sai das próximas")
    await p.getByRole("button", { name: "Desfazer" }).click(); await p.waitForTimeout(400)
    ok(await quadras() === 2, "desfazer traz a reserva de volta")
    await volta(); ok(await t("heading", "Reservar").first().isVisible(), "voltar de Minhas reservas"); await t("button", "Agenda").click(); await p.waitForTimeout(400); await volta(); ok(await t("heading", "Clube do Lago").isVisible(), "voltar de uma aba cai no início do clube")
    await volta(); ok(await t("button", "Explorar").isVisible(), "voltar do início sai do clube")
  },
  async limites({ p, t, abrir }) {
    await abrir("Sócio de um clube"); await t("button", "Reservar").click(); await p.waitForTimeout(400)
    const entrar = async () => { if (!await p.getByRole("radiogroup", { name: "Dia" }).count()) { await t("button", /^Salão de eventos/).click(); await p.waitForTimeout(600) } }
    const fazer = async (n) => {
      await entrar()
      await p.getByRole("radiogroup", { name: "Dia" }).getByRole("radio").nth(n).click()
      const h = p.getByRole("radiogroup", { name: "Horário" }).getByRole("radio", { disabled: false })
      if (!await h.count()) return null
      await h.first().click(); await p.getByRole("button", { name: "Revisar reserva" }).click(); await p.waitForTimeout(400)
      await p.getByRole("button", { name: "Enviar pedido" }).click(); await p.waitForTimeout(300)
      const erro = await p.getByRole("alert").allTextContents()
      const feito = await p.getByRole("heading", { name: "Pedido enviado" }).count()
      await p.goBack(); await p.waitForTimeout(500)
      return feito ? "" : erro.join(" ")
    }
    /* domingo a sábado de uma semana inteira à frente */
    const dom = 7 + (7 - hoje.getDay()) % 7
    const r = []
    for (let i = 0; i < 7; i++) r.push(await fazer(dom + i))
    ok(r.filter((x) => x === "").length === 2 && r.some((x) => x && x.includes("por semana")), "só duas reservas por semana: " + JSON.stringify(r))
    const s = []
    for (let i = 7; i < 14 && dom + i < 31; i++) s.push(await fazer(dom + i))
    ok(s.some((x) => x && x.includes("4 reservas")), "só quatro reservas futuras")
  },
  async convites({ p, t, foto, abrir }) {
    await abrir("Sócio de um clube"); await t("button", /^Mais/).click(); await p.waitForTimeout(400); await t("button", /^Convidar/).click(); await p.waitForTimeout(500); await foto("09-convidar")
    await p.getByRole("button", { name: "Novo convite" }).click(); await p.waitForTimeout(500); await foto("10-novo-convite")
    await p.getByRole("button", { name: "Criar convite" }).click(); ok(await p.getByText("Escreva o nome da pessoa.").count() === 1, "convite sem nome é recusado")
    let feitos = 0
    for (; feitos < 12; feitos++) {
      if (await p.getByRole("button", { name: "Criar convite" }).isDisabled()) break
      await p.getByLabel("Nome do convidado").fill("Convidado " + "ABCDEFGHIJKL"[feitos]); await p.getByRole("button", { name: "Criar convite" }).click(); await p.waitForTimeout(250)
      if (!feitos) { await p.waitForTimeout(300); await foto("11-convite"); ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test((await p.locator(".tracking-widest").last().textContent()).trim()), "o código do convite só tem letras e números") }
      await p.goBack(); await p.waitForTimeout(350)
      if (await p.getByLabel("Nome do convidado").count() === 0) { await p.getByRole("button", { name: "Novo convite" }).click(); await p.waitForTimeout(450) }
    }
    ok(feitos === 10, "dez convites e a cota acaba: " + feitos); await foto("12-cota-acabou")
    const prox = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 3)
    const d = Math.round((prox - new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())) / 864e5)
    if (d <= 30) { await p.getByLabel("Dia da visita").fill(dia(d)); ok(!await p.getByRole("button", { name: "Criar convite" }).isDisabled(), "o mês que vem tem cota própria") }
    await p.goBack(); await p.waitForTimeout(500); await foto("13-convites-cheio")
    await t("button", /Convidado A/).click(); await p.waitForTimeout(500); await p.getByRole("button", { name: "Cancelar convite" }).click(); await p.waitForTimeout(600)
    ok(await p.getByText(/1 convite disponível/).filter({ visible: true }).count() === 1, "cancelar devolve o convite")
    await p.getByRole("button", { name: "Desfazer" }).click(); await p.waitForTimeout(300)
    ok(await p.getByText(/convites de .* acabaram/).filter({ visible: true }).count() === 1, "desfazer gasta de novo")
  },
  async programa({ p, t, volta, foto, abrir }) {
    await abrir("Sócio de um clube")
    await t("button", "Agenda").click(); await p.waitForTimeout(500); await foto("14-eventos")
    await t("button", /Oficina de pipas/).click(); await p.waitForTimeout(500); ok(await p.getByRole("button", { name: "Participar" }).count() === 0, "evento lotado não aceita"); await volta()
    await t("button", /Manhã em família/).click(); await p.waitForTimeout(500)
    await p.getByRole("checkbox", { name: "Clara Campos" }).click(); await foto("15-evento")
    await p.getByRole("button", { name: "Participar" }).click(); await p.waitForTimeout(600)
    ok(await p.getByText("2 pessoas vão").filter({ visible: true }).count() === 1, "duas pessoas vão")
    await t("button", /Manhã em família/).click(); await p.waitForTimeout(500); await p.getByRole("button", { name: "Desistir" }).click(); await p.waitForTimeout(600)
    ok(await p.getByText("2 pessoas vão").filter({ visible: true }).count() === 0, "desistir tira a família")
    await p.getByRole("radio", { name: "Aulas" }).click(); await p.waitForTimeout(500); await foto("16-esportes")
    await t("button", /^Inscrever$/).last().click(); await p.waitForTimeout(500)
    ok(await p.getByText("Turma para 6 a 12 anos").count() === 2, "a idade barra os adultos")
    await p.getByRole("button", { name: "Pôr na espera: Clara Campos" }).click(); await p.waitForTimeout(300)
    ok(await p.getByText("Na lista de espera").count() === 1, "turma cheia vai para a espera"); await foto("17-turma"); await volta(); await volta()
    await t("button", /^Mais/).click(); await p.waitForTimeout(400); await t("button", /^Avisos do clube/).click(); await p.waitForTimeout(500); await foto("18-avisos")
    await t("button", /Piscina fechada/).click(); await p.waitForTimeout(500); await foto("19-aviso"); await volta()
    ok(await p.getByText("1 aviso novo").filter({ visible: true }).count() >= 1, "aviso aberto fica lido"); await volta()
  },
  async vinculo({ p, t, volta, foto, abrir }) {
    await abrir("Associação vencida"); await foto("20-vencido")
    await t("button", "Reservar").click(); await p.waitForTimeout(400); await t("button", /^Quadra poliesportiva/).click(); await p.waitForTimeout(600); ok(await t("button", "Renovar para reservar").isVisible(), "vencido não reserva"); await foto("21-vencido-reservar"); await volta(); await volta()
    await t("button", "Convidar").click(); await p.waitForTimeout(400); ok(await t("button", "Renovar para convidar").isVisible(), "vencido não convida"); await volta()
    await t("button", "Carteirinha").click(); await p.waitForTimeout(500); ok(await p.getByText("Carteirinha vencida.", { exact: false }).count() === 1, "carteirinha vencida"); await foto("22-carteirinha-vencida"); await volta()
    await t("button", "Renovar associação").click(); await p.waitForTimeout(500); await foto("23-renovar")
    await p.getByRole("button", { name: "Enviar pedido" }).click(); await p.waitForTimeout(300); ok(await p.getByRole("heading", { name: "Renovação enviada" }).count() === 1, "renovação enviada"); await p.getByRole("button", { name: "Pronto" }).click(); await p.waitForTimeout(500)
    ok(await p.getByText("Renovação em análise.").filter({ visible: true }).count() === 1, "início mostra a análise"); await foto("24-renovacao")
    await volta(); await abrir("O clube responde agora"); ok(await p.getByText("Renovação em análise.").count() === 0, "aprovado volta ao normal")
    await t("button", "Carteirinha").click(); await p.waitForTimeout(500); await foto("25-carteirinha"); await volta()
    await t("button", /^Mais/).click(); await p.waitForTimeout(400); await foto("25b-mais"); await t("button", "Família e associação").click(); await p.waitForTimeout(500); await foto("26-familia"); await volta()
    await t("button", "Falar com o clube").click(); await p.waitForTimeout(500); await foto("27-falar")
    await t("button", "Nova mensagem").click(); await p.waitForTimeout(500); await p.getByRole("button", { name: "Enviar" }).click(); ok(await p.getByText("Escolha o assunto.").count() === 1, "mensagem sem assunto é recusada")
    await p.getByLabel("Assunto").selectOption("Reservas"); await p.getByLabel("Mensagem").fill("Preciso mudar o horário da quadra."); await foto("28-mensagem")
    await p.getByRole("button", { name: "Enviar" }).click(); await p.waitForTimeout(700); ok(await p.getByText("Esperando resposta").count() === 1, "mensagem com protocolo")
    await t("button", /Protocolo/).click(); await p.waitForTimeout(500); await foto("29-protocolo"); await volta()
  },
  async entrada({ p, t, volta, foto, abrir }) {
    await abrir("Sem clube"); await t("button", /Entrar em um clube/).scrollIntoViewIfNeeded(); await foto("30-voce-sem-clube")
    await t("button", "Explorar").click(); await p.waitForTimeout(400); ok(await p.getByRole("region", { name: "Meu clube" }).count() === 0, "sem clube não há cartão no Explorar"); await t("button", "Você").last().click(); await p.waitForTimeout(400)
    await t("button", /Entrar em um clube/).click(); await p.waitForTimeout(500); await foto("31-entrar")
    await p.getByLabel("Buscar clube").fill("natal"); ok(await t("button", /Clube das Dunas/).count() === 1 && await t("button", /Clube da Serra/).count() === 0, "busca pela cidade"); await p.getByLabel("Buscar clube").fill("")
    await t("button", /Clube da Serra/).click(); await p.waitForTimeout(500); ok(await p.getByRole("radio", { name: /^Veterano/ }).count() === 1, "a categoria se chama Veterano"); await foto("32-pedir")
    await p.getByRole("radio", { name: /Veterano/ }).click(); await p.getByRole("button", { name: "Enviar pedido" }).click(); await p.waitForTimeout(400); ok(await p.getByRole("heading", { name: "Pedido enviado" }).count() === 1, "pedido enviado")
    await p.getByRole("button", { name: "Pronto" }).click(); await p.waitForTimeout(500); await foto("33-analise"); await volta()
    await abrir("O clube responde agora"); ok(await t("heading", "Clube da Serra").isVisible(), "aprovado abre o clube"); await volta()
    await abrir("Sócio de dois clubes"); const c = p.getByRole("region", { name: "Meu clube" }); await c.scrollIntoViewIfNeeded(); await foto("34-explorar-dois"); await c.getByRole("button").click(); await p.waitForTimeout(500); await foto("35-qual-clube")
    await p.getByRole("button", { name: /Clube da Serra/ }).click(); await p.waitForTimeout(700); ok(await t("heading", "Clube da Serra").isVisible(), "escolher abre o segundo clube"); await foto("36-serra")
  },
  async jogos({ p, t, volta, foto, abrir }) {
    await abrir("Sócio de um clube"); await t("button", "Jogos").click(); await p.waitForTimeout(500)
    await t("button", /^Vôlei de areia/).click(); await p.waitForTimeout(500); await p.getByRole("button", { name: "Entrar no jogo" }).click(); await p.waitForTimeout(500)
    ok(await t("button", /^Vôlei de areia.*Você joga/).count() === 1, "entrar no jogo")
    await t("button", /^Basquete/).click(); await p.waitForTimeout(500); ok(await p.getByRole("button", { name: "Jogo completo" }).isDisabled(), "jogo completo não aceita"); await volta(); await volta()
    ok(await t("button", /^É amanhã.*Vôlei de areia/).count() === 1, "o jogo vira o próximo no início"); await foto("40-inicio-jogo")
    await t("button", "Ver detalhes").click(); await p.waitForTimeout(500); await p.getByRole("button", { name: "Sair do jogo" }).click(); await p.waitForTimeout(500)
    ok(await t("button", /^Faltam 3 dias/).count() === 1, "sair do jogo devolve a reserva ao topo")
    await t("button", "Ver detalhes").click(); await p.waitForTimeout(500); await p.getByRole("button", { name: /Abrir o jogo/ }).click(); await p.waitForTimeout(400); await p.getByRole("button", { name: "Abrir o jogo", exact: true }).click(); await p.waitForTimeout(600)
    await t("button", "Ver detalhes").click(); await p.waitForTimeout(500); ok(await p.getByText("Jogo aberto: faltam 2 pessoas").count() === 1, "abrir o jogo da própria reserva"); await foto("41-jogo-aberto"); await volta()
  },
  async cantina({ p, t, volta, foto, abrir }) {
    await abrir("Sócio de um clube"); await t("button", "Cardápio").click(); await p.waitForTimeout(600)
    await p.getByRole("button", { name: "Pôr Feijoada" }).click(); await p.getByRole("button", { name: "Pôr Feijoada" }).click(); await p.getByRole("button", { name: "Pôr Água", exact: true }).click()
    await p.getByRole("button", { name: "Ver pedido, 3 itens, R$ 81" }).click(); await p.waitForTimeout(500); await p.getByRole("button", { name: "Fazer pedido" }).click(); await p.waitForTimeout(500)
    ok(await p.getByRole("heading", { name: /^Pedido \d{3}$/ }).count() === 1, "pedido feito com número"); await foto("42-pedido"); await p.getByRole("button", { name: "Pronto", exact: true }).click(); await p.waitForTimeout(500); ok(await p.getByRole("button", { name: /^Ver pedido/ }).count() === 0, "o carrinho esvazia"); await volta(); await volta()
    await abrir("O clube responde agora"); ok(await t("button", /Seu pedido está pronto/).count() === 1, "o início avisa que ficou pronto"); await foto("43-pronto")
    await t("button", /Seu pedido está pronto/).click(); await p.waitForTimeout(500); await volta(); ok(await t("button", /Seu pedido está pronto/).count() === 0, "visto, o aviso sai")
    await t("button", /^Mais/).click(); await p.waitForTimeout(400); await t("button", /^Mensalidade/).click(); await p.waitForTimeout(500); await t("button", "Copiar código Pix").click(); await p.waitForTimeout(400)
    ok(await p.getByText("Esperando o pagamento").filter({ visible: true }).count() >= 1, "copiar o código espera o pagamento"); await foto("44-mensalidade")
  },
  async varios({ p, t, volta, foto, abrir }) {
    await abrir("Sócio de um clube"); await t("button", /^Mais/).click(); await p.waitForTimeout(400); await t("button", /^Convidar/).click(); await p.waitForTimeout(500); await p.getByRole("button", { name: "Novo convite" }).click(); await p.waitForTimeout(500)
    for (const n of ["Pessoa Um", "Pessoa Dois"]) { await p.getByLabel("Nome do convidado").fill(n); await p.getByRole("button", { name: "Mais uma pessoa" }).click() }
    await p.getByLabel("Nome do convidado").fill("Pessoa Três"); await p.getByRole("button", { name: "Criar 3 convites" }).click(); await p.waitForTimeout(600)
    ok(await t("button", /^dez|^[a-z]{3}\d+Pessoa|Pessoa (Um|Dois|Três)/).count() === 3 && await p.getByText(/^7 convites disponíveis/).count() === 1, "três convites de uma vez")
    await volta(); await t("button", "Reservar").click(); await p.waitForTimeout(400); await t("button", /^Quadra de areia/).click(); await p.waitForTimeout(600)
    const dias = p.getByRole("radiogroup", { name: "Dia" }).getByRole("radio"), hs = p.getByRole("radiogroup", { name: "Horário" }).getByRole("radio", { disabled: false })
    let duas = false
    for (let n = 8; n < 20 && !duas; n++) { await dias.nth(n).click(); if (!await hs.count()) continue; await hs.first().click(); await p.waitForTimeout(80); duas = await p.getByRole("radio", { name: "2 horas" }).count() > 0 }
    await p.getByRole("radio", { name: "2 horas" }).click(); await p.getByRole("button", { name: "Revisar reserva" }).click(); await p.waitForTimeout(400); await p.getByRole("button", { name: "Confirmar reserva" }).click(); await p.waitForTimeout(400)
    ok(await p.getByRole("heading", { name: "Reserva confirmada" }).count() === 1, "duas horas seguidas"); await p.getByRole("button", { name: "Pronto" }).click(); await p.waitForTimeout(600)
    await t("button", /^Minhas reservas/).click(); await p.waitForTimeout(500); await p.getByRole("radio", { name: "Passadas" }).click(); await p.waitForTimeout(300); await t("button", /Churrasqueira do bosque/).click(); await p.waitForTimeout(500)
    const rep = p.getByRole("button", { name: /^Repetir em/ }); ok(await rep.count() <= 1, "repetir só aparece com o horário livre: " + await rep.count()); if (await rep.count()) { await rep.click(); await p.waitForTimeout(400); ok(await p.getByRole("heading", { name: "Confira a reserva" }).count() === 1, "repetir leva à revisão") } await foto("45-repetir")
  },
  async rede({ p, t, volta, foto, abrir, estado }) {
    const noClube = async () => { await p.getByRole("region", { name: "Meu clube" }).getByRole("button").click(); await p.waitForTimeout(600) }
    await abrir("Sócio de um clube"); await estado("offline"); await noClube(); await t("button", /^Mais/).click(); await p.waitForTimeout(400); await t("button", /^Convidar/).click(); await p.waitForTimeout(400)
    await p.getByRole("button", { name: "Novo convite" }).click(); await p.waitForTimeout(400); await p.getByLabel("Nome do convidado").fill("Pessoa Teste"); await p.getByRole("button", { name: "Criar convite" }).click(); await p.waitForTimeout(200)
    ok(await p.getByRole("alert").filter({ hasText: "sem internet" }).count() === 1, "sem internet o convite avisa e não sai"); await foto("37-sem-internet"); await volta(); await volta()
    await t("button", "Falar com o clube").click(); await p.waitForTimeout(400); await t("button", "Nova mensagem").click(); await p.waitForTimeout(400); await p.getByLabel("Assunto").selectOption("Reservas"); await p.getByLabel("Mensagem").fill("Mensagem sem internet."); await p.getByRole("button", { name: "Enviar" }).click(); await p.waitForTimeout(600)
    ok(await p.getByText("Sai quando a internet voltar").filter({ visible: true }).count() >= 1, "sem internet a mensagem espera na fila"); await volta(); await volta(); await volta()
    await estado("offline"); await estado("erro"); await noClube()
    ok(await p.getByRole("heading", { name: "Não carregou" }).filter({ visible: true }).count() === 1, "erro com nova tentativa"); await foto("38-erro"); await t("button", "Tentar de novo").last().click(); await p.waitForTimeout(400); ok(await t("heading", "Clube do Lago").isVisible(), "tentar de novo recupera")
    await p.reload(); await p.waitForTimeout(1500); ok(await t("heading", "Clube do Lago").isVisible(), "recarregar mantém a tela"); await volta(); ok(await t("button", "Explorar").isVisible(), "e o voltar ainda sai dela")
  },
}
;(async () => {
  const b = await chromium.launch()
  await Promise.all(Object.entries(jornadas).map(async ([nome, f]) => {
    const p = await b.newPage({ viewport: { width: 375, height: 812 } })
    p.setDefaultTimeout(6000)
    p.on("pageerror", (e) => ok(false, nome + " ERRO " + e.message)); p.on("console", (m) => m.type() === "error" && !/404/.test(m.text()) && ok(false, nome + " CONSOLE " + m.text()))
    await p.addInitScript(([k, s]) => localStorage.getItem(k) || localStorage.setItem(k, JSON.stringify(s)), [K, base])
    await p.goto(U); await p.waitForTimeout(1500)
    const t = (papel, n) => { const l = p.getByRole(papel, typeof n === "string" ? { name: n, exact: true } : { name: n }).and(p.locator("css=*:not([inert] *)")).filter({ visible: true }); return l }
    /* o menu de teste fica na aba Negócios */
    const menu = async () => { await t("button", "Negócios").first().click(); await p.waitForTimeout(400); await p.getByRole("button", { name: /^Menu do protótipo/ }).filter({ visible: true }).click(); await p.waitForTimeout(500) }
    const abrir = async (n) => { await menu(); await p.getByRole("button", { name: new RegExp("^" + n) }).click(); await p.waitForTimeout(900) }
    const estado = async (qual) => { while (!await t("button", "Explorar").count()) { await p.goBack(); await p.waitForTimeout(500) }; await menu(); await p.getByRole("switch", { name: qual === "offline" ? /Sem conexão/ : /Servidor fora/ }).click(); await p.goBack(); await p.waitForTimeout(500); await t("button", "Explorar").click(); await p.waitForTimeout(300) }
    try { await f({ p, t, abrir, estado, volta: async () => { await p.goBack(); await p.waitForTimeout(550) }, foto: async (n) => pasta && p.screenshot({ path: `${pasta}/${n}.png` }) }) }
    catch (e) { ok(false, nome + " PAROU " + e.message.split("\n").slice(0, 4).join(" | ")); if (pasta) await p.screenshot({ path: `${pasta}/x-${nome}.png` }) }
    await p.close()
  }))
  await b.close(); console.log("ruins " + ruim); process.exit(ruim ? 1 : 0)
})()
