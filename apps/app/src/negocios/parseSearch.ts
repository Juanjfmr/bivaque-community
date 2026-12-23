import { defaultParseSearch } from "@tanstack/react-router"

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
