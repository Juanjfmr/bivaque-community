import { horaDaCaixa } from "./texto"

/** "há 3 h" no lugar de "3 h"; "agora", "ontem" e datas ficam como estão. */
export function haQuanto(iso: string, agora: Date = new Date()): string {
  const curto = horaDaCaixa(iso, agora)
  return /^\d+ (min|h)$/.test(curto) ? `há ${curto}` : curto
}
