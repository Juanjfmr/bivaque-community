import { useState } from "react"
import { cn } from "../cn"
import type { Midia } from "../midia"
import { Icon } from "./Icon"

/** Fotos em mosaico: uma grande, quatro pequenas e o resto no visor. A capa (índice 0) já está no topo. */
export function MosaicoFotos({
  fotos,
  aoAbrir,
}: {
  fotos: Midia[]
  aoAbrir: (indice: number) => void
}) {
  const [ruins, setRuins] = useState<ReadonlySet<number>>(new Set())
  const vistas = fotos.map((m, k) => ({ m, k })).slice(1, 6)
  if (vistas.length < 5) return null
  return (
    <div className="grid aspect-2/1 grid-cols-4 grid-rows-2 gap-1 overflow-hidden rounded-folha">
      {vistas.map(({ m, k }, i) => {
        const src = m.tipo === "video" ? m.poster : m.src
        return (
          <button
            key={m.src}
            type="button"
            aria-label={
              i === 4
                ? `Ver todas as ${fotos.length} fotos e vídeos`
                : `Abrir ${m.tipo === "video" ? "vídeo" : "foto"} ${k + 1}`
            }
            onClick={() => aoAbrir(k)}
            className={cn(
              "toque relative overflow-hidden bg-lona -outline-offset-4",
              i === 0 && "col-span-2 row-span-2",
            )}
          >
            {src && !ruins.has(k) && (
              <img
                src={src}
                alt=""
                loading="lazy"
                decoding="async"
                draggable={false}
                onError={() => setRuins((s) => new Set(s).add(k))}
                className="absolute inset-0 size-full object-cover"
              />
            )}
            {m.tipo === "video" && i < 4 && (
              <Icon
                name="play_arrow"
                fill
                className="absolute bottom-1 left-1 text-titulo-3 text-white"
              />
            )}
            {i === 4 && fotos.length > 6 && (
              <span className="num disp absolute inset-0 grid place-items-center bg-black/55 text-titulo-3 text-white">
                +{fotos.length - 6}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
