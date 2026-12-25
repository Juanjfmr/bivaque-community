import type { Metadata } from "next"
import Link from "next/link"
import { EntryShell } from "../../components/entry/entry-shell"
import { FormularioDeRemocao } from "./form"
import "./remover-negocio.css"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Tirar meu negócio do Bivaque",
}

export default function RemoverNegocioPage() {
  return (
    <EntryShell>
      <main className="remover-negocio">
        <div className="en en-form">
          <h1 className="en-h1">Tirar meu negócio do Bivaque</h1>
          <p className="en-lead">
            Não precisa ter conta. Informe o nome e o telefone do negócio. Usamos esses dados só
            para atender o pedido.
          </p>
          <FormularioDeRemocao />
          <p>
            <Link href="/privacidade">Política de privacidade</Link>
          </p>
        </div>
      </main>
    </EntryShell>
  )
}
