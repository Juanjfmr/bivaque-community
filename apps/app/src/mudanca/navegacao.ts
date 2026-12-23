import { caminhoComParametros } from "@/lib/navegacao/rotas"

/**
 * A navegação da Minha Mudança no computador: o passo aberto mora em
 * `?passo=` e o histórico não guarda um `/mudanca` por passo.
 *
 * Abrir o primeiro passo empilha; trocar de passo substitui; fechar usa o
 * histórico quando o passo foi aberto de dentro e substitui quando veio por
 * link direto.
 */
export type AcaoDoPasso =
  | Readonly<{ tipo: "voltar" }>
  | Readonly<{
      tipo: "navegar"
      href: string
      replace: boolean
      dentroDaMudanca: boolean
    }>

export function veioDeDentro(estado: unknown): boolean {
  return (
    typeof estado === "object" &&
    estado !== null &&
    (estado as { dentroDaMudanca?: unknown }).dentroDaMudanca === true
  )
}

function caminhoDoPasso(id: string): string {
  const base = caminhoComParametros("mudanca") ?? "/mudanca"
  return id === "" ? base : `${base}?passo=${encodeURIComponent(id)}`
}

export function acaoAoEscolherPasso(
  id: string,
  passoNaUrl: string,
  estado: unknown,
  podeVoltar: boolean,
): AcaoDoPasso {
  const deDentro = veioDeDentro(estado)
  if (id === "") {
    if (deDentro && podeVoltar) return { tipo: "voltar" }
    return { tipo: "navegar", href: caminhoDoPasso(""), replace: true, dentroDaMudanca: false }
  }
  const trocando = passoNaUrl !== ""
  return {
    tipo: "navegar",
    href: caminhoDoPasso(id),
    replace: trocando || deDentro,
    dentroDaMudanca: trocando || deDentro ? deDentro : true,
  }
}
