import { defaultParseSearch, defaultStringifySearch } from "@tanstack/react-router"

/**
 * O `search` do roteador preserva `q` como string: o `defaultParseSearch`
 * transforma `1e2` em 100 (JSON numérico) e o valor digitado sumiria do filtro.
 * O resto dos parâmetros segue o parse padrão; o que veio cru em `q` volta
 * como string quando o parse padrão não o devolveu assim.
 */
export function parseSearchDaUrl(busca: string): Record<string, unknown> {
  const analisada = defaultParseSearch(busca) as Record<string, unknown>
  const q = new URLSearchParams(busca).get("q")
  if (q !== null && typeof analisada["q"] !== "string") analisada["q"] = q
  return analisada
}

/**
 * O `q` textual volta cru no endereço, sem aspas de JSON (o
 * `defaultStringifySearch` poria `%2242%22` em texto que parece número,
 * booleano ou null). Os demais parâmetros seguem o padrão.
 */
export function stringifySearchDaUrl(busca: Record<string, unknown>): string {
  const partes: string[] = []
  for (const [chave, valor] of Object.entries(busca)) {
    if (valor === undefined) continue
    if (chave === "q" && typeof valor === "string") {
      partes.push(new URLSearchParams({ q: valor }).toString())
      continue
    }
    const parte = defaultStringifySearch({ [chave]: valor })
    if (parte !== "") partes.push(parte.slice(1))
  }
  return partes.length === 0 ? "" : `?${partes.join("&")}`
}
