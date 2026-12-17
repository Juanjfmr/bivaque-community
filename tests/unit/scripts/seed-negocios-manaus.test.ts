import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { prepare } from "../../../scripts/seed-negocios-manaus.mjs"

// Dados fictícios: nenhum telefone, nome ou bairro real da carga entra aqui.
// O mapeamento em si já tem prova em tests/scope/seed-negocios-manaus.test.mjs;
// aqui o contrato é o resumo da prévia, que não pode imprimir nomes nem telefones.
const temporarios: string[] = []

afterEach(async () => {
  for (const pasta of temporarios.splice(0)) await rm(pasta, { recursive: true, force: true })
})

function linha(overrides: Record<string, unknown>) {
  return {
    categoria: "alimentacao_delivery",
    subcategoria: null,
    origem: "divulgacao_direta",
    telefone_normalizado: "+5592999999999",
    nome_exibicao: "Negócio Fictício",
    fotos_locais: [],
    qtd_fotos_aprovadas: 0,
    instagram: "",
    link_cardapio_site: "",
    descricao_servico: "Serviço",
    qtd_indicadores_unicos: 0,
    telefones_secundarios: [],
    bairro_referencia: "Flores",
    ...overrides,
  }
}

async function preparar(linhas: unknown[]) {
  const raiz = await mkdtemp(path.join(os.tmpdir(), "seed-cold-start-"))
  temporarios.push(raiz)
  await mkdir(path.join(raiz, "midias_aprovadas", "1"), { recursive: true })
  await writeFile(
    path.join(raiz, "midias_aprovadas", "1", "0.webp"),
    Buffer.from("RIFF\x04\x00\x00\x00WEBP", "binary"),
  )
  await writeFile(path.join(raiz, "negocios.json"), JSON.stringify(linhas))
  return prepare(path.join(raiz, "negocios.json"))
}

describe("resumo da prévia da carga de Manaus", () => {
  it("conta categorias, bairros, contatos e imagens sem revelar nomes ou telefones", async () => {
    const { summary } = await preparar([
      linha({
        fotos_locais: ["midias_aprovadas/1/0.webp"],
        qtd_fotos_aprovadas: 1,
        instagram: "@ficticio",
        link_cardapio_site: "https://example.invalid/cardapio",
        telefones_secundarios: ["+5592900000001"],
        qtd_indicadores_unicos: 4,
      }),
      linha({ categoria: "outros_revisar", nome_exibicao: "Não mapeado" }),
      linha({ bairro_referencia: "Zona Sul", telefone_normalizado: "+5592900000002" }),
    ])
    expect(summary).toMatchObject({
      total: 3,
      elegiveis: 2,
      fotos: 1,
      fotos_bytes: 12,
      com_instagram: 1,
      com_link: 1,
      com_telefone_secundario: 1,
      bairros_civis: 1,
      sem_bairro: 1,
      pulados: { categoria_sem_destino: 1 },
      bairros: { Flores: 1 },
      categorias_origem: { alimentacao_delivery: 2, outros_revisar: 1 },
      categorias_destino: { alimentacao: 2 },
    })
    const resumo = JSON.stringify(summary)
    expect(resumo).not.toContain("92999999")
    expect(resumo).not.toContain("Negócio Fictício")
  })
})
