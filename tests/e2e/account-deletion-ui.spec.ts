// RECON-052 — contrato do endereço antigo da conta (ADR-20260914-exclusao-de-conta).
//
// RUN-184: a tela de conta saiu da web inteira (`(shell)/configuracoes/conta`, hoje
// 307 para /app/voce). As telas do app (o aviso aprovado em /app/apagar-conta e a
// confirmação digitada) saíram na limpeza da camada visual; o pedido de exclusão em
// si tem dono e prova em tests/unit/app-api/voce e em supabase/tests. Este spec
// afirma o status e a Location do endereço antigo e, no bloco @stateful, o efeito
// do pedido de verdade (prazo do banco, sessão encerrada, login recusado). O gatilho
// que era a tela é a chamada de API que ela fazia: POST /api/app/voce/apagar-conta.

import { expect, test } from "@playwright/test"
import {
  criarContaVerificada,
  enderecoSintetico,
  provisionarMembroDescartavel,
} from "./entrada-real-ajuda"
import { passwordGrantStatus, signInAsWithPassword } from "./helpers/session"

const BASE_URL = process.env["APP_URL"] ?? "http://127.0.0.1:3000"

test("o endereço antigo de conta responde 307 para o Você do app", async () => {
  const resposta = await fetch(`${BASE_URL}/configuracoes/conta`, { redirect: "manual" })
  expect(resposta.status).toBe(307)
  expect(new URL(resposta.headers.get("location") ?? "", BASE_URL).pathname).toBe("/app/voce")
})

// @stateful: cria a conta, provisiona e a destrói no pedido. Roda no lote serial
// (--workers=1), uma largura por vez, como os specs de conta real. Só roda no CI.
test.describe("a conta descartável que pede a exclusão", { tag: "@stateful" }, () => {
  test("o pedido de verdade grava o prazo do banco e encerra a sessão", async ({
    page,
    context,
    baseURL,
  }, testInfo) => {
    test.setTimeout(180_000)
    const email = enderecoSintetico(`apagar-${testInfo.project.name}`)
    const conta = await criarContaVerificada(email)
    await signInAsWithPassword(context, conta.email, conta.senha)
    // Membro de Manaus: é o estado que a rota lê. A entrada em si não é o que este
    // caso prova.
    await provisionarMembroDescartavel(page, baseURL, { nome: "Pessoa Que Sai" })

    // O pedido de verdade, pela mesma rota que a tela chamava: escrita por cookie
    // exige Origin permitido e o cabeçalho do app (SPA ADR §5).
    const origem = (baseURL ?? "http://127.0.0.1:3000").replace(/\/+$/, "")
    const resposta = await page.request.post(`${origem}/api/app/voce/apagar-conta`, {
      headers: { origin: origem, "x-bivaque-app": "bivaque-spa" },
    })
    expect(resposta.status(), "o pedido precisa ser registrado pelo banco").toBe(200)
    const corpo = (await resposta.json()) as { pedido?: { prazoEm?: unknown } }
    const prazoEm = corpo.pedido?.prazoEm
    expect(typeof prazoEm, "a rota devolve o prazo que a função do banco gravou").toBe("string")

    // Sessão encerrada, no servidor: a função apaga auth.sessions e bane o login;
    // o mesmo cookie deste contexto não lê mais a conta (o getUser da rota
    // devolve 403, e o app responde 401).
    const leitura = await page.request.get(`${origem}/api/app/voce`)
    expect(leitura.status(), "a leitura seguinte não pode trazer os dados da pessoa").toBe(401)

    // A navegação após o encerramento encaminha à entrada.
    await page.goto("/app/voce")
    await expect(page).toHaveURL(
      (url) => url.pathname === "/app/entrar" && url.searchParams.get("redirect") === "/app/voce",
      { timeout: 30_000 },
    )
    await expect(page.getByText("Pessoa Que Sai")).toHaveCount(0)

    // O login também não volta: a conta banida recusa um password grant novo
    // (GoTrue responde `user_banned`). 4xx é recusa; 5xx seria servidor fora.
    const grant = await passwordGrantStatus(conta.email, conta.senha)
    expect(grant, "o password grant depois do pedido precisa ser recusado").toBeGreaterThanOrEqual(
      400,
    )
    expect(grant, "recusa de credencial, não indisponibilidade do GoTrue").toBeLessThan(500)
    expect(grant, "429 é limite de taxa, não prova o banimento").not.toBe(429)
  })
})
