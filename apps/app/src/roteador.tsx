import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useLocation,
} from "@tanstack/react-router"
import { useEffect } from "react"
import { componenteDaRota } from "@/src/navegacao/preguicoso"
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

const carregarExplorar = () => import("./telas/Explorar")

const explorar = createRoute({
  getParentRoute: () => abas,
  path: "/",
  component: componenteDaRota(carregarExplorar, "Explorar"),
  errorComponent: ErroDaTela,
})

// O catálogo de rotas (lib/navegacao/rotas.ts) nomeia o Início em `/inicio`;
// a raiz pública `/app` mostra a mesma tela em `/`.
const inicio = createRoute({
  getParentRoute: () => abas,
  path: "/inicio",
  component: componenteDaRota(carregarExplorar, "Explorar"),
  errorComponent: ErroDaTela,
})

const comunidade = createRoute({
  getParentRoute: () => abas,
  path: "/comunidade",
  component: componenteDaRota(() => import("./telas/Comunidade"), "Comunidade"),
  errorComponent: ErroDaTela,
})

const busca = createRoute({
  getParentRoute: () => abas,
  path: "/busca",
  component: componenteDaRota(() => import("./telas/explorar/Busca"), "Busca"),
  errorComponent: ErroDaTela,
})

const negocios = createRoute({
  getParentRoute: () => abas,
  path: "/negocios",
  component: componenteDaRota(() => import("./telas/Negocios"), "Negocios"),
  errorComponent: ErroDaTela,
})

const negocio = createRoute({
  getParentRoute: () => abas,
  path: "/negocio/$id",
  component: componenteDaRota(() => import("./telas/negocios/Ficha"), "Ficha"),
  errorComponent: ErroDaTela,
})

const sugerirNegocio = createRoute({
  getParentRoute: () => abas,
  path: "/negocios/sugerir",
  component: componenteDaRota(() => import("./telas/negocios/Sugerir"), "Sugerir"),
  errorComponent: ErroDaTela,
})

const indicar = createRoute({
  getParentRoute: () => abas,
  path: "/indicar",
  component: componenteDaRota(() => import("./telas/negocios/Indicar"), "Indicar"),
  errorComponent: ErroDaTela,
})

// F08: o Guia da cidade e o verbete entram sob demanda, como Negócios.
const guia = createRoute({
  getParentRoute: () => abas,
  path: "/guia",
  component: componenteDaRota(() => import("./telas/guia/Guia"), "Guia"),
  errorComponent: ErroDaTela,
})

const verbete = createRoute({
  getParentRoute: () => abas,
  path: "/guia/$id",
  component: componenteDaRota(() => import("./telas/guia/Verbete"), "Verbete"),
  errorComponent: ErroDaTela,
})

// F02: saúde e escolas da lista oficial, com página própria por lugar.
const lugares = createRoute({
  getParentRoute: () => abas,
  path: "/lugares",
  component: componenteDaRota(() => import("./telas/lugares/Lugares"), "Lugares"),
  errorComponent: ErroDaTela,
})

const lugar = createRoute({
  getParentRoute: () => abas,
  path: "/lugar/$id",
  component: componenteDaRota(() => import("./telas/lugares/Lugar"), "Lugar"),
  errorComponent: ErroDaTela,
})

const pergunta = createRoute({
  getParentRoute: () => abas,
  path: "/pergunta/$id",
  component: componenteDaRota(() => import("./telas/comunidade/Pergunta"), "Pergunta"),
  errorComponent: ErroDaTela,
})

// F10: o perfil de outra pessoa, aberto pelo nome de quem perguntou ou respondeu.
const perfil = createRoute({
  getParentRoute: () => abas,
  path: "/perfil/$id",
  component: componenteDaRota(() => import("./telas/comunidade/Perfil"), "Perfil"),
  errorComponent: ErroDaTela,
})

const perguntar = createRoute({
  getParentRoute: () => abas,
  path: "/perguntar",
  component: componenteDaRota(() => import("./telas/comunidade/Perguntar"), "Perguntar"),
  errorComponent: ErroDaTela,
})

const carregarFormularioDeAnuncio = () => import("./telas/comunidade/AnuncioForm")

// Desapegos (F06): detalhe, publicar e editar entram sob demanda.
const anuncio = createRoute({
  getParentRoute: () => abas,
  path: "/anuncio/$id",
  component: componenteDaRota(() => import("./telas/comunidade/Anuncio"), "Anuncio"),
  errorComponent: ErroDaTela,
})

const anunciar = createRoute({
  getParentRoute: () => abas,
  path: "/anunciar",
  component: componenteDaRota(carregarFormularioDeAnuncio, "Anunciar"),
  errorComponent: ErroDaTela,
})

const editarAnuncio = createRoute({
  getParentRoute: () => abas,
  path: "/anuncio/$id/editar",
  component: componenteDaRota(carregarFormularioDeAnuncio, "EditarAnuncio"),
  errorComponent: ErroDaTela,
})

// F09: caixa de conversas, conversa e avisos entram sob demanda.
const conversas = createRoute({
  getParentRoute: () => abas,
  path: "/conversas",
  component: componenteDaRota(() => import("./telas/conversas/Conversas"), "Conversas"),
  errorComponent: ErroDaTela,
})

const conversa = createRoute({
  getParentRoute: () => abas,
  path: "/conversa/$id",
  component: componenteDaRota(() => import("./telas/conversas/Conversa"), "Conversa"),
  errorComponent: ErroDaTela,
})

const avisos = createRoute({
  getParentRoute: () => abas,
  path: "/avisos",
  component: componenteDaRota(() => import("./telas/avisos/Avisos"), "Avisos"),
  errorComponent: ErroDaTela,
})

const carregarVoce = () => import("./telas/Voce")

const voce = createRoute({
  getParentRoute: () => abas,
  path: "/voce",
  component: componenteDaRota(carregarVoce, "Voce"),
  errorComponent: ErroDaTela,
})

const salvos = createRoute({
  getParentRoute: () => abas,
  path: "/salvos",
  component: componenteDaRota(() => import("./telas/voce/Salvos"), "Salvos"),
  errorComponent: ErroDaTela,
})

const bloqueados = createRoute({
  getParentRoute: () => abas,
  path: "/bloqueados",
  component: componenteDaRota(() => import("./telas/voce/Bloqueados"), "Bloqueados"),
  errorComponent: ErroDaTela,
})

// F02: a consulta a outra cidade, só leitura, aberta pela pílula da cidade.
const cidade = createRoute({
  getParentRoute: () => abas,
  path: "/cidade/$id",
  component: componenteDaRota(() => import("./telas/cidade/Cidade"), "Cidade"),
  errorComponent: ErroDaTela,
})

// F12: a Minha Mudança mora em Você e abre também pelo cartão do Explorar.
const mudanca = createRoute({
  getParentRoute: () => abas,
  path: "/mudanca",
  component: componenteDaRota(() => import("./telas/mudanca/Mudanca"), "Mudanca"),
  errorComponent: ErroDaTela,
})

// F07: Meu negócio — a página do próprio membro, aberta pelo Você e pelo Criar.
const meuNegocio = createRoute({
  getParentRoute: () => abas,
  path: "/meu-negocio",
  component: componenteDaRota(() => import("./telas/meu-negocio/MeuNegocio"), "MeuNegocio"),
  errorComponent: ErroDaTela,
})

// F10: a exclusão fica fora da guarda das abas para sobreviver ao fim da sessão.
const apagarConta = createRoute({
  getParentRoute: () => raiz,
  path: "/apagar-conta",
  component: componenteDaRota(carregarVoce, "P"),
})

const carregarEntrar = () => import("./telas/Entrar")

// O catálogo tem `/entrar/$estado` com a forma sem parâmetro `/entrar`.
const entrar = createRoute({
  getParentRoute: () => raiz,
  path: "/entrar",
  component: componenteDaRota(carregarEntrar, "Entrar"),
  errorComponent: ErroDaTela,
})

const entrarNoEstado = createRoute({
  getParentRoute: () => raiz,
  path: "/entrar/$estado",
  component: componenteDaRota(carregarEntrar, "Entrar"),
  errorComponent: ErroDaTela,
})

// A vitrine do Design System só existe em desenvolvimento: no build, o import some.
const rotasDeDesenvolvimento = import.meta.env.DEV
  ? [
      createRoute({
        getParentRoute: () => raiz,
        path: "/dev/ds",
        component: componenteDaRota(() => import("./dev/vitrine"), "Vitrine"),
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
      indicar,
      guia,
      verbete,
      lugares,
      lugar,
      pergunta,
      perfil,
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
      cidade,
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
  // componenteDaRota e herdam isto.
  defaultPreload: "intent",
  defaultPreloadDelay: 50,
  defaultPendingComponent: Carregando,
  defaultNotFoundComponent: NaoEncontrado,
})
