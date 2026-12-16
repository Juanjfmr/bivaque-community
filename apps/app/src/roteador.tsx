import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router"

function EmReconstrucao() {
  return <p className="bv-body">Bivaque — em reconstrução</p>
}

const raiz = createRootRoute({ component: EmReconstrucao })
const indice = createRoute({ getParentRoute: () => raiz, path: "/", component: EmReconstrucao })

// A reescrita do roteador precisa de uma origem HTTP no iOS.
const origem =
  typeof window !== "undefined" && window.location.protocol === "capacitor:"
    ? "http://localhost"
    : undefined

export const roteador = createRouter({
  basepath: "/app",
  ...(origem === undefined ? {} : { origin: origem }),
  routeTree: raiz.addChildren([indice]),
  scrollRestoration: false,
  // Prefetch por intenção (V4 §1.2): ao tocar ou passar o mouse num link, o
  // código e o loader da rota começam a carregar. As telas novas entram com
  // lazyRouteComponent e herdam isto.
  defaultPreload: "intent",
  defaultPreloadDelay: 50,
  defaultNotFoundComponent: EmReconstrucao,
})
