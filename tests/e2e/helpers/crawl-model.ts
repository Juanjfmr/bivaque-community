// Só o que ainda tem dono: o mapa de arquivo de página para rota, usado por
// tests/unit/infra/lan-troca-redirect.test.ts. O rastreador de links em runtime
// (link-crawl.spec.ts) saiu com as telas do app; a nova interface recria o seu.

/** "(shell)/pedidos/[id]/page.tsx" -> "/pedidos/[id]". Grupos entre parênteses somem da URL. */
export function routeFromFile(file: string): string {
  const parts = file
    .replaceAll("\\", "/")
    .split("/")
    .slice(0, -1)
    .filter((part) => part !== "" && !(part.startsWith("(") && part.endsWith(")")))
  return `/${parts.join("/")}`
}
