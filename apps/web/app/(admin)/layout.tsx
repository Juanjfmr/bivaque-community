import Link from "next/link"
import { redirect } from "next/navigation"
import type { ReactNode } from "react"
import { requireOperatorId, requireOperatorPendingMfa } from "../../lib/admin/operator"
import { createServerClient as createServiceClient } from "../../lib/supabase/server"
import { SupabaseAuthProvider } from "../components/bivaque/supabase-auth-provider"
import { OperatorMfa } from "./operator-mfa"
import { OperatorNav } from "./operator-nav"
import "./operator-theme.css"

export default async function AdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  const serviceClient = createServiceClient()
  if (!(await requireOperatorId(serviceClient))) {
    const pending = await requireOperatorPendingMfa(serviceClient)
    if (!pending) redirect("/community")
    return <OperatorMfa factorId={pending.factorId} startedFactorId={pending.startedFactorId} />
  }

  return (
    <SupabaseAuthProvider>
      <div className="operator-panel flex min-h-screen flex-col bg-background text-foreground">
        <nav
          aria-label="Painel do operador"
          className="border-b border-border bg-surface px-4 py-3 sm:px-6"
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2 sm:gap-x-6">
            <span className="text-sm font-semibold tracking-tight">BIVAQUE · Operação</span>
            {/* Os quatro itens viraram componente cliente: só ele sabe qual é a
                rota atual e pode marcar aria-current (RECON-049, fila do lote M). */}
            <OperatorNav />
            <Link
              href="/inicio"
              className="ml-auto inline-flex whitespace-nowrap min-h-11 items-center rounded-md px-3 text-sm text-muted transition-colors duration-[var(--semantic-motion-duration-instant)] hover:text-foreground"
            >
              Sair
            </Link>
          </div>
        </nav>
        {children}
      </div>
    </SupabaseAuthProvider>
  )
}
