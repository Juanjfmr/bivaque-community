import type { NomeIcone } from "@/src/ds"

/** As telas do Você abertas dentro de `/voce?opcao=...` (cada uma no seu chunk). */
export const SECOES_DO_VOCE = [
  "editar",
  "verificacao",
  "contribuicoes",
  "avisos",
  "familia",
  "forca-om",
  "cidade",
  "privacidade",
  "conta",
  "ajuda",
] as const

export type SecaoDoVoce = (typeof SECOES_DO_VOCE)[number]

export type ItemDoMenu = Readonly<{
  id: string
  href: string
  titulo: string
  icone: NomeIcone
}>

/** A lista de opções da área Você: quatro vão para rotas próprias; o resto abre no lugar. */
export const OPCOES_DE_VOCE: readonly ItemDoMenu[] = [
  {
    id: "editar",
    href: "/voce?opcao=editar",
    titulo: "Editar perfil",
    icone: "manage_accounts",
  },
  {
    id: "contribuicoes",
    href: "/voce?opcao=contribuicoes",
    titulo: "Minhas contribuições",
    icone: "list",
  },
  { id: "salvos", href: "/salvos", titulo: "Salvos", icone: "bookmark" },
  { id: "cidade", href: "/voce?opcao=cidade", titulo: "Sua cidade", icone: "location_on" },
  { id: "guia", href: "/guia", titulo: "Guia da cidade", icone: "menu_book" },
  { id: "mudanca", href: "/mudanca", titulo: "Minha mudança", icone: "local_shipping" },
  { id: "meu-negocio", href: "/meu-negocio", titulo: "Meu negócio", icone: "storefront" },
  {
    id: "avisos",
    href: "/voce?opcao=avisos",
    titulo: "Preferências de aviso",
    icone: "notifications",
  },
  { id: "familia", href: "/voce?opcao=familia", titulo: "Família", icone: "family_restroom" },
  { id: "bloqueados", href: "/bloqueados", titulo: "Pessoas bloqueadas", icone: "block" },
  { id: "forca-om", href: "/voce?opcao=forca-om", titulo: "Força e unidade", icone: "badge" },
  {
    id: "privacidade",
    href: "/voce?opcao=privacidade",
    titulo: "O que as outras famílias veem",
    icone: "visibility",
  },
  { id: "conta", href: "/voce?opcao=conta", titulo: "Conta e privacidade", icone: "lock" },
  { id: "ajuda", href: "/voce?opcao=ajuda", titulo: "Ajuda", icone: "help" },
]

export function ehSecaoDoVoce(valor: string | null): valor is SecaoDoVoce {
  return valor !== null && (SECOES_DO_VOCE as readonly string[]).includes(valor)
}

/** O nome da opção na folha do celular, o mesmo da lista. */
export function tituloDaSecao(secao: SecaoDoVoce): string {
  return OPCOES_DE_VOCE.find((item) => item.id === secao)?.titulo ?? "Verificação"
}

/** Atalho da caixa de conversas na área Você. */
export const ITEM_CONVERSAS: ItemDoMenu = {
  id: "conversas",
  href: "/conversas",
  titulo: "Conversas",
  icone: "chat",
}

/** As opções do menu de Você: Conversas e as seções que não estão nos Atalhos do resumo. */
export const OPCOES_DO_MENU_DE_VOCE: readonly ItemDoMenu[] = [
  ITEM_CONVERSAS,
  ...OPCOES_DE_VOCE.slice(3),
]

/** Qual opção está aberta agora (`?opcao=` ou Salvos/Bloqueados), ou `null` no resumo. */
export function opcaoDaUrl(pathname: string, searchStr: string): string | null {
  if (pathname === "/salvos") return "salvos"
  if (pathname === "/bloqueados") return "bloqueados"
  if (pathname !== "/voce" && pathname !== "/voce/") return null
  const opcao = new URLSearchParams(searchStr).get("opcao")
  // `?mudar=<id>` é o endereço antigo da mudança de cidade, com o destino escolhido.
  if (opcao === null) return /[?&]mudar=/.test(searchStr) ? "cidade" : null
  if (ehSecaoDoVoce(opcao)) return opcao
  return OPCOES_DE_VOCE.some((item) => item.id === opcao) ? opcao : null
}
