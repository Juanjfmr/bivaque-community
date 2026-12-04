import { execFile } from "node:child_process"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import { afterEach, describe, expect, it } from "vitest"

// COLD-001: o arquivo da carga é argumento obrigatório (o caminho padrão apontava
// para a pasta pessoal de quem opera) e a prévia imprime o resumo antes de recusar
// categoria pendente de revisão.
const rodar = promisify(execFile)
const SCRIPT = join(import.meta.dirname, "..", "..", "..", "scripts", "seed-negocios-manaus.mjs")
const temporarios: string[] = []

afterEach(async () => {
  for (const pasta of temporarios.splice(0)) await rm(pasta, { recursive: true, force: true })
})

async function executar(args: string[]) {
  try {
    const { stdout, stderr } = await rodar(process.execPath, [SCRIPT, ...args])
    return { codigo: 0, stdout, stderr }
  } catch (error) {
    const falha = error as { code: number; stdout: string; stderr: string }
    return { codigo: falha.code, stdout: falha.stdout, stderr: falha.stderr }
  }
}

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

describe("linha de comando da carga", () => {
  it("exige o arquivo e mostra o uso completo", async () => {
    const { codigo, stderr } = await executar(["--dry-run"])
    expect(codigo).toBe(1)
    expect(stderr).toContain("Uso:")
    expect(stderr).toContain("--import <arquivo.json>")
    expect(stderr).toContain("--cleanup")
  })

  it("a prévia imprime o resumo e só então falha por categoria pendente", async () => {
    const raiz = await mkdtemp(join(tmpdir(), "seed-cold-start-cli-"))
    temporarios.push(raiz)
    const arquivo = join(raiz, "negocios.json")
    await writeFile(
      arquivo,
      JSON.stringify([linha({ categoria: "outros_revisar", nome_exibicao: "Não mapeado" })]),
    )

    const { codigo, stdout, stderr } = await executar(["--dry-run", arquivo])

    expect(codigo).toBe(1)
    expect(JSON.parse(stdout)).toMatchObject({
      total: 1,
      elegiveis: 0,
      pulados: { categoria_sem_destino: 1 },
    })
    expect(stderr).toContain("Categoria pendente de revisão")
  })
})
