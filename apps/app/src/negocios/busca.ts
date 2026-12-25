import type { ResumoDoNegocio } from "../../lib/dados/negocios"

const equivalencias: Record<string, string> = {
  split: "condicionado",
  climatizacao: "condicionado",
  costureira: "costura",
  diarista: "faxina",
  botijao: "gas",
  conserta: "conserto",
  ajusta: "ajuste",
  ajustar: "ajuste",
  carreto: "frete",
  montar: "montagem",
  limpar: "limpeza",
  instalar: "instalacao",
  consertar: "conserto",
}
function termos(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(
      (t) =>
        t.length > 1 &&
        ![
          "de",
          "da",
          "do",
          "em",
          "para",
          "um",
          "uma",
          "preciso",
          "quero",
          "meu",
          "ar",
          "acabou",
          "alguem",
          "que",
          "faz",
          "quem",
          "minha",
        ].includes(t),
    )
    .map((t) => {
      const singular = t.length > 4 ? t.replace(/s$/, "") : t
      return Object.hasOwn(equivalencias, singular)
        ? (equivalencias[singular] ?? singular)
        : singular
    })
}

export function segmento(n: ResumoDoNegocio) {
  if (!n.reivindicado && n.descricao?.startsWith("Segmento: ")) {
    return n.descricao.slice(10).split(".")[0] || n.categoriaNome
  }
  return n.categoriaNome
}

export function descricao(n: ResumoDoNegocio) {
  if (n.reivindicado || !n.descricao?.startsWith("Segmento: ")) return n.descricao
  return n.descricao.replace(/^Segmento: [^.]+\.\s*/, "") || null
}

export function corresponde(n: ResumoDoNegocio, busca: string) {
  const palavras = termos([n.nome, segmento(n), descricao(n)].join(" "))
  const filtros = termos(busca)
  return (
    !busca.trim() ||
    (filtros.length > 0 &&
      filtros.every((t) => palavras.some((p) => p === t || (t.length >= 4 && p.startsWith(t)))))
  )
}

/**
 * O "N com fotos" ao lado do total. A contagem é do servidor, sobre a cidade e a categoria:
 * com recorte feito só no aparelho (busca, salvos, grupo) ela não vale e some. Com páginas
 * por vir, o total à esquerda é parcial, então o texto diz que a contagem é de todos.
 */
export function textoComFotos(
  comFotos: number,
  opcoes: Readonly<{ temMais: boolean; recorteLocal: boolean }>,
): string {
  if (comFotos <= 0 || opcoes.recorteLocal) return ""
  return opcoes.temMais ? `. ${comFotos} com fotos ao todo` : `, ${comFotos} com fotos`
}
