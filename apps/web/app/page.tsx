import type { Metadata } from "next"
import { headers } from "next/headers"
import Script from "next/script"
import { CONTEUDO } from "./pagina-inicial-conteudo"
import "./pagina-inicial.css"

const TITULO = "Bivaque: indicações entre famílias de militares"
const DESCRICAO =
  "Mudou de cidade? No Bivaque, famílias de militares indicam eletricista, faxina, frete, escola e o que mais você precisar na cidade nova. Gratuito e independente."
const PREVIA = {
  url: "https://www.bivaque.app/previa.jpg",
  width: 1200,
  height: 630,
  alt: "Família chegando de mudança à casa nova, com a porta acesa e alguém acenando no portão",
}

export const metadata: Metadata = {
  title: TITULO,
  description: DESCRICAO,
  alternates: { canonical: "https://www.bivaque.app/" },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Bivaque",
    url: "https://www.bivaque.app/",
    title: "Mudar de cidade não precisa ser começar do zero",
    description: "Famílias de militares contam em quem confiam na cidade. Gratuito.",
    images: [PREVIA],
  },
  twitter: { card: "summary_large_image", images: [PREVIA] },
}

export default async function HomePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined
  return (
    <>
      <link
        rel="preload"
        as="image"
        href="/pagina-inicial/chegada-m.webp"
        media="(max-width:900px)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        href="/pagina-inicial/chegada.webp"
        media="(min-width:901px)"
        fetchPriority="high"
      />
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: marcação fixa do próprio repositório, sem dado de usuário */}
      <div className="lp" dangerouslySetInnerHTML={{ __html: CONTEUDO }} />
      <Script src="/pagina-inicial/comportamento.js" nonce={nonce} />
    </>
  )
}
