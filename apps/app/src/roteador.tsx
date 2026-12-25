import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  useLocation,
} from "@tanstack/react-router"
import { useEffect } from "react"
import { tituloDaPagina } from "@/src/navegacao/titulo"
import { parseSearchDaUrl, stringifySearchDaUrl } from "@/src/negocios/parseSearch"
import { AvisoSemConexao } from "@/src/telas/AvisoSemConexao"
import { Carregando } from "@/src/telas/Carregando"
import { ErroDaTela } from "@/src/telas/ErroDaTela"
import { MolduraDasAbas } from "@/src/telas/MolduraDasAbas"
import { NaoEncontrado } from "@/src/telas/NaoEncontrado"

function Raiz() {
  const localizacao = useLocation()
  useEffect(() => {
    if (typeof document !== "undefined") document.title = tituloDaPagina(localizacao.pathname)
  }, [localizacao.pathname])
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <AvisoSemConexao />
      <div className="relative min-h-0 flex-1">
        <Outlet />
      </div>
    </div>
  )
}

const raiz = createRootRoute({
  component: Raiz,
  errorComponent: ErroDaTela,
  notFoundComponent: NaoEncontrado,
})

const abas = createRoute({
  getParentRoute: () => raiz,
  id: "abas",
  component: MolduraDasAbas,
  errorComponent: ErroDaTela,
})

const explorar = createRoute({
  getParentRoute: () => abas,
  path: "/",
  component: lazyRouteComponent(() => import("./telas/Explorar"), "Explorar"),
  errorComponent: ErroDaTela,
})

// O catálogo de rotas (lib/navegacao/rotas.ts) nomeia o Início em `/inicio`;
// a raiz pública `/app` mostra a mesma tela em `/`.
const inicio = createRoute({
  getParentRoute: () => abas,
  path: "/inicio",
  component: lazyRouteComponent(() => import("./telas/Explorar"), "Explorar"),
  errorComponent: ErroDaTela,
})

const comunidade = createRoute({
  getParentRoute: () => abas,
  path: "/comunidade",
  component: lazyRouteComponent(() => import("./telas/Comunidade"), "Comunidade"),
  errorComponent: ErroDaTela,
})

const busca = createRoute({
  getParentRoute: () => abas,
  path: "/busca",
  component: lazyRouteComponent(() => import("./telas/explorar/Busca"), "Busca"),
  errorComponent: ErroDaTela,
})

const negocios = createRoute({
  getParentRoute: () => abas,
  path: "/negocios",
  component: lazyRouteComponent(() => import("./telas/Negocios"), "Negocios"),
  errorComponent: ErroDaTela,
})

const negocio = createRoute({
  getParentRoute: () => abas,
  path: "/negocio/$id",
  component: lazyRouteComponent(() => import("./telas/negocios/Ficha"), "Ficha"),
  errorComponent: ErroDaTela,
})

const sugerirNegocio = createRoute({
  getParentRoute: () => abas,
  path: "/negocios/sugerir",
  component: lazyRouteComponent(() => import("./telas/negocios/Sugerir"), "Sugerir"),
  errorComponent: ErroDaTela,
})

// F08: o Guia da cidade e o verbete entram sob demanda, como Negócios.
const guia = createRoute({
  getParentRoute: () => abas,
  path: "/guia",
  component: lazyRouteComponent(() => import("./telas/guia/Guia"), "Guia"),
  errorComponent: ErroDaTela,
})

const verbete = createRoute({
  getParentRoute: () => abas,
  path: "/guia/$id",
  component: lazyRouteComponent(() => import("./telas/guia/Verbete"), "Verbete"),
  errorComponent: ErroDaTela,
})

const pergunta = createRoute({
  getParentRoute: () => abas,
  path: "/pergunta/$id",
  component: lazyRouteComponent(() => import("./telas/comunidade/Pergunta"), "Pergunta"),
  errorComponent: ErroDaTela,
})

const perguntar = createRoute({
  getParentRoute: () => abas,
  path: "/perguntar",
  component: lazyRouteComponent(() => import("./telas/comunidade/Perguntar"), "Perguntar"),
  errorComponent: ErroDaTela,
})

// Desapegos (F06): detalhe, publicar e editar entram sob demanda.
const anuncio = createRoute({
  getParentRoute: () => abas,
  path: "/anuncio/$id",
  component: lazyRouteComponent(() => import("./telas/comunidade/Anuncio"), "Anuncio"),
  errorComponent: ErroDaTela,
})

const anunciar = createRoute({
  getParentRoute: () => abas,
  path: "/anunciar",
  component: lazyRouteComponent(() => import("./telas/comunidade/AnuncioForm"), "Anunciar"),
  errorComponent: ErroDaTela,
})

const editarAnuncio = createRoute({
  getParentRoute: () => abas,
  path: "/anuncio/$id/editar",
  component: lazyRouteComponent(() => import("./telas/comunidade/AnuncioForm"), "EditarAnuncio"),
  errorComponent: ErroDaTela,
})

// F09: caixa de conversas, conversa e avisos entram sob demanda.
const conversas = createRoute({
  getParentRoute: () => abas,
  path: "/conversas",
  component: lazyRouteComponent(() => import("./telas/conversas/Conversas"), "Conversas"),
  errorComponent: ErroDaTela,
})

const conversa = createRoute({
  getParentRoute: () => abas,
  path: "/conversa/$id",
  component: lazyRouteComponent(() => import("./telas/conversas/Conversa"), "Conversa"),
  errorComponent: ErroDaTela,
})

const avisos = createRoute({
  getParentRoute: () => abas,
  path: "/avisos",
  component: lazyRouteComponent(() => import("./telas/avisos/Avisos"), "Avisos"),
  errorComponent: ErroDaTela,
})

const carregarVoce = () => import("./telas/Voce")

const voce = createRoute({
  getParentRoute: () => abas,
  path: "/voce",
  component: lazyRouteComponent(carregarVoce, "Voce"),
  errorComponent: ErroDaTela,
})

const salvos = createRoute({
  getParentRoute: () => abas,
  path: "/salvos",
  component: lazyRouteComponent(() => import("./telas/voce/Salvos"), "Salvos"),
  errorComponent: ErroDaTela,
})

const bloqueados = createRoute({
  getParentRoute: () => abas,
  path: "/bloqueados",
  component: lazyRouteComponent(() => import("./telas/voce/Bloqueados"), "Bloqueados"),
  errorComponent: ErroDaTela,
})

// F12: a Minha Mudança mora em Você e abre também pelo cartão do Explorar.
const mudanca = createRoute({
  getParentRoute: () => abas,
  path: "/mudanca",
  component: lazyRouteComponent(() => import("./telas/mudanca/Mudanca"), "Mudanca"),
  errorComponent: ErroDaTela,
})

// F07: Meu negócio — a página do próprio membro, aberta pelo Você e pelo Criar.
const meuNegocio = createRoute({
  getParentRoute: () => abas,
  path: "/meu-negocio",
  component: lazyRouteComponent(() => import("./telas/meu-negocio/MeuNegocio"), "MeuNegocio"),
  errorComponent: ErroDaTela,
})

// F10: a exclusão fica fora da guarda das abas para sobreviver ao fim da sessão.
const apagarConta = createRoute({
  getParentRoute: () => raiz,
  path: "/apagar-conta",
  component: lazyRouteComponent(carregarVoce, "P"),
})

// O catálogo tem `/entrar/$estado` com a forma sem parâmetro `/entrar`.
const entrar = createRoute({
  getParentRoute: () => raiz,
  path: "/entrar",
  component: lazyRouteComponent(() => import("./telas/Entrar"), "Entrar"),
  errorComponent: ErroDaTela,
})

const entrarNoEstado = createRoute({
  getParentRoute: () => raiz,
  path: "/entrar/$estado",
  component: lazyRouteComponent(() => import("./telas/Entrar"), "Entrar"),
  errorComponent: ErroDaTela,
})

// A vitrine do Design System só existe em desenvolvimento: no build, o import some.
const rotasDeDesenvolvimento = import.meta.env.DEV
  ? [
      createRoute({
        getParentRoute: () => raiz,
        path: "/dev/ds",
        component: lazyRouteComponent(() => import("./dev/vitrine"), "Vitrine"),
        errorComponent: ErroDaTela,
      }),
    ]
  : []

// A reescrita do roteador precisa de uma origem HTTP no iOS.
const origem =
  typeof window !== "undefined" && window.location.protocol === "capacitor:"
    ? "http://localhost"
    : undefined

export const roteador = createRouter({
  basepath: "/app",
  ...(origem === undefined ? {} : { origin: origem }),
  routeTree: raiz.addChildren([
    abas.addChildren([
      explorar,
      inicio,
      comunidade,
      busca,
      negocios,
      negocio,
      sugerirNegocio,
      guia,
      verbete,
      pergunta,
      perguntar,
      anuncio,
      anunciar,
      editarAnuncio,
      conversas,
      conversa,
      avisos,
      voce,
      salvos,
      bloqueados,
      mudanca,
      meuNegocio,
    ]),
    entrar,
    entrarNoEstado,
    apagarConta,
    ...rotasDeDesenvolvimento,
  ]),
  parseSearch: parseSearchDaUrl,
  stringifySearch: stringifySearchDaUrl,
  scrollRestoration: false,
  // Prefetch por intenção (V4 §1.2): ao tocar ou passar o mouse num link, o
  // código e o loader da rota começam a carregar. As telas novas entram com
  // lazyRouteComponent e herdam isto.
  defaultPreload: "intent",
  defaultPreloadDelay: 50,
  defaultPendingComponent: Carregando,
  defaultNotFoundComponent: NaoEncontrado,
})
