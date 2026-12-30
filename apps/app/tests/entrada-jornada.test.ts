import { QueryClient } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { paraServidor, progressoDoServidor } from "@/src/entrada/estado"
import { progressoInicial } from "@/src/entrada/estrutura/fluxo"
import { confirmarCpf, dadosParaProvisionar, passoDaJornada } from "@/src/entrada/jornada"
import { mensagemDoConvite } from "@/src/entrada/mensagens"
import {
  mensagemDaFalha,
  mensagemDoCodigo,
  mensagemDoCpf,
  mensagemDoProvisionamento,
} from "@/src/entrada/respostas"
import {
  aceitarConvite,
  encerrarEntrada,
  FalhaDaEntrada,
  iniciarGoogle,
  provisionar,
  verificarCodigo,
} from "@/src/entrada/servidor"
import { caminhoDoPassoDaEntrada, destinoDoRetorno } from "@/src/sessao/entrada-destinos"
import {
  callbackFailureTarget,
  callbackSuccessTarget,
} from "../../web/app/auth/callback/redirect-plan"

afterEach(() => vi.unstubAllGlobals())

function rede(status: number, corpo: Record<string, unknown> = {}) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
  fetch.mockImplementation(async () => new Response(JSON.stringify(corpo), { status }))
  vi.stubGlobal("fetch", fetch)
  return fetch
}

describe("jornada de entrada", () => {
  const base = progressoInicial()

  it("pede aceite antes de escolher vínculo, e cidade, momento e nome após CPF", () => {
    const conta = { ...base, autenticado: true }
    expect(passoDaJornada(conta)).toBe("aceite")
    const aceito = { ...conta, aceitePendente: false }
    expect(passoDaJornada(aceito)).toBe("vinculo")
    const militar = { ...aceito, etapa: "vinculo" as const }
    expect(passoDaJornada(militar)).toBe("cpf")
    const confirmado = { ...militar, verificacao: "confirmada" as const }
    expect(passoDaJornada(confirmado)).toBe("cidade")
    const cidade = { ...confirmado, cidade: "Recife", cidadeIbge: "2611606" }
    expect(passoDaJornada(cidade)).toBe("momento")
    expect(passoDaJornada({ ...cidade, momento: "morando" })).toBe("nome")
  })

  it("retoma o convite depois do aceite e documento pendente em tela própria", () => {
    const convite = { ...base, autenticado: true, etapa: "vinculo" as const, convite: true }
    expect(passoDaJornada(convite)).toBe("aceite")
    expect(passoDaJornada({ ...convite, aceitePendente: false })).toBe("chave")
    expect(
      passoDaJornada({
        ...convite,
        convite: false,
        aceitePendente: false,
        verificacao: "documento-em-analise",
      }),
    ).toBe("analise")
  })

  it.each(["grupos", "interesses", "combinado"])(
    "conclui o marcador %s pelo DELETE",
    async (etapa) => {
      const versao = etapa === "grupos" ? 3 : 2
      const progresso = progressoDoServidor({
        autenticado: true,
        aceite: true,
        progresso: { versao, etapa, estado: {} },
      })
      expect(passoDaJornada(progresso)).toBe("pronto")
      const fetch = rede(200)
      await encerrarEntrada()
      expect(fetch).toHaveBeenCalledWith(
        "/api/app/entry/notices",
        expect.objectContaining({ method: "DELETE" }),
      )
      rede(503, { erro: "gravacao-indisponivel" })
      await expect(encerrarEntrada()).rejects.toMatchObject({ status: 503 })
    },
  )

  it("mantém destino interno no e-mail e no retorno web do Google, inclusive em erro", async () => {
    const redirect = "/app/negocios?busca=bolo#lista"
    const destino = `/app/entrar?redirect=${encodeURIComponent(redirect)}`
    expect(caminhoDoPassoDaEntrada("cidade", redirect)).toBe(
      destino.replace("/app/entrar", "/entrar/cidade"),
    )
    expect(destinoDoRetorno(redirect)).toBe("/negocios?busca=bolo#lista")
    expect(destinoDoRetorno("https://exemplo.invalid")).toBe("/")
    const fetch = rede(200, { url: "https://auth.example.invalid" })
    await iniciarGoogle("google", redirect)
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1].body))).toEqual({
      provedor: "google",
      redirect,
    })
    expect(callbackSuccessTarget(destino)).toBe(destino)
    const erro = new URL(callbackFailureTarget(destino), "https://bivaque.example.invalid")
    expect(erro.searchParams.get("erro")).toBe("provedor")
    expect(erro.searchParams.get("redirect")).toBe(redirect)
  })
})

describe("respostas recuperáveis", () => {
  it.each([
    [400, { erro: "codigo-invalido" }, "incorreto ou venceu"],
    [429, { erro: "limite", reenviarEm: 25 }, "Muitas tentativas"],
    [503, {}, "Tente de novo"],
  ] as const)("explica a verificação do código com status %s", async (status, corpo, parte) => {
    rede(status, corpo)
    expect(mensagemDoCodigo(await verificarCodigo("familia@example.invalid", "654321"))).toContain(
      parte,
    )
  })

  it("conserva a autenticação no sucesso do código", async () => {
    rede(200, { autenticado: true })
    expect(await verificarCodigo("familia@example.invalid", "654321")).toEqual({
      estado: "autenticado",
    })
  })

  it("CPF válido só aparece no corpo do POST, inválido não vai à rede", async () => {
    const cache = new QueryClient()
    const gravar = vi.fn()
    const endereco = "/app/entrar?redirect=%2Fapp%2Fnegocios"
    vi.stubGlobal("window", { location: { href: endereco }, localStorage: { setItem: gravar } })
    vi.stubGlobal("localStorage", { setItem: gravar })
    vi.stubGlobal("sessionStorage", { setItem: gravar })
    const fetch = rede(200, { outcome: { status: "verified" } })
    await expect(confirmarCpf("000.000.000-00")).rejects.toMatchObject({ codigo: "cpf-invalido" })
    expect(fetch).not.toHaveBeenCalled()
    expect(await confirmarCpf("529.982.247-25")).toEqual({ status: "verified" })
    expect(fetch).toHaveBeenCalledWith(
      "/api/app/entry/cpf",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ cpf: "52998224725" }),
      }),
    )
    expect(cache.getQueryCache().getAll()).toEqual([])
    expect(cache.getMutationCache().getAll()).toEqual([])
    expect(paraServidor(progressoInicial()).estado).toEqual({})
    expect(window.location.href).toBe(endereco)
    expect(gravar).not.toHaveBeenCalled()
  })

  it.each([
    ["verified", ""],
    ["rejected", "Não encontramos seu vínculo"],
    ["temporary_error", "Portal agora"],
    ["pending", "Portal agora"],
  ])("explica CPF com resultado %s", (status, texto) => {
    expect(mensagemDoCpf({ status })).toContain(texto)
  })

  it.each([
    [400, "convite-invalido", "inválido ou vencido"],
    [400, "consentimento-pendente", "Aceite"],
    [400, "nome-invalido", "nome informado"],
    [400, "email-ausente", "Seu e-mail"],
    [429, "convite-limite", "Muitas tentativas"],
    [503, "convite-indisponivel", "indisponível"],
    [401, "sem-sessao", "sessão terminou"],
    [403, "origem-recusada", "permissão"],
  ] as const)("explica chave recusada (%s, %s)", async (status, erro, trecho) => {
    rede(status, { erro })
    const falha = await aceitarConvite({ codigo: "BVQ7K2MA", nome: "Lia" }).catch((e: unknown) => e)
    expect(falha).toBeInstanceOf(FalhaDaEntrada)
    expect(mensagemDaFalha(falha, mensagemDoConvite(falha))).toContain(trecho)
  })

  it.each([
    [400, "cidade-desconhecida", "outra cidade"],
    [400, "destino-desconhecido", "outro destino"],
    [400, "date is in the past", "hoje em diante"],
    [403, "aceite-pendente", "Aceite os documentos"],
    [403, "verificacao-pendente", "Confirme seu vínculo"],
    [503, "provisionamento-indisponivel", "Tente de novo"],
  ] as const)("explica o provisionamento recusado (%s, %s)", async (status, erro, trecho) => {
    rede(status, { erro })
    const falha = await provisionar({ ibgeCode: "2611606", displayName: "Lia" }).catch(
      (e: unknown) => e,
    )
    expect(falha).toBeInstanceOf(FalhaDaEntrada)
    expect(mensagemDoProvisionamento(falha)).toContain(trecho)
  })

  it("envia somente os campos aplicáveis ao momento da mudança", async () => {
    const fetch = rede(200)
    await provisionar(
      dadosParaProvisionar({
        ...progressoInicial(),
        cidadeIbge: "2611606",
        nome: { nome: "Lia", sobrenome: "" },
        momento: "saindo",
        dataSaida: "2027-02-01",
        destinoIbge: "2507507",
      }),
    )
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1].body))).toEqual({
      ibge_code: "2611606",
      display_name: "Lia",
      moment: "leaving",
      departure_date: "2027-02-01",
      destination_ibge_code: "2507507",
    })
  })
  it("manda o bairro só de quem já mora na cidade", () => {
    const base = { ...progressoInicial(), cidadeIbge: "2611606", bairro: "Boa Viagem" }
    expect(dadosParaProvisionar({ ...base, momento: "morando" })).toMatchObject({
      neighborhood: "Boa Viagem",
    })
    expect(dadosParaProvisionar({ ...base, momento: "chegando" })).not.toHaveProperty(
      "neighborhood",
    )
    expect(paraServidor(base).estado).toMatchObject({ bairro: "Boa Viagem" })
    expect(paraServidor({ ...base, bairro: null }).estado).not.toHaveProperty("bairro")
  })
})
