import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const raiz = join(import.meta.dirname, "..")
const ler = (caminho: string) => readFileSync(join(raiz, caminho), "utf8")
const tela = ler(join("src", "entrada", "TelaDeEntrada.tsx"))
const etapas = ler(join("src", "entrada", "etapas-enxutas.tsx"))
const contrato = ler(join("..", "..", "docs", "agents", "tasks", "ENTRA-001.task.yml"))

describe("reteste QA — retry do provisionamento em Cidade", () => {
  it("a submissão de cidade/momento/datas entra no progresso antes da chamada", () => {
    expect(tela).toContain("const submetido = { ...atual, ...mudancas }")
    expect(tela).toContain("progressoRef.current = submetido")
    expect(tela).toContain("setProgresso(submetido)")
    expect(tela).toContain("await provisionarDoRascunho(submetido)")
  })

  it("503 mantém o passo e a nova tentativa refaz o fluxo com os mesmos dados", () => {
    expect(tela).toContain("tentativaDeCidade.current = mudancas ?? null")
    expect(tela).toContain("if (!confirmado) return")
    expect(tela).toContain("void concluirRef.current(submetido)")
    expect(tela).toContain("concluirEtapa(base, mudancas)")
  })

  it("a guarda de concorrência continua impedindo requisição duplicada", () => {
    expect(tela).toContain("if (provisionando.current) return false")
    expect(tela).toContain("provisionando.current = true")
    expect(tela).toContain("provisionando.current = false")
  })

  it("o acesso a Grupos segue depois do provisionamento confirmado", () => {
    const indiceProvisionamento = tela.indexOf('atual.etapa === "cidade"')
    const indiceGrupos = tela.indexOf('atual.etapa === "grupos"', indiceProvisionamento)
    expect(indiceGrupos).toBeGreaterThan(indiceProvisionamento)
    expect(tela).toContain("if (!podeAvancarAposEncerramento(encerramento.current)) return")
  })
})

describe("reteste QA — convite familiar", () => {
  it("o código em memória preenche e normaliza o campo, sem voltar à URL", () => {
    expect(etapas).toContain('normalizarCodigo(servidor?.codigoDoConvite.current ?? "")')
    expect(etapas).toContain('emMemoria !== "" && codigoDoConvite === ""')
    expect(etapas).not.toContain("window.history.replaceState")
  })

  it("Usar chama a prévia real antes de registrar e enviar código", () => {
    const inicio = etapas.indexOf("const usarConvite = async () =>")
    const fim = etapas.indexOf("const enviar = async () =>")
    const bloco = etapas.slice(inicio, fim)
    expect(bloco).toContain("await servidor.previewConvite(limpo)")
    expect(bloco.indexOf("previewConvite")).toBeLessThan(bloco.indexOf("registrarConvite"))
    expect(bloco).toContain("setOcupado(false)")
    expect(bloco).toContain("setProblema(")
  })

  it("o e-mail é conferido pela API existente antes de emitir o código", () => {
    const inicio = etapas.indexOf("const enviar = async () =>")
    const bloco = etapas.slice(inicio, inicio + 1800)
    expect(bloco).toContain("servidor.previewConvite(")
    expect(bloco).toContain("email.trim()")
    expect(bloco).toContain("email-nao-confere")
  })

  it("o OTP não aceita o convite: exige nome e confirmação explícita", () => {
    expect(etapas).toContain("setConfirmandoConvite(true)")
    expect(etapas).toContain("Aceitar convite e continuar")
    const inicio = etapas.indexOf("if (confirmandoConvite)")
    const bloco = etapas.slice(inicio, inicio + 1400)
    expect(bloco).toContain("convite: true")
    expect(bloco).toContain("nome: { nome: nome.trim(), sobrenome: sobrenome.trim() }")
    expect(bloco).toContain("aceitePendente: false")
  })

  it("a porta anônima mostra o código e o nome de quem convidou, com e-mail editável", () => {
    expect(etapas).toContain(`Convite de \${preview.inviterName}`)
    expect(etapas).toContain(" Você pode corrigir antes de receber o código.")
    expect(etapas).not.toContain("readOnly={preenchidoPeloConvite}")
  })

  it("Usar pertence ao formulário único da Moldura, sem form interno", () => {
    expect(etapas).not.toContain('<form className="f01-convite"')
    expect(etapas).not.toContain('type="submit" compacto')
    const inicio = etapas.indexOf('titulo="A comunidade militar da sua cidade."')
    const bloco = etapas.slice(inicio - 80, inicio + 500)
    expect(bloco).toContain("aoEnviar: () => {")
    expect(bloco).toContain("void usarConvite()")
    expect(bloco).toContain('acao: { rotulo: "Usar", carregando: ocupado }')
  })
})

describe("reteste QA — proteção de escopo", () => {
  it("o teste de sentinela está dentro do contrato autorizado", () => {
    expect(contrato).toContain("- tests/scope/entrada-sem-simulado.test.mjs")
  })
})
