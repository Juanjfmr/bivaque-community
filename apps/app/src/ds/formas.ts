/* Formas do Android 16 (Material 3 Expressive): biscoitos, sol, explosão, trevo, arco, pílula e polígonos
   arredondados. Cada forma é um raio por ângulo (mesmos ângulos para todas), então dá para transformar
   uma na outra misturando os raios: é o que faz o carregamento com formas. */

const M = 144
const ANG = Array.from({ length: M }, (_, k) => -Math.PI / 2 + (2 * Math.PI * k) / M)

type P = [number, number]

/* raio até a borda de um polígono que envolve a origem */
function raioPoligono(pts: P[], th: number) {
  const dx = Math.cos(th)
  const dy = Math.sin(th)
  let melhor = Infinity
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i] as P
    const [x2, y2] = pts[(i + 1) % pts.length] as P
    const ex = x2 - x1
    const ey = y2 - y1
    const den = dx * ey - dy * ex
    if (Math.abs(den) < 1e-9) continue
    const t = (x1 * ey - y1 * ex) / den
    const u = (x1 * dy - y1 * dx) / den
    if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9) melhor = Math.min(melhor, t)
  }
  return melhor === Infinity ? 1 : melhor
}

/* raio até a borda de uma forma dada por "está dentro?" (busca binária) */
function raioDentro(dentro: (x: number, y: number) => boolean, th: number) {
  let a = 0
  let b = 2
  for (let i = 0; i < 28; i++) {
    const m = (a + b) / 2
    if (dentro(m * Math.cos(th), m * Math.sin(th))) a = m
    else b = m
  }
  return a
}

/* arredonda os cantos alisando o raio em volta do círculo */
function alisar(r: number[], sigma: number) {
  if (!sigma) return r
  const k = Math.ceil(sigma * 3)
  const pesos = Array.from({ length: 2 * k + 1 }, (_, i) =>
    Math.exp(-((i - k) ** 2) / (2 * sigma * sigma)),
  )
  const soma = pesos.reduce((a, b) => a + b, 0)
  return r.map((_, i) => {
    let s = 0
    for (let j = -k; j <= k; j++) s += (r[(i + j + M) % M] ?? 0) * (pesos[j + k] ?? 0)
    return s / soma
  })
}

const normal = (r: number[]) => {
  const mx = Math.max(...r)
  return r.map((x) => x / mx)
}

function estrela(n: number, q: number, giro = 0): P[] {
  return Array.from({ length: 2 * n }, (_, i) => {
    const th = -Math.PI / 2 + giro + (Math.PI * i) / n
    const rr = i % 2 ? q : 1
    return [rr * Math.cos(th), rr * Math.sin(th)] as P
  })
}
function poligono(n: number, giro = 0): P[] {
  return Array.from({ length: n }, (_, i) => {
    const th = -Math.PI / 2 + giro + (2 * Math.PI * i) / n
    return [Math.cos(th), Math.sin(th)] as P
  })
}

const porPoligono = (pts: P[], sigma: number) =>
  normal(
    alisar(
      ANG.map((th) => raioPoligono(pts, th)),
      sigma,
    ),
  )
const porFuncao = (f: (th: number) => number, sigma = 0) => normal(alisar(ANG.map(f), sigma))
const porDentro = (d: (x: number, y: number) => boolean, sigma: number) =>
  normal(
    alisar(
      ANG.map((th) => raioDentro(d, th)),
      sigma,
    ),
  )

export const FORMAS = {
  circulo: ANG.map(() => 1),
  biscoito4: porFuncao((th) => 1 + 0.13 * Math.cos(4 * (th + Math.PI / 2))),
  biscoito6: porFuncao((th) => 1 + 0.09 * Math.cos(6 * (th + Math.PI / 2))),
  biscoito7: porFuncao((th) => 1 + 0.08 * Math.cos(7 * (th + Math.PI / 2))),
  biscoito9: porFuncao((th) => 1 + 0.065 * Math.cos(9 * (th + Math.PI / 2))),
  biscoito12: porFuncao((th) => 1 + 0.05 * Math.cos(12 * (th + Math.PI / 2))),
  sol: porPoligono(estrela(8, 0.8), 2.6),
  explosao: porPoligono(estrela(10, 0.76), 1.8),
  trevo4: porFuncao((th) => 0.6 + 0.4 * Math.abs(Math.cos(2 * (th + Math.PI / 4))) ** 0.7, 2.2),
  trevo8: porFuncao((th) => 0.76 + 0.24 * Math.abs(Math.cos(4 * th)) ** 0.8, 1.6),
  pentagono: porPoligono(poligono(5), 6),
  gema: porPoligono(poligono(6), 5.5),
  diamante: porPoligono(poligono(4), 6),
  quadrado: porPoligono(poligono(4, Math.PI / 4), 7),
  pilula: porDentro((x, y) => Math.hypot(Math.max(Math.abs(x) - 0.42, 0), y) <= 0.58, 0),
  oval: porFuncao((th) => 1 / Math.hypot(Math.cos(th), Math.sin(th) / 0.72)),
  arco: porDentro(
    (x, y) => (Math.abs(x) <= 0.8 && y >= -0.12 && y <= 0.9) || x * x + (y + 0.12) ** 2 <= 0.64,
    4.5,
  ),
} satisfies Record<string, number[]>

export type NomeForma = keyof typeof FORMAS

/* caminho SVG (caixa 0..100) por uma curva suave que passa pelos pontos */
export function caminho(r: number[], giro = 0, escala = 1) {
  const pts = r.map((rr, k) => {
    const th = (ANG[k] ?? 0) + giro
    return [50 + 50 * escala * rr * Math.cos(th), 50 + 50 * escala * rr * Math.sin(th)] as P
  })
  const n = pts.length
  const ponto = (i: number) => pts[(i + n) % n] as P
  let d = `M${ponto(0)[0].toFixed(2)} ${ponto(0)[1].toFixed(2)}`
  for (let i = 0; i < n; i++) {
    const p0 = ponto(i - 1)
    const p1 = ponto(i)
    const p2 = ponto(i + 1)
    const p3 = ponto(i + 2)
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += `C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`
  }
  return `${d}Z`
}

export function misturar(a: number[], b: number[], t: number) {
  return a.map((x, i) => x + ((b[i] ?? x) - x) * t)
}

const CACHE = new Map<string, string>()
export function caminhoForma(nome: NomeForma) {
  const pronto = CACHE.get(nome) ?? caminho(FORMAS[nome])
  CACHE.set(nome, pronto)
  return pronto
}
