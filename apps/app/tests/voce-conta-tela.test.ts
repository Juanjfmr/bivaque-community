import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { ProvedorDeAvisos } from "@/src/ds"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"
import { ApagarConta } from "@/src/telas/voce/ApagarConta"
import { Bloqueados } from "@/src/telas/voce/Bloqueados"
import { Conta } from "@/src/telas/voce/Conta"
import { Familia } from "@/src/telas/voce/Familia"
import { ForcaOm } from "@/src/telas/voce/ForcaOm"
import { Preferencias } from "@/src/telas/voce/Preferencias"
import { Verificacao } from "@/src/telas/voce/Verificacao"
import {
  chaveDaAfiliacao,
  chaveDaFamilia,
  chaveDasPreferencias,
  chaveDaVerificacao,
  chaveDosBloqueados,
} from "@/src/voce/consulta"

const CONTA = "a".repeat(32)

const tela = vi.hoisted(() => ({
  localizacao: {
    pathname: "/voce",
    search: {} as Readonly<Record<string, unknown>>,
    searchStr: "",
    state: {} as unknown,
  },
  navegar: vi.fn(),
}))

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => tela.localizacao,
  useNavigate: () => tela.navegar,
  useRouter: () => ({ history: { back: vi.fn(), canGoBack: () => true }, navigate: tela.navegar }),
  Outlet: () => null,
}))

function clienteDeTela(estado: "conta" | "visitante" | "entrada" = "conta"): QueryClient {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
  })
  if (estado === "conta") {
    cliente.setQueryData(CHAVE_DA_SESSAO, { estado: "conta", escopo: CONTA, nivel: 1 })
  } else if (estado === "visitante") {
    cliente.setQueryData(CHAVE_DA_SESSAO, { estado: "visitante" })
  } else {
    cliente.setQueryData(CHAVE_DA_SESSAO, {
      estado: "entrada",
      escopo: CONTA,
      nivel: 0,
      passo: "conta",
      progresso: {},
    })
  }
  return cliente
}

function renderizar(cliente: QueryClient, elemento: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(ProvedorDeAvisos, null, elemento),
    ),
  )
}

function falhar(cliente: QueryClient, queryKey: readonly unknown[], erro: unknown) {
  const consulta = cliente.getQueryCache().build(cliente, { queryKey })
  consulta.setState({ status: "error", error: erro as Error, fetchStatus: "idle", data: undefined })
}

function preferencias() {
  return {
    comments: true,
    events: false,
    productNews: false,
    indications: true,
    messages: true,
    convites: true,
    silencio: false,
    resumoCidade: "off",
    channels: [
      { notificationType: "comments", channel: "in_app", enabled: true },
      { notificationType: "comments", channel: "email", enabled: true },
      { notificationType: "comments", channel: "push", enabled: false },
    ],
  }
}

beforeEach(() => {
  fixarEscopoDaConta(CONTA)
  tela.navegar.mockClear()
})

afterEach(() => {
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
})

describe("tela de verificação", () => {
  it("nível 0 mostra CPF e documento; nível 1 mostra e-mail funcional e documento", () => {
    const cliente0 = clienteDeTela()
    cliente0.setQueryData(CHAVE_DA_SESSAO, { estado: "conta", escopo: CONTA, nivel: 0 })
    cliente0.setQueryData(chaveDaVerificacao(CONTA), {
      status: null,
      membroDaCidade: true,
      nivel: 0,
    })
    const html0 = renderizar(cliente0, createElement(Verificacao))
    expect(html0).toContain("Vínculo não confirmado")
    expect(html0).toContain("Confirmar pelo CPF")
    expect(html0).toContain("Enviar documento")
    expect(html0).toContain("000.000.000-00")
    expect(html0).not.toContain("E-mail funcional")

    const cliente1 = clienteDeTela()
    cliente1.setQueryData(chaveDaVerificacao(CONTA), {
      status: "verified",
      membroDaCidade: true,
      documento: "none",
      nivel: 1,
    })
    const html1 = renderizar(cliente1, createElement(Verificacao))
    expect(html1).toContain("CPF confirmado")
    expect(html1).toContain("Enviar documento")
    expect(html1).toContain("E-mail funcional")
    expect(html1).toContain("Enviar código")
    expect(html1).toContain("O endereço não aparece para outros membros.")
    expect(html1).not.toContain("Prefiro enviar um documento")
    expect(html1).not.toContain("Confirmar pelo CPF")
  })

  it("em análise só o e-mail funcional fica aberto; recusado pede outro documento", () => {
    const analise = clienteDeTela()
    analise.setQueryData(chaveDaVerificacao(CONTA), {
      status: "verified",
      membroDaCidade: true,
      documento: "in_review",
      nivel: 1,
    })
    const htmlAnalise = renderizar(analise, createElement(Verificacao))
    expect(htmlAnalise).toContain("em análise")
    expect(htmlAnalise).toContain("E-mail funcional")
    expect(htmlAnalise).not.toContain("Escolha um documento que comprove")

    const recusado = clienteDeTela()
    recusado.setQueryData(chaveDaVerificacao(CONTA), {
      status: "verified",
      membroDaCidade: true,
      documento: "needs_replacement",
      nivel: 1,
    })
    const htmlRecusado = renderizar(recusado, createElement(Verificacao))
    expect(htmlRecusado).toContain("Enviar outro documento")
    expect(htmlRecusado).toContain("Seu documento foi recusado")
  })

  it("conta confirmada não mostra nenhum formulário", () => {
    const cliente = clienteDeTela()
    cliente.setQueryData(CHAVE_DA_SESSAO, { estado: "conta", escopo: CONTA, nivel: 2 })
    cliente.setQueryData(chaveDaVerificacao(CONTA), {
      status: "verified",
      membroDaCidade: true,
      documento: "approved",
      nivel: 2,
    })
    const html = renderizar(cliente, createElement(Verificacao))
    expect(html).toContain("Conta confirmada")
    expect(html).not.toContain("E-mail funcional")
    expect(html).not.toContain("Confirmar pelo CPF")
    expect(html).not.toContain("Escolha um documento que comprove")
  })

  it("403 na verificação oferece Ir para o Início; sem conexão mostra o estado próprio", () => {
    const cliente = clienteDeTela()
    falhar(cliente, chaveDaVerificacao(CONTA), new FalhaDaApi("recusado", 403))
    const negado = renderizar(cliente, createElement(Verificacao))
    expect(negado).toContain("Não foi possível abrir a verificação")
    expect(negado).toContain("Ir para o Início")

    onlineManager.setOnline(false)
    const pausado = clienteDeTela()
    const consulta = pausado.getQueryCache().build(pausado, { queryKey: chaveDaVerificacao(CONTA) })
    consulta.setState({ status: "pending", fetchStatus: "paused", data: undefined, error: null })
    expect(renderizar(pausado, createElement(Verificacao))).toContain("Sem conexão")
    onlineManager.setOnline(true)
  })
})

describe("tela de preferências de avisos", () => {
  it("mostra os quatro tipos visíveis (Encontros fica oculto), o resumo da cidade e os canais", () => {
    const cliente = clienteDeTela()
    cliente.setQueryData(chaveDasPreferencias(CONTA), {
      preferencias: preferencias(),
      configurado: false,
    })
    const html = renderizar(cliente, createElement(Preferencias))
    expect(html).toContain("Preferências de aviso")
    expect(html).toContain("Respostas")
    expect(html).not.toContain("Encontros")
    expect(html).toContain("Novidades do Bivaque")
    expect(html).toContain("Perguntas que você pode responder")
    expect(html).toContain("Mensagens")
    expect(html).toContain("O que tem hoje")
    expect(html).toContain("Diário")
    expect(html).toContain("Semanal")
    expect(html).toContain("Avisar no celular")
    expect(html).toContain("Avisar por e-mail")
    expect(html).toContain("Escolher por onde cada aviso chega")
    expect(html).toContain("Concluir")
    expect(html).toContain("Chave Familiar")
    expect(html).toContain("Horário de silêncio")
    expect(html).toContain("Lembretes")
    // Sem envio que as respeite, estas não aparecem.
    for (const texto of ["O que você procura", "Novas cidades"]) {
      expect(html).not.toContain(texto)
    }
    expect(html).toContain("Até a primeira mudança valem as escolhas padrão.")
  })

  it("403 nas preferências mostra permissão com saída real", () => {
    const cliente = clienteDeTela()
    falhar(cliente, chaveDasPreferencias(CONTA), new FalhaDaApi("recusado", 403))
    const html = renderizar(cliente, createElement(Preferencias))
    expect(html).toContain("Não foi possível abrir as preferências de aviso")
    expect(html).toContain("Ir para o Início")
  })
})

describe("voltar ao que estava fazendo depois de confirmar", () => {
  const comNivel = (nivel: 1 | 2) => {
    const cliente = clienteDeTela()
    cliente.setQueryData(chaveDaVerificacao(CONTA), {
      status: "verified",
      membroDaCidade: true,
      documento: "none",
      nivel,
    })
    return renderizar(cliente, createElement(Verificacao))
  }
  afterEach(() => {
    tela.localizacao.state = {}
  })

  it("com a conta confirmada oferece continuar; antes disso e sem destino, não", () => {
    tela.localizacao.state = { confirmarPor: "email", continuarEm: "/anunciar" }
    expect(comNivel(2)).toContain("Continuar de onde parei")
    expect(comNivel(1)).not.toContain("Continuar de onde parei")
    tela.localizacao.state = {}
    expect(comNivel(2)).not.toContain("Continuar de onde parei")
  })

  it("endereço de fora nunca vira destino (negativo)", () => {
    for (const continuarEm of ["//fora.invalid", "/\\fora", "https://fora.invalid", 3]) {
      tela.localizacao.state = { continuarEm }
      expect(comNivel(2)).not.toContain("Continuar de onde parei")
    }
  })
})

describe("tela de família", () => {
  const convite = {
    id: "c1",
    emailMascarado: "jo***@gm***.com",
    criadoEm: "2026-12-23T12:00:00.000Z",
    expiraEm: "2030-01-15T12:00:00.000Z",
  }

  it("titular que pode convidar vê o formulário e o convite pendente real", () => {
    const cliente = clienteDeTela()
    cliente.setQueryData(CHAVE_DA_SESSAO, { estado: "conta", escopo: CONTA, nivel: 2 })
    cliente.setQueryData(chaveDaFamilia(CONTA), {
      vinculoAceito: false,
      podeConvidar: true,
      pendentes: [convite],
    })
    const html = renderizar(cliente, createElement(Familia))
    expect(html).toContain("Nenhum vínculo familiar aceito ainda.")
    expect(html).toContain("Você pode convidar familiares por e-mail.")
    expect(html).toContain("E-mail do familiar")
    expect(html).toContain("Convidar familiar")
    expect(html).toContain("jo***@gm***.com")
    expect(html).toContain("Válido até")
    expect(html).toContain("Cancelar convite")
  })

  it("só com o CPF, a tela avisa o passo que falta em vez do formulário que seria recusado", () => {
    const cliente = clienteDeTela()
    cliente.setQueryData(chaveDaFamilia(CONTA), {
      vinculoAceito: false,
      podeConvidar: true,
      pendentes: [],
    })
    const html = renderizar(cliente, createElement(Familia))
    expect(html).toContain("Falta um passo para convidar a família")
    expect(html).toContain("E-mail funcional")
    expect(html).not.toContain("E-mail do familiar")
    expect(html).not.toContain("Você pode convidar familiares")
  })

  it("quem não pode convidar não vê o formulário; vínculo aceito é dito como é", () => {
    const cliente = clienteDeTela()
    cliente.setQueryData(chaveDaFamilia(CONTA), {
      vinculoAceito: true,
      podeConvidar: false,
      pendentes: [],
    })
    const html = renderizar(cliente, createElement(Familia))
    expect(html).toContain("Sua conta tem um vínculo familiar aceito.")
    expect(html).toContain("Esta conta não pode enviar convites de família.")
    expect(html).not.toContain("E-mail do familiar")
    expect(html).toContain("Nenhum convite pendente.")
  })

  it("conexão fora mostra sem conexão; 403 oferece Ir para o Início", () => {
    onlineManager.setOnline(false)
    const pausado = clienteDeTela()
    const consulta = pausado.getQueryCache().build(pausado, { queryKey: chaveDaFamilia(CONTA) })
    consulta.setState({ status: "pending", fetchStatus: "paused", data: undefined, error: null })
    expect(renderizar(pausado, createElement(Familia))).toContain("Sem conexão")
    onlineManager.setOnline(true)

    const negado = clienteDeTela()
    falhar(negado, chaveDaFamilia(CONTA), new FalhaDaApi("recusado", 403))
    const html = renderizar(negado, createElement(Familia))
    expect(html).toContain("Não foi possível abrir a sua família")
    expect(html).toContain("Ir para o Início")
  })
})

describe("tela de pessoas bloqueadas", () => {
  it("mostra o nome ou 'Pessoa bloqueada' quando o servidor não manda nome", () => {
    const cliente = clienteDeTela()
    cliente.setQueryData(chaveDosBloqueados(CONTA), [
      { id: "u1", nome: null, bloqueadoEm: "2026-12-01T12:00:00.000Z" },
      { id: "u2", nome: "Bruno", bloqueadoEm: "2026-12-02T12:00:00.000Z" },
    ])
    const html = renderizar(cliente, createElement(Bloqueados))
    expect(html).toContain("Pessoas bloqueadas")
    expect(html).toContain("Pessoa bloqueada")
    expect(html).toContain("Bruno")
    expect(html).toContain("Desbloquear")
    expect(html).toContain("Bloqueada em")
  })

  it("vazio não inventa nome nem botão morto", () => {
    const cliente = clienteDeTela()
    cliente.setQueryData(chaveDosBloqueados(CONTA), [])
    const html = renderizar(cliente, createElement(Bloqueados))
    expect(html).toContain("Você não bloqueou ninguém")
    expect(html).toContain("Voltar para Você")
    expect(html).not.toContain("Desbloquear")
  })
})

describe("tela de Força e unidade", () => {
  const chaves = (html: string) =>
    [...html.matchAll(/<[^>]*role="switch"[^>]*>/g)].map(([tag]) => ({
      nome: /aria-label="([^"]*)"/.exec(tag)?.[1],
      ligada: tag.includes('aria-checked="true"'),
      desabilitada: /\sdata-disabled=/.test(tag),
    }))

  it("diz quem vê, mostra os valores e as duas chaves desligadas por padrão", () => {
    const cliente = clienteDeTela()
    cliente.setQueryData(chaveDaAfiliacao(CONTA), {
      armedForce: "marinha",
      om: "1º Distrito Naval",
      armedForceVisible: false,
      omVisible: false,
    })
    const html = renderizar(cliente, createElement(ForcaOm))
    expect(html).toContain("Força e unidade")
    expect(html).toContain("Unidade (OM)")
    expect(html).toContain(
      "Só aparece se você quiser. Quem vê: membros da sua cidade com a conta confirmada.",
    )
    expect(html).not.toContain("Outras pessoas não têm acesso")
    expect(html).toContain("1º Distrito Naval")
    expect(html).toContain("Salvar")
    expect(chaves(html)).toEqual([
      { nome: "Mostrar minha Força no perfil", ligada: false, desabilitada: false },
      { nome: "Mostrar minha unidade (OM) no perfil", ligada: false, desabilitada: false },
    ])
  })

  it("uma chave ligada não liga a outra; sem valor a chave não pode ser ligada", () => {
    const cliente = clienteDeTela()
    cliente.setQueryData(chaveDaAfiliacao(CONTA), {
      armedForce: "marinha",
      om: null,
      armedForceVisible: true,
      omVisible: false,
    })
    const html = renderizar(cliente, createElement(ForcaOm))
    expect(chaves(html)).toEqual([
      { nome: "Mostrar minha Força no perfil", ligada: true, desabilitada: false },
      { nome: "Mostrar minha unidade (OM) no perfil", ligada: false, desabilitada: true },
    ])
    expect(html).toContain("Preencha a unidade para poder mostrar.")
  })

  it("quando o cliente não traz a afiliação, não inventa valores nem formulário", () => {
    const cliente = clienteDeTela()
    falhar(cliente, chaveDaAfiliacao(CONTA), new FalhaDaApi("nao-encontrado", 404))
    const html = renderizar(cliente, createElement(ForcaOm))
    expect(html).toContain("não estão disponíveis para esta conta")
    expect(html).not.toContain("no perfil")
    expect(html).not.toContain("Salvar")
  })

  it("erro 5xx mostra falha com tentar de novo, não indisponível para a conta", () => {
    const cliente = clienteDeTela()
    falhar(cliente, chaveDaAfiliacao(CONTA), new FalhaDaApi("indisponivel", 503))
    const html = renderizar(cliente, createElement(ForcaOm))
    expect(html).toContain("Não carregou a Força e a unidade")
    expect(html).toContain("Tentar de novo")
    expect(html).not.toContain("não estão disponíveis para esta conta")
  })
})

describe("tela de conta e privacidade", () => {
  it("mostra os documentos legais, sair e apagar a conta", () => {
    const cliente = clienteDeTela()
    const html = renderizar(cliente, createElement(Conta))
    expect(html).toContain("Conta e privacidade")
    expect(html).toContain("Política de Privacidade")
    expect(html).toContain("Termo de Uso")
    expect(html).toContain("Código de Conduta")
    expect(html).toContain("Sair da conta")
    expect(html).toContain("Excluir conta")
  })
})

describe("tela de apagar a conta", () => {
  it("conta vê o aviso inteiro, o prazo legal e a confirmação por APAGAR", () => {
    const cliente = clienteDeTela()
    const html = renderizar(cliente, createElement(ApagarConta))
    expect(html).toContain("Excluir conta")
    expect(html).toContain("O que acontece agora")
    expect(html).toContain("O que sai no prazo")
    expect(html).toContain("15")
    expect(html).toContain("O que permanece")
    expect(html).toContain("6 meses")
    expect(html).toContain("Marco Civil")
    expect(html).toContain("Digite APAGAR para confirmar")
    expect(html).toContain("A exclusão não pode ser desfeita.")
  })

  it("visitante e entrada veem convite para entrar, sem formulário", () => {
    for (const estado of ["visitante", "entrada"] as const) {
      const cliente = clienteDeTela(estado)
      const html = renderizar(cliente, createElement(ApagarConta))
      expect(html).toContain("Entre na sua conta para pedir a exclusão")
      expect(html).toContain("Entrar")
      expect(html).not.toContain("Digite APAGAR para confirmar")
    }
  })

  it("falha na leitura da sessão mostra erro com tentar de novo", () => {
    const cliente = new QueryClient({
      defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
    })
    falhar(cliente, CHAVE_DA_SESSAO, new FalhaDaApi("indisponivel", 503))
    const html = renderizar(cliente, createElement(ApagarConta))
    expect(html).toContain("Tentar de novo")
  })
})
