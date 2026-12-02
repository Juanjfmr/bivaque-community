import type { RouteComponent, SearchMiddleware } from "@tanstack/react-router"
import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from "@tanstack/react-router"

import { esquecerEntradaDeOutroDocumento } from "@/lib/navegacao/dom"
import { origemDoRoteador } from "@/lib/navegacao/origem"
import { buscaDoEnderecoAntigo, ENDERECOS_ANTIGOS_DO_MERCADO, ROTAS } from "@/lib/navegacao/rotas"
import { Casca } from "@/src/casca/Casca"
import { TelaDeEntrada } from "@/src/entrada/TelaDeEntrada"
import { AdministrarGrupo } from "@/src/grupos/AdministrarGrupo"
import { MeuNegocio } from "@/src/meu-negocio/MeuNegocio"
import { modoDeProvaAtivo } from "@/src/modo-de-prova"
import { PedidoNovo } from "@/src/negocios/PedidoNovo"
import { Ajuda } from "@/src/telas/Ajuda"
import { AlertasDeImovel } from "@/src/telas/AlertasDeImovel"
import { Anuncio } from "@/src/telas/Anuncio"
import { ApagarConta } from "@/src/telas/ApagarConta"
import { Avisos } from "@/src/telas/Avisos"
import { Bloqueados } from "@/src/telas/Bloqueados"
import { Busca } from "@/src/telas/Busca"
import { Chamados } from "@/src/telas/Chamados"
import { CidadeConsulta } from "@/src/telas/CidadeConsulta"
import { Comunidade } from "@/src/telas/Comunidade"
import { Conduta } from "@/src/telas/Conduta"
import { Contato } from "@/src/telas/Contato"
import { Conversa } from "@/src/telas/Conversa"
import { Conversas } from "@/src/telas/Conversas"
import { Evento } from "@/src/telas/Evento"
import { Grupo } from "@/src/telas/Grupo"
import { Guia } from "@/src/telas/Guia"
import { Inicio } from "@/src/telas/Inicio"
import { MeusAnuncios } from "@/src/telas/MeusAnuncios"
import { Minhas } from "@/src/telas/Minhas"
import { Negocio } from "@/src/telas/Negocio"
import { Ocultados } from "@/src/telas/Ocultados"
import { Pedido } from "@/src/telas/Pedido"
import { Pedidos } from "@/src/telas/Pedidos"
import { PerfilDeMembro } from "@/src/telas/PerfilDeMembro"
import { Pergunta } from "@/src/telas/Pergunta"
import { Privacidade } from "@/src/telas/Privacidade"
import { Publicacao } from "@/src/telas/Publicacao"
import { TelaIndisponivel } from "@/src/telas/TelaIndisponivel"
import { Termos } from "@/src/telas/Termos"
import { VerbeteDoGuia } from "@/src/telas/VerbeteDoGuia"
import { Voce } from "@/src/telas/Voce"

/**
 * A árvore de rotas, montada a partir do catálogo. O TanStack Router é o único
 * dono do histórico: tudo aqui passa por ele, nada por `pushState` cru.
 */
const raiz = createRootRoute({
  component: Casca,
  notFoundComponent: () => <TelaIndisponivel />,
})

/**
 * Nas rotas que persistem busca (filtros na URL), o search sobrevive às
 * navegações que não mexem nele — inclusive as regravações de estado da entrada
 * (rolagem, foco) que a camada fina faz em `replace`. Quem passa `search` explícito
 * manda; sem ele, o filtro atual continua no endereço (LAN-F06). A troca de aba
 * passa `search: {}` explícito (`buscaAoTrocarDeRota`): o filtro da aba
 * anterior não segue para a nova.
 */
const manterBusca: SearchMiddleware<Record<string, unknown>> = (ctx) => {
  const atual = ctx.search ?? {}
  // O tipo público não declara, mas o segundo argumento de `next` pede o meta:
  // ele diz se o pedido passou `search` explícito (o filtro da tela) ou não —
  // no segundo caso o endereço mantém o que está lá (LAN-F06).
  const saida = ctx.next as unknown as (
    nova: Record<string, unknown>,
    coletar?: boolean,
  ) => { search?: Record<string, unknown>; meta?: Record<string, unknown> }
  const resultado = saida(atual, true)
  return resultado.meta && "explicit" in resultado.meta ? (resultado.search ?? atual) : atual
}

const BUSCA_PERSISTENTE = { middlewares: [manterBusca] }
// Só rotas vivas: os endereços antigos do Mercado (desapegos, imóveis, catálogo)
// não estão aqui porque não são páginas — são redirecionamento, declarados com
// `search: BUSCA_PERSISTENTE` nos próprios (`enderecosAntigos`).
const ROTAS_COM_BUSCA = new Set([
  "mercado",
  "busca",
  "guia",
  // RUN-170: `/app/voce?mudar=<id>` abre o formulário de mudança com o destino
  // escolhido; sem a busca declarada, o roteador descarta o parâmetro.
  "voce",
  // F07 (RUN-177): `/app/pedidos/novo?destino=<negocio>` é a folha do pedido
  // aberta por URL. Sem a busca declarada o destino se perderia na recarga.
  "pedido-novo",
  // TROCA-005: a aba de Meu negócio e a seção da Ajuda vivem na URL; a busca
  // precisa sobreviver às regravações de estado da entrada.
  "meu-negocio",
  "ajuda",
])

/**
 * As telas reais do produto entram aqui conforme cada onda. Fora do modo de
 * prova, a rota usa a tela real; em modo de prova continua valendo a tela de
 * prova, que é o instrumento da bateria da onda 1 — a medição antiga não muda
 * até a revisão do instrumento de cada onda.
 */
const TELAS_REAIS: Readonly<Partial<Record<string, RouteComponent>>> = {
  ajuda: Ajuda,
  "alertas-de-imovel": AlertasDeImovel,
  anuncio: Anuncio,
  "apagar-conta": ApagarConta,
  avisos: Avisos,
  bloqueados: Bloqueados,
  chamados: Chamados,
  cidade: CidadeConsulta,
  conduta: Conduta,
  contato: Contato,
  dono: lazyRouteComponent(() => import("@/src/telas/Dono"), "Dono"),
  entrar: TelaDeEntrada,
  ocultados: Ocultados,
  privacidade: Privacidade,
  "termos-de-uso": Termos,
  voce: Voce,
  conversa: Conversa,
  conversas: Conversas,
  negocio: Negocio,
  agenda: lazyRouteComponent(() => import("@/src/telas/Agenda"), "Agenda"),
  busca: Busca,
  comunidade: Comunidade,
  evento: Evento,
  grupo: Grupo,
  "grupo-administrar": AdministrarGrupo,
  guia: Guia,
  inicio: Inicio,
  mercado: lazyRouteComponent(() => import("@/src/telas/Mercado"), "Mercado"),
  "meus-anuncios": MeusAnuncios,
  "meu-negocio": MeuNegocio,
  pedido: Pedido,
  "pedido-novo": PedidoNovo,
  pedidos: Pedidos,
  minhas: Minhas,
  negocios: lazyRouteComponent(() => import("@/src/negocios/Negocios"), "Negocios"),
  pergunta: Pergunta,
  perfil: PerfilDeMembro,
  publicacao: Publicacao,
  salvos: lazyRouteComponent(() => import("@/src/telas/Salvos"), "Salvos"),
  verbete: VerbeteDoGuia,
}

// Entrega o componente lazy ao TanStack, que espera a carga antes de trocar
// de rota. A casca e a restauração de histórico ficam no mesmo lugar.
const TelaDeProva = import.meta.env.DEV
  ? lazyRouteComponent(() => import("@/src/telas/TelaDeProva"), "TelaDeProva")
  : null

function telaDaRota(nome: string): RouteComponent {
  const real = TELAS_REAIS[nome] ?? TelaIndisponivel
  if (TelaDeProva !== null && modoDeProvaAtivo()) {
    const Prova = TelaDeProva
    return Object.assign(() => <Prova nome={nome} />, { preload: () => Prova.preload?.() })
  }
  return real
}

// `/app` é a raiz da base: mostra o Início no próprio endereço.
const indice = createRoute({
  getParentRoute: () => raiz,
  path: "/",
  component: telaDaRota("inicio"),
})

const paginas = ROTAS.filter(
  (rota) =>
    rota.nome !== "mercado" &&
    rota.nome !== "indisponivel" &&
    ENDERECOS_ANTIGOS_DO_MERCADO[rota.nome] === undefined,
).flatMap((rota) => {
  const Tela = telaDaRota(rota.nome)
  const busca = ROTAS_COM_BUSCA.has(rota.nome) ? { search: BUSCA_PERSISTENTE } : {}
  const definicoes = [
    createRoute({ getParentRoute: () => raiz, path: rota.caminho, component: Tela, ...busca }),
  ]
  if (rota.caminhoSemParametro !== null) {
    definicoes.push(
      createRoute({
        getParentRoute: () => raiz,
        path: rota.caminhoSemParametro,
        component: Tela,
        ...busca,
      }),
    )
  }
  return definicoes
})

/**
 * Os endereços antigos do Mercado (NAV-002: `/desapegos`, `/catalogo`,
 * `/imoveis`) redirecionam em replace para `/mercado`, na aba que
 * representavam, com os filtros que vieram na URL. O `beforeLoad` roda antes de
 * a tela montar: a lista certa é lida uma vez, no endereço novo, e o histórico
 * não ganha entrada.
 */
const enderecosAntigos = Object.entries(ENDERECOS_ANTIGOS_DO_MERCADO).flatMap(([nome]) => {
  const rota = ROTAS.find((linha) => linha.nome === nome)
  if (rota === undefined) return []
  return [
    createRoute({
      getParentRoute: () => raiz,
      path: rota.caminho,
      search: BUSCA_PERSISTENTE,
      beforeLoad: ({ search }) => {
        const busca = buscaDoEnderecoAntigo(nome, search as Record<string, unknown>)
        if (busca === null) return
        throw redirect({ to: "/mercado", search: busca, replace: true })
      },
      component: () => null,
    }),
  ]
})

// O Mercado tem um endereço só (NAV-002): a aba (desapegos, imóveis, negócios)
// e os filtros vivem na busca. Negócios é a tela do Mercado da cidade: com
// `?aba=negocios` o próprio Mercado a renderiza, e `/negocios` continua como
// está — sem salto e sem trocar o endereço.
const mercado = createRoute({
  getParentRoute: () => raiz,
  path: "/mercado",
  component: telaDaRota("mercado"),
  search: BUSCA_PERSISTENTE,
})

/**
 * A galeria de prova. **Não está no catálogo**: nenhum link do app leva até
 * ela, ela não acende aba e, sem o modo de prova ligado, o endereço é o mesmo
 * fallback de qualquer endereço fora do catálogo. É andaime de bateria, não
 * tela de produto.
 */
const galeria = createRoute({
  getParentRoute: () => raiz,
  path: "/galeria",
  component:
    import.meta.env.DEV && modoDeProvaAtivo()
      ? lazyRouteComponent(() => import("@/src/galeria/TelaGaleria"), "TelaGaleria")
      : TelaIndisponivel,
})

const mercadoLab = createRoute({
  getParentRoute: () => raiz,
  path: "/galeria/mercado",
  component: import.meta.env.DEV
    ? lazyRouteComponent(() => import("@/src/galeria/mercado/MercadoLab"), "MercadoLab")
    : TelaIndisponivel,
})

const arvore = raiz.addChildren([
  indice,
  ...paginas,
  ...enderecosAntigos,
  mercado,
  galeria,
  mercadoLab,
])

// Antes de o roteador ler a localização inicial: a entrada que veio de outro
// documento só vale quando a pessoa recarregou ou voltou/avançou.
esquecerEntradaDeOutroDocumento()

const origem = typeof window === "undefined" ? undefined : origemDoRoteador(window.location)

export const roteador = createRouter({
  basepath: "/app",
  ...(origem === undefined ? {} : { origin: origem }),
  routeTree: arvore,
  // A rolagem é da entrada do app, restaurada pela camada fina depois da carga.
  scrollRestoration: false,
  defaultNotFoundComponent: () => <TelaIndisponivel />,
})
