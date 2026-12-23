import { type CSSProperties, useRef, useState } from "react"
import { cn } from "../cn"
import { duracaoCurta, emPe, type Midia } from "../midia"
import { BotaoIcone } from "./BotaoIcone"
import { Icon } from "./Icon"

/** Foto ou vídeo com descrição opcional para leitor de tela (a legenda da API). */
export type MidiaComDescricao = Midia & { descricao?: string | null }

/** Galeria do topo: desliza com encaixe; foto em pé aparece inteira (a não ser com `cheia`). */
export function Galeria({
  fotos,
  altura = 300,
  cheia = false,
  aoAbrir,
  aoFalharImagem,
}: {
  fotos: MidiaComDescricao[]
  altura?: number
  /** preenche a área toda, mesmo com foto em pé */
  cheia?: boolean
  aoAbrir?: (indice: number) => void
  aoFalharImagem?: () => void
}) {
  const trilho = useRef<HTMLDivElement>(null)
  const [i, setI] = useState(0)
  const ir = (d: number) => {
    const t = trilho.current
    if (t) t.scrollLeft = Math.max(0, Math.min(fotos.length - 1, i + d)) * t.clientWidth
  }
  const Item = aoAbrir ? "button" : "div"
  return (
    <div className="relative h-(--altura)" style={{ "--altura": `${altura}px` } as CSSProperties}>
      <div
        ref={trilho}
        onScroll={() => {
          const t = trilho.current
          if (t?.clientWidth) {
            setI(Math.max(0, Math.min(fotos.length - 1, Math.round(t.scrollLeft / t.clientWidth))))
          }
        }}
        className="sem-barra flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
      >
        {fotos.map((m, k) => (
          <Item
            key={m.src}
            {...(aoAbrir
              ? { type: "button" as const, onClick: () => aoAbrir(k) }
              : { role: "img" })}
            aria-label={`${m.tipo === "video" ? "Vídeo" : "Foto"} ${k + 1} de ${fotos.length}`}
            className="relative h-full w-full flex-none snap-center overflow-hidden bg-lona -outline-offset-4"
          >
            <Quadro
              midia={m}
              cheia={cheia}
              preguicosa={k > 1}
              {...(aoFalharImagem === undefined ? {} : { aoFalharImagem })}
            />
            {m.tipo === "video" && (
              <>
                <span className="absolute inset-0 grid place-items-center">
                  <span className="grid size-16 place-items-center rounded-pilula bg-black/55 text-white">
                    <Icon name="play_arrow" fill className="text-display" />
                  </span>
                </span>
                <span
                  className={cn(
                    "num absolute left-4 inline-flex min-h-7 items-center gap-1 rounded-pilula bg-black/60 pr-2 pl-2 text-legenda font-semibold text-white",
                    cheia ? "top-19" : "bottom-10",
                  )}
                >
                  <Icon name="videocam" fill className="text-corpo" />
                  {duracaoCurta(m.duracao ?? 0)}
                </span>
              </>
            )}
          </Item>
        ))}
      </div>
      {fotos.length > 1 && (
        <>
          <BotaoIcone
            variante="sobreFoto"
            tamanho="p"
            icone="chevron_left"
            rotulo="Foto anterior"
            aria-disabled={i === 0 || undefined}
            onClick={() => ir(-1)}
            className="absolute top-1/2 left-1 -translate-y-1/2 aria-disabled:opacity-40"
          />
          <BotaoIcone
            variante="sobreFoto"
            tamanho="p"
            icone="chevron_right"
            rotulo="Próxima foto"
            aria-disabled={i === fotos.length - 1 || undefined}
            onClick={() => ir(1)}
            className="absolute top-1/2 right-1 -translate-y-1/2 aria-disabled:opacity-40"
          />
          <span
            className={cn(
              "num pointer-events-none absolute right-4 z-3 grid min-h-6.5 place-items-center rounded-pilula bg-black/60 px-2 text-legenda font-semibold text-white",
              cheia ? "top-19" : "bottom-10",
            )}
          >
            {i + 1} / {fotos.length}
          </span>
        </>
      )}
    </div>
  )
}

function Quadro({
  midia,
  cheia,
  preguicosa,
  aoFalharImagem,
}: {
  midia: MidiaComDescricao
  cheia: boolean
  preguicosa: boolean
  aoFalharImagem?: () => void
}) {
  const [estado, setEstado] = useState<"buscando" | "ok" | "erro">("buscando")
  const src = midia.tipo === "video" ? midia.poster : midia.src
  if (!src || estado === "erro") {
    return (
      <span className="absolute inset-0 grid place-items-center text-muted-foreground">
        <Icon name="photo_library" className="text-display" />
      </span>
    )
  }
  return (
    <img
      src={src}
      alt={midia.descricao?.trim() ?? ""}
      loading={preguicosa ? "lazy" : undefined}
      decoding="async"
      draggable={false}
      onLoad={() => setEstado("ok")}
      onError={() => {
        setEstado("erro")
        aoFalharImagem?.()
      }}
      className={cn(
        "mov relative size-full",
        emPe(midia) && !cheia ? "object-contain" : "object-cover",
        estado !== "ok" && "opacity-0",
      )}
    />
  )
}
