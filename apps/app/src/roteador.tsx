import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router"

function EmReconstrucao() {
  return <p>Bivaque — em reconstrução</p>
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
  defaultNotFoundComponent: EmReconstrucao,
})
