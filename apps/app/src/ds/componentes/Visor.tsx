import { Dialog } from "@base-ui/react/dialog"
import { animate, type MotionValue, type PanInfo, useMotionValue, useTransform } from "motion/react"
import * as m from "motion/react-m"
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as Ponteiro,
  type TouchEvent as ToqueReact,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { Movimento } from "../_primitivos/movimento"
import { cn } from "../cn"
import { duracaoCurta, limitarArrasto, type Midia } from "../midia"
import { MOVIMENTO } from "../tokens/movimento"
import { vibrar } from "../tokens/toque"
import { Icon, type NomeIcone } from "./Icon"
import { Spinner } from "./Spinner"

const BOTAO =
  "toque pointer-events-auto grid size-12 flex-none place-items-center rounded-pilula bg-white/15 text-white aria-disabled:opacity-40"

function BotaoEscuro({
  icone,
  rotulo,
  className,
  inativo,
  ...props
}: {
  icone: NomeIcone
  rotulo: string
  className?: string
  onClick: () => void
  /** no fim da fila o botão fica apagado, mas continua com o foco */
  inativo?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      aria-disabled={inativo || undefined}
      className={cn(BOTAO, className)}
      {...props}
    >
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
  textoAviso,
  aoFechar,
}: {
  fotos: Midia[]
  inicio?: number
  /** de quem são as fotos */
  titulo: string
  credito?: string
  /** texto mostrado nas mídias marcadas com `aviso` */
  textoAviso?: string
  aoFechar: () => void
}) {
  const trilho = useRef<HTMLDivElement>(null)
  const [i, setI] = useState(inicio)
  const [zoom, setZoom] = useState(1)
  const y = useMotionValue(0)
  const dx = useMotionValue(0)
  const dy = useMotionValue(0)
  /* dois dedos ampliam: o gesto não pode contar como "puxar para fechar" */
  const pinca = useRef(false)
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

  // biome-ignore lint/correctness/useExhaustiveDependencies: trocar de foto também recentra
  useEffect(() => {
    dx.set(0)
    dy.set(0)
  }, [zoom === 1, i, dx, dy])

  /* passar de foto é ação repetida e de teclado: sem animação */
  const ir = (d: number) => {
    const t = trilho.current
    setZoom(1)
    if (t) t.scrollLeft = Math.min(fotos.length - 1, Math.max(0, i + d)) * t.clientWidth
  }
  const teclas = (ev: KeyboardEvent) => {
    if (ev.target instanceof HTMLVideoElement) return
    const passo = {
      ArrowLeft: [48, 0],
      ArrowRight: [-48, 0],
      ArrowUp: [0, 48],
      ArrowDown: [0, -48],
    }[ev.key]
    const t = trilho.current
    if (zoom > 1 && passo && t) {
      /* ampliada: as setas movem a foto */
      ev.preventDefault()
      dx.set(limitarArrasto(dx.get() + (passo[0] ?? 0), t.clientWidth, zoom))
      dy.set(limitarArrasto(dy.get() + (passo[1] ?? 0), t.clientHeight, zoom))
    } else if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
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
            className="mov ds-escuro fixed inset-0 z-80 overflow-hidden text-white starting:opacity-0 data-ending-style:opacity-0"
          >
            <m.div className="absolute inset-0 bg-black" style={{ opacity: fundo }} />
            <m.div
              drag={zoom > 1 ? false : "y"}
              dragDirectionLock
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.08, bottom: 0.9 }}
              style={{ y, scale: escala }}
              onTouchStartCapture={(ev: ToqueReact) => {
                pinca.current = ev.touches.length > 1
              }}
              onDrag={() => {
                if (pinca.current) y.set(0)
              }}
              onDragEnd={(_: unknown, info: PanInfo) => {
                if (!pinca.current && info.offset.y + info.velocity.y * 0.2 > 160) {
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
                          dx={k === i ? dx : undefined}
                          dy={k === i ? dy : undefined}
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
              <Dialog.Title className="min-w-0 flex-1 text-right wrap-break-word text-corpo-p font-normal">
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
                  inativo={i === 0}
                />
                <BotaoEscuro
                  icone="chevron_right"
                  rotulo="Próxima"
                  className="absolute top-1/2 right-2 -translate-y-1/2 bg-black/65"
                  onClick={() => ir(1)}
                  inativo={i === fotos.length - 1}
                />
              </>
            )}

            {((atual?.aviso && textoAviso) || credito) && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-black/75 px-4 pt-3 pb-[max(20px,env(safe-area-inset-bottom))] text-rotulo">
                {atual?.aviso && textoAviso && (
                  <span className="inline-flex items-center gap-1 text-ceu">
                    <Icon name="sell" className="text-corpo" />
                    {textoAviso}
                  </span>
                )}
                {credito && (
                  <span className="inline-flex items-center gap-1 font-normal text-white/80">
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
  dx: ativoX,
  dy: ativoY,
}: {
  midia: Midia
  titulo: string
  zoom: number
  setZoom: (v: number) => void
  /** deslocamento da foto ampliada; só a foto à vista recebe */
  dx: MotionValue<number> | undefined
  dy: MotionValue<number> | undefined
}) {
  const [erro, setErro] = useState(false)
  const gesto = useRef({ dist: 0, escala: 1, x: 0, y: 0 })
  const parado = useMotionValue(0)
  const dx = ativoX ?? parado
  const dy = ativoY ?? parado
  const mouse = useRef<{ x: number; y: number } | null>(null)
  const pegar = (ev: Ponteiro<HTMLDivElement>) => {
    if (ev.pointerType !== "mouse" || zoom <= 1) return
    ev.currentTarget.setPointerCapture(ev.pointerId)
    mouse.current = { x: ev.clientX - dx.get(), y: ev.clientY - dy.get() }
  }
  const arrastar = (ev: Ponteiro<HTMLDivElement>) => {
    const p = mouse.current
    if (!p) return
    dx.set(limitarArrasto(ev.clientX - p.x, ev.currentTarget.clientWidth, zoom))
    dy.set(limitarArrasto(ev.clientY - p.y, ev.currentTarget.clientHeight, zoom))
  }
  const soltar = () => {
    mouse.current = null
  }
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
      dx.set(limitarArrasto(a.clientX - g.x, ev.currentTarget.clientWidth, zoom))
      dy.set(limitarArrasto(a.clientY - g.y, ev.currentTarget.clientHeight, zoom))
    }
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: gesto extra; o botão Ampliar faz o mesmo
    <div
      className={cn(
        "absolute inset-0 grid place-items-center overflow-hidden",
        zoom > 1 ? "cursor-grab touch-none" : "touch-pan-x",
      )}
      onDoubleClick={() => setZoom(zoom > 1 ? 1 : 2)}
      onTouchStart={medir}
      onTouchMove={mover}
      onTouchEnd={medir}
      onPointerDown={pegar}
      onPointerMove={arrastar}
      onPointerUp={soltar}
      onPointerCancel={soltar}
    >
      <m.div
        className="relative grid size-full place-items-center"
        style={{ x: dx, y: dy, scale: zoom }}
      >
        {erro ? (
          <p role="alert" className="mx-6 text-center text-corpo">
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
          className="toque min-h-12 rounded-pilula bg-white px-6 font-semibold text-black"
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
        tabIndex={-1}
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
          className="pointer-events-none absolute inline-flex items-center gap-2 rounded-pilula bg-black/80 px-6 py-3 text-corpo-p"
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
            /* o botão some: o foco vai para o vídeo */
            video.current?.focus()
            video.current?.play().catch(falha)
          }}
          className="toque absolute grid size-20 place-items-center rounded-pilula bg-white text-black"
        >
          <Icon name="play_arrow" fill className="text-display" />
        </button>
      )}
      {!tocando && (
        <span className="num absolute bottom-28 left-4 inline-flex min-h-7 items-center gap-1 rounded-pilula bg-black/70 px-3 text-legenda font-semibold">
          <Icon name="videocam" fill className="text-corpo" />
          {duracaoCurta(midia.duracao ?? 0)}
        </span>
      )}
    </>
  )
}
