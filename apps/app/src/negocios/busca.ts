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

/** Plurais que trocam o fim da palavra: "móveis" e "móvel" viram o mesmo termo. */
const PLURAIS: readonly (readonly [RegExp, string])[] = [
  [/([ae])is$/, "$1l"],
  [/oes$/, "ao"],
  [/ens$/, "em"],
  [/s$/, ""],
]

function noSingular(termo: string): string {
  if (termo.length <= 4) return termo
  const plural = PLURAIS.find(([fim]) => fim.test(termo))
  return plural === undefined ? termo : termo.replace(plural[0], plural[1])
}

/** `comoEscrito` guarda também a palavra inteira, para casar com quem ainda está digitando. */
function termos(valor: string, comoEscrito = false) {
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
    .flatMap((t) => {
      const singular = noSingular(t)
      const termo = Object.hasOwn(equivalencias, singular)
        ? (equivalencias[singular] ?? singular)
        : singular
      return comoEscrito ? [termo, t] : [termo]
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
  const palavras = termos([n.nome, segmento(n), descricao(n)].join(" "), true)
  const filtros = termos(busca)
  return (
    !busca.trim() ||
    (filtros.length > 0 &&
      filtros.every((t) => palavras.some((p) => p === t || (t.length >= 4 && p.startsWith(t)))))
  )
}
