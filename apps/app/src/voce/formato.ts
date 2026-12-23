/** Datas e iniciais da área Você, sem DOM e sem dado inventado. */

/** As duas primeiras letras do nome, em caixa alta; vazio quando não há nome. */
export function iniciaisDoNome(nome: string): string {
  return nome
    .trim()
    .split(/\s+/)
    .filter((parte) => parte !== "")
    .slice(0, 2)
    .map((parte) => [...parte][0] ?? "")
    .join("")
    .toUpperCase()
}

/** `2026-12-23T12:00:00.000Z` como "23 de dezembro de 2026"; `null` quando não é data. */
export function dataPorExtenso(valor: string | null): string | null {
  if (valor === null || valor.trim() === "") return null
  const texto = valor.trim()
  const dia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto)
  const data =
    dia === null ? new Date(texto) : new Date(Number(dia[1]), Number(dia[2]) - 1, Number(dia[3]))
  if (Number.isNaN(data.getTime())) return null
  return data.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })
}

/** A data do prazo de exclusão que o servidor informou; sem data, só o fato. */
export function textoDoPrazoDeExclusao(prazoEm: string | null): string {
  const data = dataPorExtenso(prazoEm)
  if (data === null) return "Seu pedido de exclusão foi registrado."
  return `Seu pedido de exclusão foi registrado. Sua conta será apagada em ${data}.`
}
