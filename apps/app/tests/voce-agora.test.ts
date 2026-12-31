import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, expect, it, vi } from "vitest"
import type { AvisoRecebido } from "@/lib/dados/avisos"
import { chaveDoSino } from "@/src/avisos/sino"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { ParaVoceAgora } from "@/src/telas/voce/ParaVoceAgora"
import { chaveDoAgora, itensDoAgora, verItemDoAgora } from "@/src/voce/agora"

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }))

const CONTA = "a".repeat(32)
const ID = "c1000000-0000-4000-8000-00000000000"

function aviso(id: string, tipo: string, alvo: string, partes: Partial<AvisoRecebido> = {}) {
  return {
    id,
    texto: id,
    destino: `/app/${{ listing: "anuncio", provider: "negocio" }[alvo] ?? "pergunta"}/${ID}1`,
    assunto: `assunto de ${id}`,
    lida: false,
    criadaEm: "2026-12-23T12:00:00.000Z",
    tipo,
    grupo: `${tipo}|acao|${alvo}|${id}`,
    total: 1,
    ...partes,
  } satisfies AvisoRecebido
}

const achado = (id: string, partes: Partial<AvisoRecebido> = {}) =>
  aviso(id, "wanted_item", "listing", partes)

function secao(avisos: readonly AvisoRecebido[] | undefined): string {
  fixarEscopoDaConta(CONTA)
  const cliente = new QueryClient()
  if (avisos !== undefined) cliente.setQueryData(chaveDoAgora(CONTA), avisos)
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client: cliente }, createElement(ParaVoceAgora)),
  )
}

afterEach(() => vi.unstubAllGlobals())

it("junta o que apareceu, respostas e lembretes, nessa ordem e sem repetir pergunta", () => {
  const avisos = [
    aviso("passo", "reminder", "moving_plan", { destino: "/app/mudanca" }),
    aviso("vendeu", "reminder", "listing"),
    aviso("deu-certo", "reminder", "provider"),
    aviso("resposta", "recommendation_reply", "recommendation_request"),
    aviso("repetida", "recommendation_reply", "recommendation_request"),
    achado("a1"),
    achado("a2"),
    achado("a3"),
  ]
  expect(itensDoAgora(avisos).map(({ titulo }) => titulo)).toEqual([
    "a1",
    "a2",
    "resposta",
    "deu-certo",
    "vendeu",
    "passo",
  ])
})

it("lido, sem assunto, sem tela ou de outro tipo fica só em Notificações (negativo)", () => {
  const fora = [
    achado("lido", { lida: true }),
    achado("vendido", { assunto: null }),
    achado("sem-tela", { destino: "/app/evento/x" }),
    aviso("mensagem", "direct_message", "conversation", { destino: `/app/conversa/${ID}2` }),
  ]
  expect(itensDoAgora(fora)).toEqual([])
  expect(secao(fora)).toBe("")
  expect(secao(undefined)).toBe("")
  expect(secao([achado("Apareceu")])).toContain("Para você agora")
})

it("abrir marca como lido e desconta do sino; o lembrete espera a resposta", async () => {
  const fetch = vi.fn(async () => Response.json({ atualizados: 1 }))
  vi.stubGlobal("fetch", fetch)
  const cliente = new QueryClient()
  cliente.setQueryData(chaveDoSino(CONTA), { naoLidos: 3, silencio: false })
  await verItemDoAgora(cliente, CONTA, aviso("vendeu", "reminder", "listing"))
  expect(fetch).not.toHaveBeenCalled()
  await verItemDoAgora(cliente, CONTA, achado("a1"))
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(cliente.getQueryData(chaveDoSino(CONTA))).toMatchObject({ naoLidos: 2 })
})
