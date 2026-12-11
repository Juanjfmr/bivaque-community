// RECON-052 — contrato do endereço antigo da conta (ADR-20260914-exclusao-de-conta).
//
// RUN-184: a tela de conta saiu da web inteira (`(shell)/configuracoes/conta`, hoje
// 307 para /app/voce). As telas do app (o aviso aprovado em /app/apagar-conta e a
// confirmação digitada) saíram na limpeza da camada visual; o pedido de exclusão em
// si tem dono e prova em tests/unit/app-api/voce e em supabase/tests. Este spec
// afirma só status e Location do endereço antigo.

import { expect, test } from "@playwright/test"

const BASE_URL = process.env["APP_URL"] ?? "http://127.0.0.1:3000"

test("o endereço antigo de conta responde 307 para o Você do app", async () => {
  const resposta = await fetch(`${BASE_URL}/configuracoes/conta`, { redirect: "manual" })
  expect(resposta.status).toBe(307)
  expect(new URL(resposta.headers.get("location") ?? "", BASE_URL).pathname).toBe("/app/voce")
})
