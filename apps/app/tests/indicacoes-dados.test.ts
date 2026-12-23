import { afterEach, expect, it, vi } from "vitest"
import {
  denunciarNotaDaIndicacao,
  editarIndicacao,
  indicarNegocio,
  lerIndicacoes,
  retirarIndicacao,
} from "@/lib/dados/indicacoes"

const caminho = "/api/app/negocios/ficha%2F1/indicacoes"
const linha = { id: "nota/2", nota: "Bom serviço", bairro: "Flores", dia: "2026-12-23" }
const propria = { ...linha, mostrarBairro: true, notaOcultada: false }
const pagina = {
  total: 2,
  situacao: "minha",
  podeIndicar: false,
  podeEditar: true,
  podeEscreverNota: true,
  minhaIndicacao: propria,
  indicacoes: [linha],
  proximo: "cursor",
}

function responder(corpo: unknown, status = 200) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(corpo), { status }))
  vi.stubGlobal("fetch", fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

it("lê a página, encaminha sinal e cursor e projeta o contrato público", async () => {
  const fetch = responder({ ...pagina, indicacoes: [{ ...linha, author_user_id: "privado" }] })
  const { signal } = new AbortController()
  await expect(lerIndicacoes("ficha/1", { signal, depois: "cursor + 1" })).resolves.toEqual(pagina)
  expect(fetch).toHaveBeenCalledWith(
    `${caminho}?depois=cursor%20%2B%201`,
    expect.objectContaining({ signal }),
  )
})

it("recebe situação de outra pessoa da família sem indicação própria", async () => {
  const familia = {
    ...pagina,
    situacao: "outra-da-familia",
    podeEditar: false,
    podeEscreverNota: false,
    minhaIndicacao: null,
  }
  responder(familia)
  await expect(lerIndicacoes("ficha/1")).resolves.toEqual(familia)
})

it("expõe a permissão de indicar sem nota", async () => {
  const semNota = {
    ...pagina,
    situacao: "nenhuma",
    podeIndicar: true,
    podeEditar: false,
    podeEscreverNota: false,
    minhaIndicacao: null,
  }
  responder(semNota)
  await expect(lerIndicacoes("ficha/1")).resolves.toEqual(semNota)
})

it.each([
  { ...pagina, proximo: undefined },
  { ...pagina, podeEscreverNota: undefined },
  { ...pagina, podeEscreverNota: "false" },
  { ...pagina, indicacoes: [{ ...linha, dia: "2026-12-23T09:00:00Z" }] },
  { ...pagina, minhaIndicacao: null },
])("recusa uma página fora do contrato", async (corpo) => {
  responder(corpo)
  await expect(lerIndicacoes("ficha/1")).rejects.toMatchObject({
    mensagem: "Resposta do servidor fora do contrato.",
  })
})

it("cria indicação sem nota e edita com o corpo completo", async () => {
  const fetch = responder({ indicacao: propria })
  await expect(indicarNegocio("ficha/1")).resolves.toEqual(propria)
  expect(fetch).toHaveBeenCalledWith(
    caminho,
    expect.objectContaining({ method: "POST", body: "{}" }),
  )
  const dados = { nota: null, mostrarBairro: false }
  await expect(editarIndicacao("ficha/1", dados)).resolves.toEqual(propria)
  expect(fetch).toHaveBeenCalledWith(
    caminho,
    expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify(dados),
    }),
  )
})

it("retira a indicação e não disfarça conflito de família", async () => {
  const fetch = responder({ retirada: true })
  await expect(retirarIndicacao("ficha/1")).resolves.toBeUndefined()
  expect(fetch).toHaveBeenCalledWith(caminho, expect.objectContaining({ method: "DELETE" }))
  responder({ erro: "familia-ja-indicou" }, 409)
  await expect(indicarNegocio("ficha/1")).rejects.toMatchObject({ status: 409 })
})

it("denuncia a nota e devolve o identificador da denúncia", async () => {
  const fetch = responder({ denuncia: { id: "d1" } }, 201)
  await expect(denunciarNotaDaIndicacao("ficha/1", "nota/2", "Ofensa")).resolves.toBe("d1")
  expect(fetch).toHaveBeenCalledWith(
    `${caminho}/nota%2F2/denuncia`,
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ motivo: "Ofensa" }),
    }),
  )
})
