import { describe, expect, it } from "vitest"
import { rotuloDaRetirada } from "@/src/desapegos/anuncio"
import {
  bairroValido,
  bloqueioDaFoto,
  CAMPOS_DO_DESAPEGO_VAZIOS,
  type CamposDoDesapego,
  camposDoAnuncio,
  camposIguais,
  centavosDoPreco,
  normalizarRetirada,
  precoDoAnuncio,
  precoParaEnvio,
  primeiroProblema,
  validarFormulario,
} from "@/src/desapegos/formulario"
import {
  apagarRascunhoDoDesapego,
  camposDaEdicao,
  guardarRascunhoDoDesapego,
  lerRascunhoDoDesapego,
  rascunhoIgual,
  salvarRascunhoDaEdicao,
} from "@/src/desapegos/rascunho"
import { apagarRascunhosDoDesapego } from "@/src/desapegos/rascunhosDaConta"
import { escopoDaConta, fixarEscopoDaConta } from "@/src/sessao/cache"

const CONTA_A = "a".repeat(32)
const CONTA_B = "b".repeat(32)
function campos(extra: Partial<CamposDoDesapego> = {}): CamposDoDesapego {
  return {
    titulo: "Sofá de 3 lugares",
    categoria: "casa_moveis",
    condicao: "used",
    modo: "vender",
    preco: "650",
    descricao: "Bom estado, retirada na portaria.",
    bairro: "Centro",
    retirada: "Na portaria",
    disponivelAte: "2026-12-30",
    pagamento: "pix_or_cash",
    ...extra,
  }
}

function armazenamento(): Storage {
  const dados = new Map<string, string>()
  const storage: Storage = {
    get length() {
      return dados.size
    },
    clear: () => dados.clear(),
    getItem: (chave) => dados.get(chave) ?? null,
    key: (indice) => [...dados.keys()][indice] ?? null,
    removeItem: (chave) => {
      dados.delete(chave)
    },
    setItem: (chave, valor) => {
      dados.set(chave, valor)
    },
  }
  return storage
}

describe("formulário do desapego", () => {
  it("aceita o anúncio completo e diz o primeiro problema quando falta algo", () => {
    expect(validarFormulario(campos(), { novo: true, hoje: "2026-12-23" })).toEqual({})
    expect(primeiroProblema(validarFormulario(campos(), { novo: true, hoje: "2026-12-23" }))).toBe(
      "",
    )
    expect(
      primeiroProblema(
        validarFormulario(CAMPOS_DO_DESAPEGO_VAZIOS, { novo: true, hoje: "2026-12-23" }),
      ),
    ).toBe("O título precisa de pelo menos 3 caracteres.")
  })

  it("recusa título, categoria, condição, preço, descrição e bairro fora da régua", () => {
    const erros = validarFormulario(
      campos({
        titulo: "ab",
        categoria: "carro",
        condicao: "novo",
        preco: "abc",
        bairro: "Rua das Flores 123",
        retirada: "x".repeat(121),
        disponivelAte: "2026-02-30",
      }),
      { novo: true, hoje: "2026-12-23" },
    )
    expect(erros.titulo).toContain("pelo menos 3")
    expect(erros.categoria).toBe("Escolha uma categoria.")
    expect(erros.condicao).toBe("Escolha a condição do item.")
    expect(erros.preco).toContain("650")
    expect(
      validarFormulario(campos({ descricao: "" }), { novo: true, hoje: "2026-12-23" }),
    ).toEqual({})
    expect(erros.bairro).toContain("só o bairro")
    expect(erros.retirada).toContain("120")
    expect(erros.disponivelAte).toBe("Informe uma data válida para a disponibilidade.")
    expect(
      validarFormulario(campos({ titulo: "a".repeat(121) }), { novo: true, hoje: "2026-12-23" })
        .titulo,
    ).toBe("O título passa de 120 caracteres.")
    expect(validarFormulario(campos({ preco: "" }), { novo: true, hoje: "2026-12-23" }).preco).toBe(
      "Informe o preço ou escolha doar.",
    )
    expect(
      validarFormulario(campos({ preco: "999999999" }), { novo: true, hoje: "2026-12-23" }).preco,
    ).toBe("O valor informado é alto demais.")
    expect(
      validarFormulario(campos({ descricao: "a".repeat(2001) }), { novo: true, hoje: "2026-12-23" })
        .descricao,
    ).toBe("A descrição passa de 2000 caracteres.")
    expect(
      validarFormulario(campos({ bairro: "b".repeat(81) }), { novo: true, hoje: "2026-12-23" })
        .bairro,
    ).toBe("O bairro passa de 80 caracteres.")
  })

  it("doação não exige preço e ignora o campo", () => {
    expect(
      validarFormulario(campos({ modo: "doar", preco: "abc" }), { novo: true, hoje: "2026-12-23" }),
    ).toEqual({})
    expect(precoParaEnvio({ modo: "doar", preco: "650" })).toBe("0")
  })

  it("data passada é recusada só no anúncio novo; na edição continua permitida", () => {
    const ontem = campos({ disponivelAte: "2026-12-22" })
    expect(validarFormulario(ontem, { novo: true, hoje: "2026-12-23" }).disponivelAte).toBe(
      "Escolha hoje ou uma data futura para a disponibilidade.",
    )
    expect(validarFormulario(ontem, { novo: false, hoje: "2026-12-23" })).toEqual({})
    expect(
      validarFormulario(campos({ disponivelAte: "2026-12-23" }), {
        novo: true,
        hoje: "2026-12-23",
      }),
    ).toEqual({})
    expect(
      validarFormulario(campos({ disponivelAte: "2026-12-24" }), {
        novo: true,
        hoje: "2026-12-23",
      }),
    ).toEqual({})
  })

  it("bairro aceita nome com data e recusa endereço ou número", () => {
    expect(bairroValido("Parque 10 de Novembro")).toBe(true)
    expect(bairroValido("Centro")).toBe(true)
    expect(bairroValido("")).toBe(true)
    expect(bairroValido("Rua Silva")).toBe(false)
    expect(bairroValido("Avenida Brasil")).toBe(false)
    expect(bairroValido("Centro 123")).toBe(false)
  })

  it("normaliza preço e retirada como o servidor espera", () => {
    expect(centavosDoPreco("650")).toBe(65000)
    expect(centavosDoPreco("650,5")).toBe(65050)
    expect(centavosDoPreco("650.50")).toBe(65050)
    expect(centavosDoPreco("abc")).toBeNull()
    expect(precoParaEnvio({ modo: "vender", preco: "650" })).toBe("650")
    expect(precoParaEnvio({ modo: "vender", preco: "650,5" })).toBe("650,50")
    expect(precoParaEnvio({ modo: "vender", preco: "650.50" })).toBe("650,50")
    expect(precoDoAnuncio(65000)).toBe("650")
    expect(precoDoAnuncio(65050)).toBe("650,50")
    expect(precoDoAnuncio(0)).toBe("")
    expect(precoDoAnuncio(null)).toBe("")
    expect(normalizarRetirada("  na   portaria \n ")).toBe("na portaria")
    expect(rotuloDaRetirada(null)).toBe("A combinar")
    expect(rotuloDaRetirada("  ")).toBe("A combinar")
    expect(rotuloDaRetirada("Em casa")).toBe("Em casa")
  })

  it("os campos iniciais da edição vêm do anúncio, inclusive doação e datas", () => {
    const anuncio = {
      titulo: "Bicicleta",
      categoria: "esporte",
      condicao: "new",
      precoCents: 0,
      descricao: "Aro 29",
      bairro: null,
      retirada: "Na praça",
      naListaAte: "2026-01-10",
      pagamento: null,
    }
    expect(camposDoAnuncio(anuncio, "2026-01-11").disponivelAte).toBe("2026-02-10")
    expect(camposDoAnuncio({ ...anuncio, naListaAte: null }, "2026-01-11").disponivelAte).toBe("")
    expect(camposDoAnuncio(anuncio, "2026-01-10")).toMatchObject({
      titulo: "Bicicleta",
      categoria: "esporte",
      condicao: "new",
      modo: "doar",
      preco: "",
      descricao: "Aro 29",
      bairro: "",
      retirada: "Na praça",
      disponivelAte: "2026-01-10",
    })
  })
})

describe("rascunho por conta", () => {
  it("guarda e devolve os campos; apagar remove", () => {
    const storage = armazenamento()
    const rascunho = { campos: campos(), chave: "chave-1" }
    guardarRascunhoDoDesapego("conta-a", rascunho, undefined, storage)
    expect(lerRascunhoDoDesapego("conta-a", undefined, storage)).toEqual(rascunho)
    apagarRascunhoDoDesapego("conta-a", undefined, storage)
    expect(lerRascunhoDoDesapego("conta-a", undefined, storage)).toBeNull()
  })

  it("outra conta no mesmo aparelho não lê o rascunho anterior", () => {
    const storage = armazenamento()
    fixarEscopoDaConta(CONTA_A)
    const escopoA = escopoDaConta()
    guardarRascunhoDoDesapego(
      escopoA,
      { campos: campos({ titulo: "Texto da conta A" }), chave: null },
      undefined,
      storage,
    )
    fixarEscopoDaConta(CONTA_B)
    const escopoB = escopoDaConta()
    expect(escopoB).not.toBe(escopoA)
    expect(lerRascunhoDoDesapego(escopoB, undefined, storage)).toBeNull()
    expect(lerRascunhoDoDesapego(escopoA, undefined, storage)?.campos.titulo).toBe(
      "Texto da conta A",
    )
  })

  it("a edição tem rascunho por anúncio, sem misturar com o anúncio novo", () => {
    const storage = armazenamento()
    guardarRascunhoDoDesapego(
      "conta-a",
      { campos: campos({ titulo: "Novo" }), chave: "k" },
      undefined,
      storage,
    )
    guardarRascunhoDoDesapego(
      "conta-a",
      { campos: campos({ titulo: "Editado" }), chave: null },
      "a1",
      storage,
    )
    expect(lerRascunhoDoDesapego("conta-a", undefined, storage)?.campos.titulo).toBe("Novo")
    expect(lerRascunhoDoDesapego("conta-a", "a1", storage)?.campos.titulo).toBe("Editado")
  })

  it("rascunho corrompido ou vazio não vira estado inventado", () => {
    const storage = armazenamento()
    storage.setItem("bivaque:desapego:conta-a:novo", "{quebrado")
    expect(lerRascunhoDoDesapego("conta-a", undefined, storage)).toBeNull()
    guardarRascunhoDoDesapego(
      "conta-a",
      { campos: CAMPOS_DO_DESAPEGO_VAZIOS, chave: null },
      undefined,
      storage,
    )
    expect(storage.getItem("bivaque:desapego:conta-a:novo")).toBeNull()
  })

  it("apagar todos os campos apaga o rascunho, mesmo com chave de envio guardada", () => {
    const storage = armazenamento()
    guardarRascunhoDoDesapego("conta-a", { campos: campos(), chave: "chave-1" }, undefined, storage)
    expect(lerRascunhoDoDesapego("conta-a", undefined, storage)).not.toBeNull()
    guardarRascunhoDoDesapego(
      "conta-a",
      { campos: CAMPOS_DO_DESAPEGO_VAZIOS, chave: "chave-1" },
      undefined,
      storage,
    )
    expect(lerRascunhoDoDesapego("conta-a", undefined, storage)).toBeNull()
  })

  it("edição: rascunho só é guardado quando difere do anúncio; iguais, apaga", () => {
    const storage = armazenamento()
    const originais = campos()
    salvarRascunhoDaEdicao("conta-a", "a1", originais, originais, storage)
    expect(lerRascunhoDoDesapego("conta-a", "a1", storage)).toBeNull()
    const mudado = { ...originais, titulo: "Estante nova" }
    salvarRascunhoDaEdicao("conta-a", "a1", mudado, originais, storage)
    const guardado = lerRascunhoDoDesapego("conta-a", "a1", storage)
    expect(guardado?.campos).toEqual(mudado)
    expect(guardado?.base).toEqual(originais)
    // Voltou a ficar igual ao anúncio: o rascunho some.
    salvarRascunhoDaEdicao("conta-a", "a1", originais, originais, storage)
    expect(lerRascunhoDoDesapego("conta-a", "a1", storage)).toBeNull()
  })

  it("edição: se o anúncio mudou no servidor desde o rascunho, só os campos mudados pela pessoa entram", () => {
    const base = campos({ titulo: "Estante", descricao: "Descrição antiga do anúncio." })
    const rascunho = {
      campos: { ...base, titulo: "Estante nova" },
      chave: null,
      base,
    }
    // O servidor atualizou a descrição depois do rascunho: não pode ser sobrescrita.
    const originais = { ...base, descricao: "Descrição nova do servidor." }
    expect(camposDaEdicao(originais, rascunho)).toEqual({
      ...originais,
      titulo: "Estante nova",
    })
    // Sem rascunho ou sem base, vale o anúncio atual, nunca um palpite.
    expect(camposDaEdicao(originais, null)).toEqual(originais)
    expect(camposDaEdicao(originais, { campos: rascunho.campos, chave: null })).toEqual(originais)
    // Rascunho sobre a mesma base do anúncio atual: os campos inteiros voltam.
    expect(camposDaEdicao(base, rascunho)).toEqual(rascunho.campos)
    expect(camposIguais(base, { ...base })).toBe(true)
    expect(camposIguais(base, originais)).toBe(false)
    expect(rascunhoIgual({ campos: base, chave: "k" }, { campos: base, chave: "k" })).toBe(true)
    expect(rascunhoIgual({ campos: base, chave: "k" }, { campos: base, chave: "outra" })).toBe(
      false,
    )
  })

  it("enquanto a foto é preparada, o rodapé bloqueia e diz por quê", () => {
    expect(bloqueioDaFoto(false, false)).toBe("")
    expect(bloqueioDaFoto(true, false)).toContain("Preparando as fotos")
    expect(bloqueioDaFoto(true, false)).toContain("publicar")
    expect(bloqueioDaFoto(true, true)).toContain("salvar")
  })

  it("apaga todos os rascunhos do escopo, sem tocar em outra conta nem em outras chaves", () => {
    const storage = armazenamento()
    storage.setItem("bivaque:desapego:conta-a:novo", "1")
    storage.setItem("bivaque:desapego:conta-a:a1", "2")
    storage.setItem("bivaque:desapego:conta-ab:novo", "3")
    storage.setItem("bivaque:perguntar:conta-a", "4")

    apagarRascunhosDoDesapego("conta-a", storage)

    expect(storage.getItem("bivaque:desapego:conta-a:novo")).toBeNull()
    expect(storage.getItem("bivaque:desapego:conta-a:a1")).toBeNull()
    expect(storage.getItem("bivaque:desapego:conta-ab:novo")).toBe("3")
    expect(storage.getItem("bivaque:perguntar:conta-a")).toBe("4")
    expect(() => apagarRascunhosDoDesapego("conta-a", null)).not.toThrow()
  })
})
