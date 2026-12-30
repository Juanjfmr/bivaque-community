import { afterEach, describe, expect, it, vi } from "vitest"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { bairroDaLista, opcoesDeBairro } from "@/src/telas/voce/CampoDoBairro"
import { salvarPerfilComGuarda } from "@/src/voce/envio"
import { mensagemDaFalha } from "@/src/voce/falha"
import {
  arquivoDaFotoDaConta,
  bioNormalizada,
  camposDoPerfilDe,
  errosDoPerfil,
  nomeNormalizado,
  primeiroErroDoPerfil,
  validarBioDoPerfil,
  validarNomeDoPerfil,
} from "@/src/voce/perfil"
import {
  guardarRascunhoDoPerfil,
  lerRascunhoDoPerfil,
  limparRascunhoDoPerfil,
  limparRascunhosDoPerfil,
} from "@/src/voce/rascunho-perfil"

const ESCOPO = "a".repeat(32)
const PERFIL = {
  nome: "Ana Editada",
  bio: "Nova apresentação",
  cidade: { id: "00000000-0000-4000-8000-000000000001", nome: "Manaus" },
  outbound: null,
  localizacao: { cep: "69000-000", definida: true },
  distanciaDisponivel: true,
}
const FOTO = `data:image/png;base64,${btoa("foto")}`

afterEach(() => {
  vi.unstubAllGlobals()
  limparRascunhosDoPerfil()
  limparRascunhoDoPerfil(ESCOPO)
})

describe("campos do perfil", () => {
  it("valida o nome de exibição em 2 a 80 caracteres, colapsando espaços", () => {
    expect(nomeNormalizado("  Ana   Maria  ")).toBe("Ana Maria")
    expect(validarNomeDoPerfil("A")).toBe("Digite pelo menos 2 letras.")
    expect(validarNomeDoPerfil("   ")).toBe("Digite pelo menos 2 letras.")
    expect(validarNomeDoPerfil("Ana")).toBeNull()
    expect(validarNomeDoPerfil("a".repeat(81))).toBe("Use até 80 caracteres no nome.")
    expect(validarNomeDoPerfil("a".repeat(80))).toBeNull()
    expect(validarNomeDoPerfil("Ana 529.982.247-25")).toBe("O nome não pode conter um CPF.")
    expect(validarNomeDoPerfil("Ana 69050-000")).toBe("O nome não pode conter um CEP.")
  })

  it("valida a apresentação: 300 no máximo, sem CPF nem CEP; vazia passa", () => {
    expect(validarBioDoPerfil("")).toBeNull()
    expect(validarBioDoPerfil("a".repeat(300))).toBeNull()
    expect(validarBioDoPerfil("a".repeat(301))).toBe(
      "A apresentação deve ter no máximo 300 caracteres.",
    )
    expect(validarBioDoPerfil("Meu CPF é 529.982.247-25")).toBe(
      "A apresentação não pode conter um CPF.",
    )
    expect(validarBioDoPerfil("Moro no 69050-000")).toBe("A apresentação não pode conter um CEP.")
    expect(bioNormalizada("  oi  ")).toBe("oi")
  })

  it("junta os erros e escolhe o primeiro; bio nula vira campo vazio", () => {
    expect(camposDoPerfilDe({ nome: "Ana", bio: null })).toEqual({ nome: "Ana", bio: "" })
    const erros = errosDoPerfil({ nome: "A", bio: "a".repeat(301) })
    expect(Object.keys(erros).sort()).toEqual(["bio", "nome"])
    expect(primeiroErroDoPerfil(erros)).toBe("Digite pelo menos 2 letras.")
    expect(primeiroErroDoPerfil(errosDoPerfil({ nome: "Ana", bio: "" }))).toBe("")
  })

  it("bairro com CEP é recusado; vazio e ausente passam", () => {
    const comBairro = (bairro?: string) => errosDoPerfil({ nome: "Ana", bio: "", bairro }).bairro
    expect(comBairro("Centro 69000-000")).toBe("Escreva o nome do bairro, sem CEP.")
    expect(comBairro("Parque 10")).toBeUndefined()
    expect(comBairro("")).toBeUndefined()
    expect(comBairro()).toBeUndefined()
  })

  it("o bairro achado pelo CEP usa a grafia da lista; fora dela, fica como veio", () => {
    expect(bairroDaLista(["Centro", "São José"], "SAO JOSE")).toBe("São José")
    expect(bairroDaLista(["Centro"], "Distrito Novo")).toBe("Distrito Novo")
  })

  it("a lista de bairros traz a vila e o que está gravado, sem repetir", () => {
    expect(opcoesDeBairro(["Centro", "Flores"], "Vila Ajuricaba", "Meu canto")).toEqual([
      "Vila Ajuricaba",
      "Meu canto",
      "Centro",
      "Flores",
    ])
    expect(opcoesDeBairro(["Centro"], null, "Centro")).toEqual(["Centro"])
    expect(opcoesDeBairro(["Centro"], null, "")).toEqual(["Centro"])
  })

  it("converte a prévia data URL em arquivo, e prévia torta não vira foto", async () => {
    const arquivo = arquivoDaFotoDaConta(FOTO)
    expect(arquivo).toBeInstanceOf(File)
    expect(arquivo?.type).toBe("image/png")
    expect(arquivo?.name).toBe("avatar.png")
    expect(await arquivo?.text()).toBe("foto")
    expect(arquivoDaFotoDaConta("data:text/html;base64,abc")).toBeUndefined()
    expect(arquivoDaFotoDaConta("data:image/png;base64,@@@")).toBeUndefined()
    expect(arquivoDaFotoDaConta("sem-data-url")).toBeUndefined()
  })
})

describe("rascunho do perfil por conta", () => {
  it("outra conta no mesmo aparelho não lê o rascunho da anterior", () => {
    const OUTRA = "b".repeat(32)
    guardarRascunhoDoPerfil(ESCOPO, { nome: "Ana", bio: "texto de A" })
    expect(lerRascunhoDoPerfil(ESCOPO)).toEqual({ nome: "Ana", bio: "texto de A" })
    expect(lerRascunhoDoPerfil(OUTRA)).toBeUndefined()
    limparRascunhoDoPerfil(ESCOPO)
    expect(lerRascunhoDoPerfil(ESCOPO)).toBeUndefined()
    guardarRascunhoDoPerfil(OUTRA, { nome: "Bia", bio: "" })
    limparRascunhosDoPerfil()
    expect(lerRascunhoDoPerfil(OUTRA)).toBeUndefined()
  })

  it("rascunho vazio apaga a chave em vez de guardar lixo", () => {
    guardarRascunhoDoPerfil(ESCOPO, { nome: "Ana", bio: "" })
    expect(lerRascunhoDoPerfil(ESCOPO)?.nome).toBe("Ana")
    guardarRascunhoDoPerfil(ESCOPO, { nome: "", bio: "" })
    expect(lerRascunhoDoPerfil(ESCOPO)).toBeUndefined()
  })
})

describe("salvar perfil sob a trava de envio", () => {
  it("grava o perfil e envia a foto nova; o toque repetido é ignorado", async () => {
    let resolver: (resposta: Response) => void = () => {}
    const buscar = vi.fn(
      (caminho: string) =>
        new Promise<Response>((resolve) => {
          if (caminho === "/api/app/voce") resolver = resolve
          else resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }))
        }),
    )
    vi.stubGlobal("fetch", buscar)
    const chave = chaveDeEnvio(ESCOPO, "perfil")
    const guarda = criarGuardaDeEnvio(chave)
    const outraTela = criarGuardaDeEnvio(chave)
    const mensagem = (falha: unknown, acao: "perfil" | "bairro" | "foto") =>
      mensagemDaFalha(falha, acao)
    const primeiro = salvarPerfilComGuarda({
      guarda,
      dados: { nome: "  Ana   Editada ", bio: " Nova apresentação " },
      fotoNova: FOTO,
      removerFoto: false,
      mensagem,
    })
    const segundo = await salvarPerfilComGuarda({
      guarda: outraTela,
      dados: { nome: "Ana Editada", bio: "Nova apresentação" },
      fotoNova: undefined,
      removerFoto: false,
      mensagem,
    })
    expect(segundo).toEqual({ tipo: "ignorado" })
    resolver(new Response(JSON.stringify({ perfil: PERFIL }), { status: 200 }))
    expect(await primeiro).toEqual({ tipo: "salvo", perfil: PERFIL })
    expect(buscar).toHaveBeenCalledTimes(2)
    const chamadas = buscar.mock.calls as unknown as [string, RequestInit][]
    expect(chamadas[0]?.[0]).toBe("/api/app/voce")
    expect(chamadas[0]?.[1].method).toBe("PATCH")
    expect(JSON.parse(String(chamadas[0]?.[1].body))).toEqual({
      nome: "Ana Editada",
      bio: "Nova apresentação",
    })
    expect(chamadas[1]?.[0]).toBe("/api/app/voce/avatar")
    expect(chamadas[1]?.[1].method).toBe("POST")
    expect(chamadas[1]?.[1].body).toBeInstanceOf(FormData)
  })

  it("sem foto nova, não chama o avatar; remover foto manda DELETE", async () => {
    const buscar = vi.fn(async (caminho: string) => {
      if (caminho === "/api/app/voce") {
        return new Response(JSON.stringify({ perfil: PERFIL }), { status: 200 })
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    })
    vi.stubGlobal("fetch", buscar)
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "perfil-remover"))
    const resultado = await salvarPerfilComGuarda({
      guarda,
      dados: { nome: "Ana Editada", bio: "" },
      fotoNova: undefined,
      removerFoto: true,
      mensagem: (falha, acao) => mensagemDaFalha(falha, acao),
    })
    expect(resultado.tipo).toBe("salvo")
    expect(buscar).toHaveBeenCalledTimes(2)
    const chamadas = buscar.mock.calls as unknown as [string, RequestInit][]
    expect(chamadas[0]?.[0]).toBe("/api/app/voce")
    expect(chamadas[1]?.[0]).toBe("/api/app/voce/avatar")
    expect(chamadas[1]?.[1].method).toBe("DELETE")
  })

  it("sem foto nova nem remoção, só o PATCH do perfil é chamado", async () => {
    const buscar = vi.fn(
      async () => new Response(JSON.stringify({ perfil: PERFIL }), { status: 200 }),
    )
    vi.stubGlobal("fetch", buscar)
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "perfil-sem-foto"))
    const resultado = await salvarPerfilComGuarda({
      guarda,
      dados: { nome: "Ana Editada", bio: "" },
      fotoNova: undefined,
      removerFoto: false,
      mensagem: (falha, acao) => mensagemDaFalha(falha, acao),
    })
    expect(resultado.tipo).toBe("salvo")
    expect(buscar).toHaveBeenCalledTimes(1)
  })

  it("503 no perfil devolve falha com a frase da ação e nenhum perfil gravado", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify({ erro: "escrita-indisponivel" }), { status: 503 }),
      ),
    )
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "perfil-503"))
    const resultado = await salvarPerfilComGuarda({
      guarda,
      dados: { nome: "Ana", bio: "texto que não pode sumir" },
      fotoNova: undefined,
      removerFoto: false,
      mensagem: (falha, acao) => mensagemDaFalha(falha, acao),
    })
    expect(resultado).toEqual({
      tipo: "falha",
      mensagem: "O serviço está indisponível agora. Tente de novo em instantes.",
      perfil: null,
    })
    expect(guarda.ocupado()).toBe(false)
  })

  it("falha na foto depois do perfil gravado mantém o perfil gravado e avisa", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (caminho: string) => {
        if (caminho === "/api/app/voce") {
          return new Response(JSON.stringify({ perfil: PERFIL }), { status: 200 })
        }
        return new Response(JSON.stringify({ erro: "avatar-invalido" }), { status: 400 })
      }),
    )
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "perfil-foto-400"))
    const resultado = await salvarPerfilComGuarda({
      guarda,
      dados: { nome: "Ana Editada", bio: "Nova apresentação" },
      fotoNova: FOTO,
      removerFoto: false,
      mensagem: (falha, acao) => mensagemDaFalha(falha, acao),
    })
    expect(resultado.tipo).toBe("falha")
    if (resultado.tipo === "falha") {
      expect(resultado.perfil).toEqual(PERFIL)
      expect(resultado.mensagem).toBe("Não foi possível salvar a foto. Seu texto continua aqui.")
    }
  })

  it("o bairro só vai quando a pessoa mexeu; vazio apaga", async () => {
    const buscar = vi.fn(async (caminho: string) =>
      caminho === "/api/app/voce/bairro"
        ? new Response(JSON.stringify({ bairro: null }), { status: 200 })
        : new Response(JSON.stringify({ perfil: PERFIL }), { status: 200 }),
    )
    vi.stubGlobal("fetch", buscar)
    const enviar = (bairro: string | undefined) =>
      salvarPerfilComGuarda({
        guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "perfil-bairro")),
        dados: { nome: "Ana Editada", bio: "", bairro },
        fotoNova: undefined,
        removerFoto: false,
        mensagem: (falha, acao) => mensagemDaFalha(falha, acao),
      })
    expect(await enviar(undefined)).toMatchObject({ tipo: "salvo" })
    expect(buscar).toHaveBeenCalledTimes(1)
    expect(await enviar("  ")).toEqual({ tipo: "salvo", perfil: PERFIL, bairro: null })
    const [caminho, init] = buscar.mock.calls[2] as unknown as [string, RequestInit]
    expect(caminho).toBe("/api/app/voce/bairro")
    expect(init.method).toBe("PUT")
    expect(JSON.parse(String(init.body))).toEqual({ bairro: null })
  })

  it("falha no bairro mantém o perfil gravado e diz qual parte falhou", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (caminho: string) =>
        caminho === "/api/app/voce/bairro"
          ? new Response(JSON.stringify({ erro: "x" }), { status: 400 })
          : new Response(JSON.stringify({ perfil: PERFIL }), { status: 200 }),
      ),
    )
    const resultado = await salvarPerfilComGuarda({
      guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "perfil-bairro-400")),
      dados: { nome: "Ana Editada", bio: "", bairro: "Flores" },
      fotoNova: undefined,
      removerFoto: false,
      mensagem: (falha, acao) => mensagemDaFalha(falha, acao),
    })
    expect(resultado).toEqual({
      tipo: "falha",
      mensagem: "Não foi possível salvar o bairro. Seu texto continua aqui.",
      perfil: PERFIL,
    })
  })

  it("prévia de foto torta falha antes de qualquer chamada e não perde o texto", async () => {
    const buscar = vi.fn()
    vi.stubGlobal("fetch", buscar)
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "perfil-foto-torta"))
    const resultado = await salvarPerfilComGuarda({
      guarda,
      dados: { nome: "Ana", bio: "texto" },
      fotoNova: "data:text/html;base64,abc",
      removerFoto: false,
      mensagem: (falha, acao) => mensagemDaFalha(falha, acao),
    })
    expect(resultado).toEqual({
      tipo: "falha",
      mensagem: "Não foi possível usar a foto. Escolha outra imagem.",
      perfil: null,
    })
    expect(buscar).not.toHaveBeenCalled()
  })
})
