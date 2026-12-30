/**
 * A última visita ao Explorar. Fica só neste aparelho, por conta, e sai com ela:
 * o servidor recebe o instante para filtrar e não o guarda.
 */
export type Visita = Readonly<{
  /** De quando contar as novidades; `null` na primeira visita. */
  desde: number | null
  /** Última vez que o Explorar foi aberto. */
  ultima: number
  /** Linhas que a pessoa já abriu nesta visita. */
  lidas: readonly string[]
}>

/** Voltar antes disso continua a mesma visita: a seção não some nem recomeça. */
export const NOVA_VISITA_APOS = 30 * 60_000

/** Mesma chave apagada em `src/sessao/cache.ts`, na saída avisada por outra aba. */
const chaveDe = (escopo: string) => `bivaque:visita:${escopo}`

function padrao(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

function lerVisita(escopo: string, armazenamento: Storage | null): Visita | null {
  try {
    const bruto = JSON.parse(armazenamento?.getItem(chaveDe(escopo)) ?? "null") as Visita | null
    if (typeof bruto?.ultima !== "number" || !Array.isArray(bruto.lidas)) return null
    return typeof bruto.desde === "number" ? bruto : { ...bruto, desde: null }
  } catch {
    return null
  }
}

function gravar(escopo: string, visita: Visita, armazenamento: Storage | null): Visita {
  try {
    armazenamento?.setItem(chaveDe(escopo), JSON.stringify(visita))
  } catch {
    // Aparelho sem espaço: a próxima visita conta como a primeira.
  }
  return visita
}

/** Conta a abertura do Explorar. Depois de 30 minutos fora, começa outra visita. */
export function registrarVisita(
  escopo: string,
  agora = Date.now(),
  armazenamento = padrao(),
): Visita {
  const antes = lerVisita(escopo, armazenamento)
  const visita: Visita =
    antes === null || antes.ultima > agora
      ? { desde: null, ultima: agora, lidas: [] }
      : agora - antes.ultima > NOVA_VISITA_APOS
        ? { desde: antes.ultima, ultima: agora, lidas: [] }
        : { ...antes, ultima: agora }
  return gravar(escopo, visita, armazenamento)
}

export function marcarLida(
  escopo: string,
  visita: Visita,
  id: string,
  armazenamento = padrao(),
): Visita {
  return gravar(escopo, { ...visita, lidas: [...visita.lidas, id] }, armazenamento)
}

/** "Já vi as novidades": nada mais aparece até a próxima visita. */
export function dispensarNovidades(
  escopo: string,
  agora = Date.now(),
  armazenamento = padrao(),
): Visita {
  return gravar(escopo, { desde: null, ultima: agora, lidas: [] }, armazenamento)
}

export function apagarVisita(escopo: string, armazenamento = padrao()): void {
  try {
    armazenamento?.removeItem(chaveDe(escopo))
  } catch {
    // Sem armazenamento não há o que apagar.
  }
}
