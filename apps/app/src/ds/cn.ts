// Junta classes do Tailwind e resolve só os conflitos que os componentes criam:
// a última classe do mesmo grupo (e do mesmo prefixo de variante) vence.

export type Classe = string | false | null | undefined

const TAMANHOS =
  "display|titulo-1|titulo-2|titulo-3|subtitulo|corpo-g|corpo-p|corpo|rotulo|legenda|numero|xs|sm|base|lg|xl|[2-9]xl|\\[[0-9.]+(?:rem|px)\\]"

// a ordem importa: a primeira regra que casa define o grupo
const GRUPOS: [string, RegExp][] = [
  ["posicao", /^(?:static|fixed|absolute|relative|sticky)$/],
  ["texto-tamanho", new RegExp(`^text-(?:${TAMANHOS})$`)],
  ["texto-alinhamento", /^text-(?:left|center|right|justify)$/],
  ["texto-quebra", /^text-(?:balance|pretty|wrap|nowrap|ellipsis|clip)$/],
  ["texto-cor", /^text-/],
  ["fundo", /^bg-(?!(?:clip|cover|contain|center|no-repeat|linear|gradient))/],
  ["raio", /^rounded(?:-(?!(?:[trblse]|tl|tr|bl|br)(?:-|$)).+)?$/],
  ["sombra", /^shadow(?:-|$)/],
  ["peso", /^font-(?:normal|medium|semibold|bold|extrabold)$/],
  ["largura", /^w-/],
  ["altura", /^h-/],
  ["lado", /^size-/],
  ["altura-minima", /^min-h-/],
  ["largura-maxima", /^max-w-/],
  ["altura-maxima", /^max-h-/],
  ["opacidade", /^opacity-/],
  ["p", /^p-/],
  ["px", /^px-/],
  ["py", /^py-/],
  ["pt", /^pt-/],
  ["pr", /^pr-/],
  ["pb", /^pb-/],
  ["pl", /^pl-/],
  ["m", /^-?m-/],
  ["mx", /^-?mx-/],
  ["my", /^-?my-/],
  ["mt", /^-?mt-/],
  ["mr", /^-?mr-/],
  ["mb", /^-?mb-/],
  ["ml", /^-?ml-/],
  ["gap-x", /^gap-x-/],
  ["gap-y", /^gap-y-/],
  ["gap", /^gap-/],
]

// uma classe abrangente também apaga as específicas que vieram antes dela
const COBRE: Record<string, string[]> = {
  p: ["px", "py", "pt", "pr", "pb", "pl"],
  px: ["pl", "pr"],
  py: ["pt", "pb"],
  m: ["mx", "my", "mt", "mr", "mb", "ml"],
  mx: ["ml", "mr"],
  my: ["mt", "mb"],
  lado: ["largura", "altura"],
  gap: ["gap-x", "gap-y"],
}

function separar(classe: string): [string, string] {
  let nivel = 0
  for (let i = classe.length - 1; i >= 0; i--) {
    const c = classe[i]
    if (c === "]" || c === ")") nivel++
    else if (c === "[" || c === "(") nivel--
    else if (c === ":" && nivel === 0) return [classe.slice(0, i + 1), classe.slice(i + 1)]
  }
  return ["", classe]
}

export function cn(...partes: Classe[]): string {
  const vistas = new Set<string>()
  const saida: string[] = []
  const classes = partes.filter(Boolean).join(" ").split(/\s+/).filter(Boolean)
  for (let i = classes.length - 1; i >= 0; i--) {
    const classe = classes[i] as string
    const [variante, base] = separar(classe)
    const grupo = GRUPOS.find(([, padrao]) => padrao.test(base))?.[0]
    const chave = variante + (grupo ?? `=${base}`)
    if (vistas.has(chave)) continue
    vistas.add(chave)
    for (const coberto of COBRE[grupo ?? ""] ?? []) vistas.add(variante + coberto)
    saida.unshift(classe)
  }
  return saida.join(" ")
}
