import { EXPLORAR, type GrupoDeCategoria } from "@/src/inicio/categorias"
import { caminhoComParametros } from "./rotas"

/** Parâmetro da URL que leva o grupo de categorias (`EXPLORAR`) para a aba Negócios. */
const CHAVE_DO_GRUPO = "grupo"

/**
 * Endereço da aba Negócios já filtrada por um grupo do catálogo Explorar.
 * Grupo desconhecido não vira link: `null`, nunca um endereço com filtro torto.
 */
export function caminhoDosNegociosDoGrupo(grupoId: string): string | null {
  const grupo = EXPLORAR.find((item) => item.id === grupoId)
  if (grupo === undefined) return null
  const base = caminhoComParametros("negocios")
  return base === null ? null : `${base}?${CHAVE_DO_GRUPO}=${encodeURIComponent(grupo.id)}`
}

/**
 * O grupo que veio em `?grupo=`, validado contra `EXPLORAR`. Ausente, torto ou
 * desconhecido vira `null`; a tela Negócios decide mostrar todos os negócios.
 */
export function lerGrupoDaUrl(
  busca: string | Readonly<Record<string, unknown>>,
): GrupoDeCategoria | null {
  const valor =
    typeof busca === "string"
      ? new URLSearchParams(busca).get(CHAVE_DO_GRUPO)
      : busca[CHAVE_DO_GRUPO]
  if (typeof valor !== "string") return null
  return EXPLORAR.find((item) => item.id === valor) ?? null
}
