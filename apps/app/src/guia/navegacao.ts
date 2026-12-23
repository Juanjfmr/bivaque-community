import { caminhoComParametros } from "@/lib/navegacao/rotas"

/** Endereços do Guia montados pelo catálogo, nunca escritos à mão. */
export function rotaDoGuia(): string {
  return caminhoComParametros("guia") ?? "/guia"
}

/** O molde do verbete para o roteador (`/guia/$id`) e o caminho pronto de um id. */
export function moldeDoVerbete(): string {
  return caminhoComParametros("verbete") ?? "/guia/$id"
}

export function caminhoDoVerbete(id: string): string | null {
  return caminhoComParametros("verbete", { id })
}

/** Marca que a referência foi aberta da lista (o Voltar usa o histórico). */
const ORIGEM_DA_LISTA_DO_GUIA = "guia-lista"

export function estadoComOrigemDaLista(anterior: unknown, linha: string): Record<string, unknown> {
  const base =
    typeof anterior === "object" && anterior !== null ? (anterior as Record<string, unknown>) : {}
  return { ...base, origem: ORIGEM_DA_LISTA_DO_GUIA, linha }
}

export function veioDaListaDoGuia(estado: unknown): boolean {
  return (
    typeof estado === "object" &&
    estado !== null &&
    (estado as { origem?: unknown }).origem === ORIGEM_DA_LISTA_DO_GUIA
  )
}

/** Troca de referência com a lista ao lado: mantém o estado e registra a nova linha. */
export function estadoComLinhaAcionada(anterior: unknown, linha: string): Record<string, unknown> {
  const base =
    typeof anterior === "object" && anterior !== null ? (anterior as Record<string, unknown>) : {}
  return { ...base, linha }
}

/** Há um formulário aberto em `search` (o Voltar do sistema fecha o formulário, não a tela). */
export type ParametroDoFormulario = "sugerir" | "sugestao"

export const PARAMETRO_DO_LUGAR = "sugerir"
export const PARAMETRO_DA_ATUALIZACAO = "sugestao"

export function formularioAberto(
  busca: Readonly<Record<string, unknown>> | string | undefined,
  parametro: ParametroDoFormulario,
): boolean {
  if (typeof busca === "string") {
    const bruto = new URLSearchParams(busca).get(parametro)
    if (bruto === null) return false
    // O search do roteador grava string como JSON (`"1"`); o `?param=1` cru vale igual.
    const limpo = bruto.replace(/^"|"$/g, "")
    return limpo === "1" || limpo === "true"
  }
  const valor = busca?.[parametro]
  return valor === "1" || valor === 1 || valor === true
}

/** O mesmo recorte, com o formulário marcado no endereço. */
export function buscaComFormulario(
  busca: Readonly<Record<string, string>>,
  parametro: ParametroDoFormulario,
  aberto: boolean,
): Readonly<Record<string, string>> {
  const nova: Record<string, string> = { ...busca }
  if (aberto) nova[parametro] = "1"
  else delete nova[parametro]
  return nova
}

const DENTRO_DO_FORMULARIO = "dentroDoFormularioDoGuia"

export function estadoDentroDoFormulario(anterior: unknown): Record<string, unknown> {
  const base =
    typeof anterior === "object" && anterior !== null ? (anterior as Record<string, unknown>) : {}
  return { ...base, [DENTRO_DO_FORMULARIO]: true }
}

export function veioDoFormulario(estado: unknown): boolean {
  return (
    typeof estado === "object" &&
    estado !== null &&
    (estado as Record<string, unknown>)[DENTRO_DO_FORMULARIO] === true
  )
}

/** A troca de filtro na lista: mesma rota, recorte no endereço. */
export function destinoDosFiltrosDoGuia(opcoes: {
  idDoVerbete?: string | undefined
  busca: Readonly<Record<string, string>>
  aoLado: boolean
}): {
  to: string
  params?: { id: string }
  search: Readonly<Record<string, string>>
  replace: true
  state?: (anterior: unknown) => Record<string, unknown>
} {
  const id = opcoes.idDoVerbete
  return {
    to: id === undefined || id === "" ? rotaDoGuia() : moldeDoVerbete(),
    ...(id === undefined || id === "" ? {} : { params: { id } }),
    search: opcoes.busca,
    replace: true,
    ...(opcoes.aoLado
      ? {
          state: (anterior: unknown) =>
            ({
              ...(typeof anterior === "object" && anterior !== null
                ? (anterior as Record<string, unknown>)
                : {}),
              origemAtualizada: true,
            }) as Record<string, unknown>,
        }
      : {}),
  }
}
