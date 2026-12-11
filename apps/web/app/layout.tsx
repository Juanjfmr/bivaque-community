import type { Metadata, Viewport } from "next"
import { headers } from "next/headers"
import type { ReactNode } from "react"
import { ServiceWorkerRegistration } from "./components/bivaque/service-worker-registration"
import "./globals.css"

export const metadata: Metadata = {
  applicationName: "Bivaque",
  description: "Comunidade privada Bivaque.",
  title: "Bivaque",
  manifest: "/api/manifest",
}

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#FAFBF8",
}

type RootLayoutProperties = Readonly<{
  children: ReactNode
}>

// PORT-001 (R73): o `SupabaseAuthProvider` saiu daqui. Ele devolve `null` até
// montar no cliente, e envolver o `<body>` inteiro apagava o HTML do servidor —
// inclusive a landing pública, que não usa Supabase e precisa ser lida pelo
// Google e pelas prévias de link. Cada grupo de rotas que usa o cliente do
// navegador monta o provider no próprio layout: `(admin)`, `(owner)`,
// `(preauth)`, `(provider)`, `(shell)` e `auth/`.
export default async function RootLayout({ children }: RootLayoutProperties) {
  await headers()
  return (
    <html lang="pt-BR" data-theme="bivaque">
      <body className="bg-background text-foreground antialiased">
        {children}
        <ServiceWorkerRegistration />
      </body>
    </html>
  )
}
