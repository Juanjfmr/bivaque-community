import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
} from "@tanstack/react-router"

function EmReconstrucao() {
  return <p className="text-corpo">Bivaque — em reconstrução</p>
}

const raiz = createRootRoute({ component: Outlet })
const indice = createRoute({ getParentRoute: () => raiz, path: "/", component: EmReconstrucao })

// A vitrine do Design System só existe em desenvolvimento: no build, o import some.
const rotasDeDesenvolvimento = import.meta.env.DEV
  ? [
      createRoute({
        getParentRoute: () => raiz,
        path: "/dev/ds",
        component: lazyRouteComponent(() => import("./dev/vitrine"), "Vitrine"),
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
  routeTree: raiz.addChildren([indice, ...rotasDeDesenvolvimento]),
  scrollRestoration: false,
  // Prefetch por intenção (V4 §1.2): ao tocar ou passar o mouse num link, o
  // código e o loader da rota começam a carregar. As telas novas entram com
  // lazyRouteComponent e herdam isto.
  defaultPreload: "intent",
  defaultPreloadDelay: 50,
  defaultNotFoundComponent: EmReconstrucao,
})
