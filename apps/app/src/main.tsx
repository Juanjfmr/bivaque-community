import { Capacitor } from "@capacitor/core"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"
import { useEffect } from "react"
import { createRoot } from "react-dom/client"

import "@bivaque/tokens/index.css"
import "@/src/base.css"
import { roteador } from "@/src/roteador"

const cliente = new QueryClient()
const elemento = document.getElementById("root")
if (!elemento) throw new Error("Raiz do Bivaque não encontrada")

function Aplicacao() {
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      void import("@/lib/nativo/ciclo").then(({ iniciarCicloDaSessao }) => iniciarCicloDaSessao())
      void import("@/src/nativo/autenticacao").then(({ ouvirAutenticacao }) => ouvirAutenticacao())
      void import("@/src/nativo/links").then(({ ouvirLinksNativos }) => ouvirLinksNativos())
    }
  }, [])
  return (
    <QueryClientProvider client={cliente}>
      <RouterProvider router={roteador} />
    </QueryClientProvider>
  )
}

createRoot(elemento).render(<Aplicacao />)
