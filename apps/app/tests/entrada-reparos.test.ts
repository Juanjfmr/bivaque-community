import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const raiz = join(import.meta.dirname, "..")
const ler = (caminho: string) => readFileSync(join(raiz, caminho), "utf8")
const etapas = ler(join("src", "entrada", "etapas-enxutas.tsx"))
const tela = ler(join("src", "entrada", "TelaDeEntrada.tsx"))
const contrato = ler(join("src", "entrada", "estrutura", "etapas-conta.tsx"))

describe("reparo QA — Vínculo não avança sozinho", () => {
  it("o resultado do CPF é registrado sem concluir a etapa", () => {
    const inicio = etapas.indexOf("const consultar = async () =>")
    const fim = etapas.indexOf("const enviarDocumento = async () =>")
    const bloco = etapas.slice(inicio, fim)
    expect(bloco).toContain("registrar({ verificacao:")
    expect(bloco).not.toContain("concluir(")
  })

  it("o resultado do documento é registrado sem concluir a etapa", () => {
    const inicio = etapas.indexOf("const enviarDocumento = async () =>")
    const fim = etapas.indexOf("const avancar = () =>", inicio)
    const bloco = etapas.slice(inicio, fim)
    expect(bloco).toContain('registrar({ verificacao: "documento-em-analise" })')
    expect(bloco).not.toContain("concluir(")
  })

  it("só a ação explícita avança, com o nome no payload", () => {
    const inicio = etapas.lastIndexOf("const avancar = () =>")
    const bloco = etapas.slice(inicio, inicio + 500)
    expect(bloco).toContain("concluir({")
    expect(bloco).toContain("nome: { nome: nome.trim(), sobrenome: sobrenome.trim() }")
    expect(etapas).toContain("Confirmar nome e continuar")
  })

  it("análise fica visível na mesma etapa e vai para a Início sem provisionar", () => {
    expect(etapas).toContain("Documento em análise")
    expect(etapas).toContain("Em análise, até 2 dias úteis")
    expect(etapas).toContain('etapa: "inicio" as const')
    expect(tela).toContain('if (atual.etapa === "cidade" && !atual.convite)')
  })

  it("a etapa recebe atualização sem avanço da máquina", () => {
    expect(contrato).toContain("atualizar?: (mudancas: Partial<Progresso>) => void")
    expect(tela).toContain("atualizar={(mudancas) =>")
  })
})

describe("reparo QA — convite anônimo e aceite", () => {
  it("a tela isolada do aceite depende da sessão real", () => {
    expect(etapas).toContain("progresso.autenticado && progresso.aceitePendente")
    expect(etapas).not.toContain("progresso.via !== null && servidor !== null")
  })

  it("o link de convite mantém porta, e-mail, código e prévia", () => {
    expect(etapas).toContain('setModo("email")')
    expect(etapas).toContain("servidor.previewConvite(")
    expect(etapas).toContain('modo === "codigo"')
  })
})

describe("reparo QA — alvo de toque", () => {
  it("Tenho um código de convite mede pelo menos 44 px", () => {
    const inicio = etapas.indexOf("Tenho um código de convite")
    expect(etapas.slice(inicio - 400, inicio)).toContain("min-h-11")
  })
})
