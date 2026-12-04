import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
  ESTADOS_ANTIGOS_DA_ENTRADA,
  ESTADOS_DA_ENTRADA,
  estadoCanonicoDaEntrada,
} from "@/lib/navegacao/rotas"
import { progressoDoServidor } from "@/src/entrada/estado"
import { caminho, concluir, progressoInicial } from "@/src/entrada/estrutura/fluxo"
import {
  concluirEncerramento,
  deveEnviarCodigo,
  falharEncerramento,
  iniciarEncerramento,
  podeAvancarAposEncerramento,
  podeTentarEncerramentoNovamente,
  registrarEnvioDeCodigo,
  registrarResultadoDoCodigo,
} from "@/src/entrada/guardas-da-entrada"

const raiz = join(import.meta.dirname, "..")
const ler = (caminho: string) => readFileSync(join(raiz, caminho), "utf8")
const tela = ler(join("src", "entrada", "TelaDeEntrada.tsx"))
const etapas = ler(join("src", "entrada", "etapas-enxutas.tsx"))

describe("entrada — fechamento pelo DELETE /notices", () => {
  it("novo cadastro: só chega à Início depois do 200", () => {
    let estado = iniciarEncerramento("idle") as ReturnType<typeof iniciarEncerramento>
    expect(podeAvancarAposEncerramento(estado)).toBe(false)
    estado = concluirEncerramento(estado)
    expect(podeAvancarAposEncerramento(estado)).toBe(true)
  })

  it("convite familiar passa pelo mesmo fechamento; grupos é opcional", () => {
    const convite = concluir(progressoInicial(), { convite: true, via: "email" })
    expect(caminho(convite)).toEqual(["conta", "grupos", "inicio"])
    let estado = iniciarEncerramento("idle") as ReturnType<typeof iniciarEncerramento>
    expect(podeAvancarAposEncerramento(estado)).toBe(false)
    estado = concluirEncerramento(estado)
    expect(podeAvancarAposEncerramento(estado)).toBe(true)
  })

  it("toque repetido durante a limpeza não passa por cima dela", () => {
    const emCurso = iniciarEncerramento("idle")
    expect(iniciarEncerramento(emCurso)).toBe("em-curso")
    expect(podeAvancarAposEncerramento(iniciarEncerramento(emCurso))).toBe(false)
    expect(concluirEncerramento(emCurso)).toBe("feito")
    // Uma segunda confirmação depois do sucesso é idempotente.
    expect(iniciarEncerramento("feito")).toBe("feito")
  })

  it("503 mantém o passo e abre nova tentativa", () => {
    const falhou = falharEncerramento(iniciarEncerramento("idle"))
    expect(falhou).toBe("falhou")
    expect(podeAvancarAposEncerramento(falhou)).toBe(false)
    expect(podeTentarEncerramentoNovamente(falhou)).toBe(true)
    expect(iniciarEncerramento(falhou)).toBe("em-curso")
    expect(concluirEncerramento(iniciarEncerramento(falhou))).toBe("feito")
  })

  it("a tela usa a guarda antes de avançar", () => {
    expect(tela).toContain("iniciarEncerramento")
    expect(tela).toContain("podeAvancarAposEncerramento")
    expect(tela).toContain("falharEncerramento")
    expect(tela).toContain('etapa === "grupos"')
  })
})

describe("entrada — código de seis casas", () => {
  it("cola ou digita seis dígitos uma vez; Enter + clique não enviam duas vezes", () => {
    expect(deveEnviarCodigo("idle", "123456", null)).toBe(true)
    const enviando = registrarEnvioDeCodigo("idle")
    expect(deveEnviarCodigo(enviando, "123456", "123456")).toBe(false)
    expect(deveEnviarCodigo("enviado", "123456", "123456")).toBe(false)
  })

  it("código diferente pode ser tentado depois da falha", () => {
    const erro = registrarResultadoDoCodigo(false)
    expect(deveEnviarCodigo(erro, "654321", "123456")).toBe(true)
    expect(registrarResultadoDoCodigo(true)).toBe("enviado")
  })

  it("menos de seis dígitos não dispara", () => {
    expect(deveEnviarCodigo("idle", "12345", null)).toBe(false)
    expect(deveEnviarCodigo("idle", "", null)).toBe(false)
  })

  it("a Conta usa a guarda síncrona no autoenvio e no botão", () => {
    expect(etapas).toContain("deveEnviarCodigo")
    expect(etapas).toContain("ultimoCodigo.current = digitos")
    // Depois de falha, o mesmo código pode ser tentado de novo (não é travado).
    expect(etapas).toContain("ultimoCodigo.current = null")
    expect(etapas).toContain("if (digitos.length === 6) void conferir(digitos)")
  })
})

describe("entrada — retorno OAuth e documentos", () => {
  it("retorno sem aceite cai na Conta, sem avançar para Vínculo", () => {
    const progresso = progressoDoServidor({
      autenticado: true,
      provedor: "google",
      aceite: false,
      progresso: { versao: 3, etapa: "conta", estado: {} },
    })
    expect(progresso.etapa).toBe("conta")
    expect(progresso.aceitePendente).toBe(true)
    expect(caminho(progresso)).not.toContain("cpf")
  })

  it("aceite explícito em Conta sai antes de qualquer chamada de vínculo", () => {
    expect(tela).toContain('atual.etapa === "conta"')
    expect(tela).toContain("mudancas?.aceitePendente === false")
    expect(tela).toContain("await aceitarTermos()")
    expect(tela).toContain("await registrarCombinado")
    const indiceAceite = tela.indexOf("await aceitarTermos()")
    const indiceCidade = tela.indexOf('atual.etapa === "cidade"')
    expect(indiceAceite).toBeLessThan(indiceCidade)
  })

  it("análise e documento mantêm a tela de estado e não pintam vínculo confirmado", () => {
    expect(etapas).toContain("documento-em-analise")
    expect(etapas).toContain("precisaDocumento")
    expect(etapas).toContain('etapa: "inicio" as const')
    const analise = concluir(progressoInicial(), {
      verificacao: "documento-em-analise",
      etapa: "inicio",
    })
    expect(analise.etapa).toBe("inicio")
    expect(analise.verificacao).toBe("documento-em-analise")
  })
})

describe("N-2 — destinos compatíveis com os 307", () => {
  it("documento continua sendo estado válido, não é reescrito para Vínculo", () => {
    expect(ESTADOS_DA_ENTRADA).toContain("documento")
    expect(ESTADOS_ANTIGOS_DA_ENTRADA["documento"]).toBeUndefined()
    expect(estadoCanonicoDaEntrada("documento")).toBe("documento")
  })

  it("não trata propriedades herdadas como aliases de navegação", () => {
    expect(estadoCanonicoDaEntrada("constructor")).toBe("constructor")
    expect(estadoCanonicoDaEntrada("toString")).toBe("toString")
  })

  it("estados retirados apontam para os passos atuais ou para a Início", () => {
    expect(estadoCanonicoDaEntrada("negocio")).toBe("inicio")
    expect(estadoCanonicoDaEntrada("previa-cidade")).toBe("cidade")
    expect(estadoCanonicoDaEntrada("sugestoes-grupos")).toBe("grupos")
    expect(estadoCanonicoDaEntrada("email")).toBe("conta")
  })
})
