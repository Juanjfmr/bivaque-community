import { rotaPeloCaminho } from "@/lib/navegacao/rotas"

const TITULOS_DAS_ABAS: Readonly<Record<string, string>> = {
  "/": "Explorar",
  "/inicio": "Explorar",
  "/comunidade": "Comunidade",
  "/negocios": "Negócios",
  "/voce": "Você",
}

/** Título da página (document.title) para cada caminho do roteador. */
export function tituloDaPagina(caminho: string): string {
  if (caminho === "/entrar" || caminho.startsWith("/entrar/")) return "Entrar · Bivaque"
  if (caminho === "/dev/ds") return "Design System · Bivaque"
  const dasAbas = TITULOS_DAS_ABAS[caminho]
  if (dasAbas !== undefined) return `${dasAbas} · Bivaque`
  const rota = rotaPeloCaminho(caminho)
  return rota === undefined ? "Página não encontrada · Bivaque" : `${rota.titulo} · Bivaque`
}
