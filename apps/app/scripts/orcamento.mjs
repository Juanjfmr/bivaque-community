// Orçamento de desempenho do app (Etapa 0, V4 §1.4). Roda depois do vite build.
// Mede o JS inicial (entrada + todo modulepreload do index.html) em gzip, o
// maior chunk em bytes crus e as fontes. Estourou, o build falha.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { gzipSync } from "node:zlib"

export const TETOS = {
  jsInicialGzip: 120 * 1024,
  // React + ReactDOM + router + query num chunk só já dão ~290 kB crus; o teto
  // que manda é o gzip inicial. Este segura chunk novo inchado.
  chunkCru: 320 * 1024,
  fontes: 70 * 1024,
}

const PROIBIDO_NO_BUILD = [/\/dev\/kit/, /lib\/demo\/cenarios/]

export function medir(pasta) {
  const html = readFileSync(join(pasta, "index.html"), "utf8")
  const iniciais = [...new Set([...html.matchAll(/\/app\/(assets\/[^"]+\.js)/g)].map((m) => m[1]))]
  const jsInicialGzip = iniciais.reduce(
    (total, arquivo) => total + gzipSync(readFileSync(join(pasta, arquivo)), { level: 9 }).length,
    0,
  )
  const assets = readdirSync(join(pasta, "assets"))
  const js = assets.filter((nome) => nome.endsWith(".js"))
  const maiorChunk = js
    .map((nome) => ({ nome, bytes: statSync(join(pasta, "assets", nome)).size }))
    .sort((a, b) => b.bytes - a.bytes)[0] ?? { nome: "-", bytes: 0 }
  const fontes = assets
    .filter((nome) => nome.endsWith(".woff2"))
    .reduce((total, nome) => total + statSync(join(pasta, "assets", nome)).size, 0)
  const vazamentos = js.filter((nome) =>
    PROIBIDO_NO_BUILD.some((padrao) =>
      padrao.test(readFileSync(join(pasta, "assets", nome), "utf8")),
    ),
  )
  return { iniciais: iniciais.length, jsInicialGzip, maiorChunk, fontes, vazamentos }
}

export function avaliar(medida, tetos = TETOS) {
  const erros = []
  if (medida.jsInicialGzip > tetos.jsInicialGzip)
    erros.push(`JS inicial ${kb(medida.jsInicialGzip)} gzip > teto ${kb(tetos.jsInicialGzip)}`)
  if (medida.maiorChunk.bytes > tetos.chunkCru)
    erros.push(
      `chunk ${medida.maiorChunk.nome} ${kb(medida.maiorChunk.bytes)} cru > teto ${kb(tetos.chunkCru)}`,
    )
  if (medida.fontes > tetos.fontes)
    erros.push(`fontes ${kb(medida.fontes)} > teto ${kb(tetos.fontes)}`)
  for (const nome of medida.vazamentos)
    erros.push(`${nome} carrega código de dev/demo no build de produção`)
  return erros
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`

if (import.meta.url === `file://${process.argv[1]}`) {
  const medida = medir(join(import.meta.dirname, "..", "dist"))
  console.log(
    `orçamento: JS inicial ${kb(medida.jsInicialGzip)} gzip (${medida.iniciais} arquivo(s)) · maior chunk ${medida.maiorChunk.nome} ${kb(medida.maiorChunk.bytes)} · fontes ${kb(medida.fontes)}`,
  )
  const erros = avaliar(medida)
  if (erros.length > 0) {
    console.error(`orçamento estourado:\n- ${erros.join("\n- ")}`)
    process.exit(1)
  }
}
