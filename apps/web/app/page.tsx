import type { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
  title: "Bivaque",
  description: "Comunidade privada Bivaque.",
  alternates: { canonical: "/" },
}

export default function HomePage() {
  return (
    <main>
      <h1>Bivaque</h1>
      <p>
        <Link href="/login">Entrar</Link>
      </p>
    </main>
  )
}
