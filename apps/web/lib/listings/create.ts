import { validateNewListing } from "./catalog"

export function lerNovoDesapego(corpo: Record<string, unknown>, localityId: string, fotos: number) {
  const campos = ["titulo", "bairro", "preco", "categoria", "condicao"] as const
  if (campos.some((campo) => typeof corpo[campo] !== "string")) return null
  // Descrição é opcional: ausente ou nula vale como vazia.
  const descricao = corpo["descricao"] ?? ""
  if (typeof descricao !== "string") return null
  const resultado = validateNewListing({
    title: String(corpo["titulo"]),
    neighborhood: String(corpo["bairro"]),
    priceInput: String(corpo["preco"]),
    description: descricao,
    category: String(corpo["categoria"]),
    condition: String(corpo["condicao"]),
    address: "",
    audienceType: "locality",
    localityId,
    communityId: null,
    photoCount: fotos,
  })
  return resultado.ok ? resultado.value : null
}
