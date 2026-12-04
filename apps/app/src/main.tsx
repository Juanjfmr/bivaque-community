import { Capacitor } from "@capacitor/core"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"
import { useEffect } from "react"
import { createRoot } from "react-dom/client"

import { ProvedorDeAvisos } from "@/components/bivaque/avisos"
import { useCorDaBarraDoSistema } from "@/src/casca/tema"
import { ProvedorDeCargas } from "@/src/contexto/cargas"
import { ProvedorDaCasca } from "@/src/contexto/casca"
import { roteador } from "@/src/roteador"
import "./styles.css"

const cliente = new QueryClient()
const elemento = document.getElementById("root")
if (!elemento) throw new Error("Raiz do Bivaque não encontrada")

function Aplicacao() {
  useCorDaBarraDoSistema()
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      void import("@/lib/nativo/ciclo").then(({ iniciarCicloDaSessao }) => iniciarCicloDaSessao())
      void import("@/src/nativo/autenticacao").then(({ ouvirAutenticacao }) => ouvirAutenticacao())
      void import("@/src/nativo/links").then(({ ouvirLinksNativos }) => ouvirLinksNativos())
    }
  }, [])
  return (
    <QueryClientProvider client={cliente}>
      <ProvedorDaCasca>
        <ProvedorDeAvisos>
          <ProvedorDeCargas>
            <RouterProvider router={roteador} />
          </ProvedorDeCargas>
        </ProvedorDeAvisos>
      </ProvedorDaCasca>
    </QueryClientProvider>
  )
}

// O catálogo de peças existe apenas no servidor de desenvolvimento.
const caminho = window.location.pathname
const prefixo = `${import.meta.env.BASE_URL}previa/`

if (import.meta.env.DEV && caminho.startsWith(`${prefixo}pecas`)) {
  void import("@/src/pecas/GaleriaDePecas").then(({ GaleriaDePecas }) =>
    createRoot(elemento).render(<GaleriaDePecas />),
  )
} else {
  createRoot(elemento).render(<Aplicacao />)
}
