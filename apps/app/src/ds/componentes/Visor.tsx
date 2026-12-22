import { Dialog } from "@base-ui/react/dialog"
import { animate, type PanInfo, useMotionValue, useTransform } from "motion/react"
import * as m from "motion/react-m"
import {
  type CSSProperties,
  type KeyboardEvent,
  type TouchEvent as ToqueReact,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { Movimento } from "../_primitivos/movimento"
import { cn } from "../cn"
import { duracaoCurta, type Midia } from "../midia"
import { MOVIMENTO } from "../tokens/movimento"
import { vibrar } from "../tokens/toque"
import { Icon, type NomeIcone } from "./Icon"
import { Spinner } from "./Spinner"

const BOTAO =
  "toque pointer-events-auto grid size-12 flex-none place-items-center rounded-pilula bg-white/15 text-white disabled:opacity-0"

function BotaoEscuro({
  icone,
  rotulo,
  className,
  ...props
}: {
  icone: NomeIcone
  rotulo: string
  className?: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button type="button" aria-label={rotulo} className={cn(BOTAO, className)} {...props}>
      <Icon name={icone} />
    </button>
  )
}

/** Fotos e vídeos em tela cheia: desliza para os lados, amplia, e fecha pelo X, por Esc ou
 *  arrastando para baixo. O botão voltar do Android é ligado por quem monta a tela. */
export function Visor({
  fotos,
  inicio = 0,
  titulo,
  credito,
  aoFechar,
}: {
  fotos: Midia[]
  inicio?: number
  /** de quem são as fotos */
  titulo: string
  credito?: string
  aoFechar: () => void
}) {
  const trilho = useRef<HTMLDivElement>(null)
  const [i, setI] = useState(inicio)
  const [zoom, setZoom] = useState(1)
  const y = useMotionValue(0)
  const fundo = useTransform(y, [0, 320], [1, 0.25])
  const escala = useTransform(y, [0, 320], [1, 0.86])

  useLayoutEffect(() => {
    /* o trilho só existe depois que o portal monta */
    const quadro = requestAnimationFrame(() => {
      const t = trilho.current
      if (t) t.scrollLeft = inicio * t.clientWidth
    })
    return () => cancelAnimationFrame(quadro)
  }, [inicio])

  /* passar de foto é ação repetida e de teclado: sem animação */
  const ir = (d: number) => {
    const t = trilho.current
    setZoom(1)
    if (t) t.scrollLeft = Math.min(fotos.length - 1, Math.max(0, i + d)) * t.clientWidth
  }
  const teclas = (ev: KeyboardEvent) => {
    if (ev.target instanceof HTMLVideoElement) return
    if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
      ev.preventDefault()
      ir(ev.key === "ArrowRight" ? 1 : -1)
    }
  }
  const atual = fotos[i]

  return (
    <Dialog.Root
      open
      onOpenChange={(aberto) => {
        if (!aberto) aoFechar()
      }}
    >
      <Dialog.Portal>
        <Movimento arrasto>
          <Dialog.Popup
            onKeyDown={teclas}
            aria-label={`Fotos de ${titulo}`}
            className="mov fixed inset-0 z-80 overflow-hidden text-white starting:opacity-0 data-ending-style:opacity-0"
          >
            <m.div className="absolute inset-0 bg-black" style={{ opacity: fundo }} />
            <m.div
              drag={zoom > 1 ? false : "y"}
              dragDirectionLock
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.08, bottom: 0.9 }}
              style={{ y, scale: escala }}
              onDragEnd={(_: unknown, info: PanInfo) => {
                if (info.offset.y + info.velocity.y * 0.2 > 160) {
                  vibrar(8)
                  aoFechar()
                } else void animate(y, 0, MOVIMENTO.entrada)
              }}
              className="absolute inset-0"
            >
              <div
                ref={trilho}
                onScroll={() => {
                  const t = trilho.current
                  if (!t?.clientWidth) return
                  const novo = Math.max(
                    0,
                    Math.min(fotos.length - 1, Math.round(t.scrollLeft / t.clientWidth)),
                  )
                  if (novo !== i) {
                    setI(novo)
                    setZoom(1)
                  }
                }}
                className="sem-barra flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
              >
                {fotos.map((f, k) => (
                  <div
                    key={f.src}
                    className="relative grid h-full w-full flex-none snap-center place-items-center overflow-hidden"
                    inert={k !== i}
                  >
                    {Math.abs(k - i) <= 1 &&
                      (f.tipo === "video" ? (
                        <Video
                          midia={f}
                          ativo={k === i}
                          titulo={`Vídeo ${k + 1} de ${fotos.length} de ${titulo}`}
                        />
                      ) : (
                        <Foto
                          midia={f}
                          titulo={`Foto ${k + 1} de ${fotos.length} de ${titulo}`}
                          zoom={k === i ? zoom : 1}
                          setZoom={setZoom}
                        />
                      ))}
                  </div>
                ))}
              </div>
            </m.div>

            <div className="pointer-events-none absolute inset-x-0 top-0 flex min-h-16 items-center gap-3 bg-black/75 px-3 pt-[env(safe-area-inset-top)]">
              <Dialog.Close aria-label="Fechar" className={BOTAO}>
                <Icon name="close" />
              </Dialog.Close>
              <span aria-live="polite" className="num text-corpo font-semibold">
                {i + 1} / {fotos.length}
              </span>
              <Dialog.Title className="min-w-0 flex-1 truncate text-right text-corpo-p font-normal">
                {titulo}
              </Dialog.Title>
              {atual?.tipo === "foto" && (
                <BotaoEscuro
                  icone={zoom > 1 ? "zoom_out" : "zoom_in"}
                  rotulo={zoom > 1 ? "Reduzir foto" : "Ampliar foto"}
                  onClick={() => setZoom(zoom > 1 ? 1 : 2)}
                />
              )}
            </div>

            {fotos.length > 1 && (
              <>
                <BotaoEscuro
                  icone="chevron_left"
                  rotulo="Anterior"
                  className="absolute top-1/2 left-2 -translate-y-1/2 bg-black/65"
                  onClick={() => ir(-1)}
                  disabled={i === 0}
                />
                <BotaoEscuro
                  icone="chevron_right"
                  rotulo="Próxima"
                  className="absolute top-1/2 right-2 -translate-y-1/2 bg-black/65"
                  onClick={() => ir(1)}
                  disabled={i === fotos.length - 1}
                />
              </>
            )}

            {(atual?.aviso || credito) && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1.5 bg-black/75 px-4 pt-3 pb-[max(20px,env(safe-area-inset-bottom))] text-rotulo">
                {atual?.aviso && (
                  <span className="inline-flex items-center gap-1.5 text-ceu">
                    <Icon name="sell" className="text-corpo" />O preço na imagem pode ter mudado.
                    Confirme com o negócio.
                  </span>
                )}
                {credito && (
                  <span className="inline-flex items-center gap-1.5 font-normal text-white/80">
                    <Icon name="groups" className="text-corpo" />
                    {credito}
                  </span>
                )}
              </div>
            )}
          </Dialog.Popup>
        </Movimento>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Foto({
  midia,
  titulo,
  zoom,
  setZoom,
}: {
  midia: Midia
  titulo: string
  zoom: number
  setZoom: (v: number) => void
}) {
  const [erro, setErro] = useState(false)
  const gesto = useRef({ dist: 0, escala: 1, x: 0, y: 0 })
  const dx = useMotionValue(0)
  const dy = useMotionValue(0)
  useEffect(() => {
    if (zoom === 1) {
      dx.set(0)
      dy.set(0)
    }
  }, [zoom, dx, dy])
  const medir = (ev: ToqueReact) => {
    const [a, b] = [ev.touches[0], ev.touches[1]]
    if (!a) return
    gesto.current = {
      dist: b ? Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY) : 0,
      escala: zoom,
      x: a.clientX - dx.get(),
      y: a.clientY - dy.get(),
    }
  }
  const mover = (ev: ToqueReact<HTMLDivElement>) => {
    const [a, b] = [ev.touches[0], ev.touches[1]]
    const g = gesto.current
    if (!a) return
    if (b && g.dist > 0) {
      const d = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY)
      setZoom(Math.min(4, Math.max(1, (g.escala * d) / g.dist)))
    } else if (!b && zoom > 1) {
      const limitar = (v: number, lado: number) =>
        Math.sign(v) * Math.min(Math.abs(v), (lado * (zoom - 1)) / 2)
      dx.set(limitar(a.clientX - g.x, ev.currentTarget.clientWidth))
      dy.set(limitar(a.clientY - g.y, ev.currentTarget.clientHeight))
    }
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: gesto extra; o botão Ampliar faz o mesmo
    <div
      className={cn(
        "absolute inset-0 grid place-items-center overflow-hidden",
        zoom > 1 ? "touch-none" : "touch-pan-x",
      )}
      onDoubleClick={() => setZoom(zoom > 1 ? 1 : 2)}
      onTouchStart={medir}
      onTouchMove={mover}
      onTouchEnd={medir}
    >
      <m.div
        className="relative grid size-full place-items-center"
        style={{ x: dx, y: dy, scale: zoom }}
      >
        {erro ? (
          <p role="alert" className="mx-5 text-center text-corpo">
            Foto indisponível.
          </p>
        ) : (
          <img
            src={midia.src}
            alt={titulo}
            decoding="async"
            draggable={false}
            className="absolute size-full object-contain select-none"
            onError={() => setErro(true)}
          />
        )}
      </m.div>
    </div>
  )
}

function Video({ midia, titulo, ativo }: { midia: Midia; titulo: string; ativo: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const [erro, setErro] = useState(false)
  const [aguarda, setAguarda] = useState(false)
  const [tocando, setTocando] = useState(false)
  useEffect(() => {
    if (!ativo) video.current?.pause()
  }, [ativo])
  const falha = () => {
    setErro(true)
    setAguarda(false)
    setTocando(false)
  }
  if (erro) {
    return (
      <div className="grid justify-items-center gap-3 px-8 text-center">
        <Icon name="videocam_off" className="text-display" />
        <p role="alert">Vídeo indisponível.</p>
        <button
          type="button"
          className="toque min-h-12 rounded-pilula bg-white px-5 font-semibold text-black"
          onClick={() => setErro(false)}
        >
          Tentar de novo
        </button>
      </div>
    )
  }
  return (
    <>
      {/* biome-ignore lint/a11y/useMediaCaption: a faixa de legendas entra quando o vídeo tem uma */}
      <video
        ref={video}
        src={midia.src}
        poster={midia.poster}
        preload="none"
        playsInline
        controls={tocando}
        loop={(midia.duracao ?? 0) <= 6}
        onPlay={() => setTocando(true)}
        onWaiting={() => setAguarda(true)}
        onPlaying={() => setAguarda(false)}
        onPause={() => {
          setTocando(false)
          setAguarda(false)
        }}
        onError={falha}
        aria-label={titulo}
        className="absolute max-h-[75%] w-full object-contain aspect-(--proporcao)"
        style={{ "--proporcao": `${midia.largura} / ${midia.altura}` } as CSSProperties}
      >
        {midia.legendas && (
          <track kind="captions" label="Português" srcLang="pt-BR" src={midia.legendas} />
        )}
      </video>
      {aguarda && (
        <span
          role="status"
          className="pointer-events-none absolute inline-flex items-center gap-2 rounded-pilula bg-black/80 px-5 py-3 text-corpo-p"
        >
          <Spinner />
          Carregando vídeo…
        </span>
      )}
      {!tocando && !aguarda && (
        <button
          type="button"
          aria-label="Tocar o vídeo"
          onClick={() => {
            setAguarda(true)
            video.current?.play().catch(falha)
          }}
          className="toque absolute grid size-20 place-items-center rounded-pilula bg-white text-black"
        >
          <Icon name="play_arrow" fill className="text-display" />
        </button>
      )}
      {!tocando && (
        <span className="num absolute bottom-28 left-4 inline-flex h-7 items-center gap-1 rounded-pilula bg-black/70 px-3 text-legenda font-semibold">
          <Icon name="videocam" fill className="text-corpo" />
          {duracaoCurta(midia.duracao ?? 0)}
        </span>
      )}
    </>
  )
}
