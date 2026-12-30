import { caminhoComParametros } from "@/lib/navegacao/rotas"
import type { ParteId } from "./partes"

/**
 * A navegação de "Meu negócio": a parte aberta mora em `?parte=` e a prévia do
 * celular em `?previa=1`. Abrir do topo empilha; trocar com algo aberto
 * substitui; fechar usa o histórico quando aberto de dentro e substitui em link
 * direto. A seta da tela volta à origem pelo histórico, ou substitui por /voce
 * em link direto.
 */
export type EstadoDaPagina = Readonly<{
  parte: ParteId | null
  previa: boolean
  /** `?novo=1`: quem não tem página já procurou e está preenchendo o cadastro */
  novo: boolean
}>

export type AcaoDaPagina =
  | Readonly<{ tipo: "voltar" }>
  | Readonly<{
      tipo: "navegar"
      href: string
      replace: boolean
      dentroDeMeuNegocio: boolean
    }>

export function veioDeDentro(estado: unknown): boolean {
  return (
    typeof estado === "object" &&
    estado !== null &&
    (estado as { dentroDeMeuNegocio?: unknown }).dentroDeMeuNegocio === true
  )
}

export function lerEstadoDaPagina(searchStr: string, partes: readonly ParteId[]): EstadoDaPagina {
  const busca = new URLSearchParams(searchStr)
  const pedida = busca.get("parte") ?? ""
  return {
    parte: partes.find((id) => id === pedida) ?? null,
    previa: busca.get("previa") === "1",
    novo: busca.get("novo") === "1",
  }
}

function caminhoDaPagina(parte: ParteId | null, previa: boolean): string {
  const base = caminhoComParametros("meu-negocio") ?? "/meu-negocio"
  const busca = new URLSearchParams()
  if (previa) busca.set("previa", "1")
  else if (parte !== null) busca.set("parte", parte)
  const texto = busca.toString()
  return texto === "" ? base : `${base}?${texto}`
}

export function acaoAoAbrirParte(
  id: ParteId,
  atual: EstadoDaPagina,
  estado: unknown,
): AcaoDaPagina {
  const deDentro = veioDeDentro(estado)
  const trocando = atual.parte !== null || atual.previa
  return {
    tipo: "navegar",
    href: caminhoDaPagina(id, false),
    replace: trocando || deDentro,
    dentroDeMeuNegocio: trocando || deDentro ? deDentro : true,
  }
}

export function acaoAoAbrirPrevia(atual: EstadoDaPagina, estado: unknown): AcaoDaPagina {
  const deDentro = veioDeDentro(estado)
  const trocando = atual.parte !== null || atual.previa
  return {
    tipo: "navegar",
    href: caminhoDaPagina(null, true),
    replace: trocando || deDentro,
    dentroDeMeuNegocio: trocando || deDentro ? deDentro : true,
  }
}

/** Da busca pelo próprio negócio para o cadastro: empilha, e o Voltar retorna à busca. */
export function acaoAoCriar(): AcaoDaPagina {
  return {
    tipo: "navegar",
    href: `${caminhoDaPagina(null, false)}?novo=1`,
    replace: false,
    dentroDeMeuNegocio: true,
  }
}

export function acaoAoFechar(estado: unknown, podeVoltar: boolean): AcaoDaPagina {
  if (veioDeDentro(estado) && podeVoltar) return { tipo: "voltar" }
  return {
    tipo: "navegar",
    href: caminhoDaPagina(null, false),
    replace: true,
    dentroDeMeuNegocio: false,
  }
}

export function acaoDaSeta(
  atual: EstadoDaPagina,
  estado: unknown,
  podeVoltar: boolean,
): AcaoDaPagina {
  if (atual.parte !== null || atual.previa || atual.novo) return acaoAoFechar(estado, podeVoltar)
  if (podeVoltar) return { tipo: "voltar" }
  return { tipo: "navegar", href: "/voce", replace: true, dentroDeMeuNegocio: false }
}
