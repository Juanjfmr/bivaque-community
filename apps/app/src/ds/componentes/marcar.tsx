import type { ReactNode } from "react"

const semAcento = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

/** Destaca o termo buscado (sem diferença de acento nem de maiúscula). */
export function marcar(texto: string, termos?: string[]): ReactNode {
  if (!termos?.length || !texto) return texto
  const base = semAcento(texto)
  if (base.length !== texto.length) return texto
  const faixas: [number, number][] = []
  for (const bruto of termos) {
    const t = semAcento(bruto)
    if (!t) continue
    let i = base.indexOf(t)
    while (i >= 0) {
      faixas.push([i, i + t.length])
      i = base.indexOf(t, i + t.length)
    }
  }
  if (!faixas.length) return texto
  faixas.sort((a, b) => a[0] - b[0])
  const juntas: [number, number][] = []
  for (const f of faixas) {
    const ultima = juntas[juntas.length - 1]
    if (ultima && f[0] <= ultima[1]) ultima[1] = Math.max(ultima[1], f[1])
    else juntas.push([f[0], f[1]])
  }
  const saida: ReactNode[] = []
  let p = 0
  for (const [a, b] of juntas) {
    if (a > p) saida.push(texto.slice(p, a))
    saida.push(
      <mark key={a} className="rounded-pequeno bg-ceu/80 text-inherit">
        {texto.slice(a, b)}
      </mark>,
    )
    p = b
  }
  if (p < texto.length) saida.push(texto.slice(p))
  return saida
}
