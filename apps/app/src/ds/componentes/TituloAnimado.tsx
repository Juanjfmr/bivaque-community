import type { CSSProperties } from "react"

/** Título que chega palavra por palavra (30 ms entre elas). O leitor de tela recebe a frase inteira. */
export function TituloAnimado({ texto, atraso = 0 }: { texto: string; atraso?: number }) {
  return (
    <>
      <span className="sr-only">{texto}</span>
      <span aria-hidden="true">
        {texto.split(" ").map((palavra, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: as palavras não mudam de ordem
          <span key={i}>
            <span
              className="mov inline-block [transition-delay:var(--atraso)] starting:translate-y-2 starting:opacity-0"
              style={{ "--atraso": `${atraso * 1000 + Math.min(i, 7) * 30}ms` } as CSSProperties}
            >
              {palavra}
            </span>{" "}
          </span>
        ))}
      </span>
    </>
  )
}
