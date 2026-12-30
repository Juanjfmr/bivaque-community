import {
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { Botao, BotaoIcone, Icon, type NomeIcone, Passos, SeloB, TituloAnimado } from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { useApresentar } from "./PalcoDaEntrada"

const AjudaDaEntrada = lazy(() =>
  import("../ajuda/AjudaDaEntrada").then((modulo) => ({ default: modulo.AjudaDaEntrada })),
)

type Ajuda = {
  /** mostra o caminho discreto "Preciso de ajuda" no canto do topo */
  ajuda?: boolean
  /** quando informado, quem abre e fecha a folha é a tela de cima (sobrevive à troca de estado) */
  aoAbrirAjuda?: (() => void) | undefined
}

function BotaoDeAjuda({ aoAbrirAjuda }: Pick<Ajuda, "aoAbrirAjuda">) {
  const [aberta, setAberta] = useState(false)
  return (
    <>
      <BotaoIcone
        icone="help"
        rotulo="Preciso de ajuda"
        variante="sobreFoto"
        onClick={() => (aoAbrirAjuda === undefined ? setAberta(true) : aoAbrirAjuda())}
      />
      {aoAbrirAjuda === undefined && aberta && (
        <Suspense fallback={null}>
          <AjudaDaEntrada aberta={aberta} onFechar={() => setAberta(false)} />
        </Suspense>
      )}
    </>
  )
}

const TOPO =
  "absolute inset-x-0 top-0 z-10 flex items-center gap-3 px-4 pt-[max(12px,env(safe-area-inset-top))] lg:static lg:pt-4"

/** Primeira tela: a vila à noite, a promessa e os dois caminhos. */
export function AberturaDaEntrada({
  comecar,
  entrar,
}: {
  comecar: () => void
  entrar: () => void
}) {
  const texto = useRef<HTMLDivElement>(null)
  const [altura, setAltura] = useState(300)
  useApresentar("abertura", altura)
  // a vila sobe o quanto o texto precisar, para nunca ficar embaixo dele
  useLayoutEffect(() => {
    const elemento = texto.current
    if (elemento === null) return
    const medir = () => setAltura(elemento.offsetHeight)
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [])
  const focarTitulo = useCallback((elemento: HTMLHeadingElement | null) => {
    elemento?.focus({ preventScroll: true })
  }, [])
  return (
    <>
      <div className={cn(TOPO, "text-noite-foreground lg:text-foreground")}>
        <span className="flex min-w-0 flex-1 items-center gap-3 px-1">
          <SeloB className="size-9 flex-none" />
          <span className="disp text-titulo-3 font-bold">Bivaque</span>
        </span>
        <BotaoDeAjuda />
      </div>
      <div className="sem-barra absolute inset-x-0 bottom-0 max-h-[calc(100%-4rem)] overflow-y-auto bg-linear-to-t from-cena from-70% to-transparent px-6 pt-10 pb-[max(16px,env(safe-area-inset-bottom))] text-noite-foreground lg:static lg:max-h-none lg:self-end lg:bg-none lg:pb-12 lg:text-foreground">
        <div ref={texto} className="mx-auto max-w-lg">
          <h1
            ref={focarTitulo}
            tabIndex={-1}
            className="disp text-display text-balance outline-none [@media(max-height:739px)]:text-titulo-1"
          >
            <TituloAnimado texto="Gente de confiança, perto de casa." atraso={0.05} />
          </h1>
          <Chega i={3}>
            <p className="pt-3 text-corpo-g text-noite-foreground/80 lg:text-muted-foreground">
              Serviços e conversas das famílias militares da sua cidade.
            </p>
          </Chega>
          <Chega i={4}>
            <div className="grid gap-1 pt-6">
              <Botao variante="ceu" tamanho="g" cheio onClick={comecar}>
                Começar
              </Botao>
              <Botao
                variante="texto"
                cheio
                className="text-noite-foreground lg:text-primary"
                onClick={entrar}
              >
                Já tenho conta
              </Botao>
            </div>
          </Chega>
        </div>
      </div>
    </>
  )
}

/**
 * Corpo comum dos passos: a faixa da vila com voltar e as barras, e o painel com
 * título, apoio, conteúdo e, quando houver, a ação presa embaixo.
 */
export function MolduraDaEntrada({
  titulo,
  descricao,
  passo = "conta",
  barra,
  antes,
  centro = false,
  voltar,
  ajuda = false,
  aoAbrirAjuda,
  rodape,
  children,
}: Ajuda & {
  titulo: ReactNode
  descricao?: ReactNode
  passo?: string
  /** qual das quatro perguntas da entrada é esta; sem número, as barras somem */
  barra?: 1 | 2 | 3 | 4 | undefined
  /** o que vem acima do título (o pedido escolhido, o escudo) */
  antes?: ReactNode
  centro?: boolean
  voltar?: (() => void) | undefined
  rodape?: ReactNode
  children?: ReactNode
}) {
  const painel = useRef<HTMLDivElement>(null)
  useApresentar(passo)
  const focarTitulo = useCallback((elemento: HTMLHeadingElement | null) => {
    if (!elemento) return
    painel.current?.scrollTo({ top: 0 })
    elemento.focus({ preventScroll: true })
  }, [])

  return (
    <>
      <div className={TOPO}>
        <span className="size-12 flex-none">
          {voltar && (
            <BotaoIcone icone="arrow_back" rotulo="Voltar" variante="sobreFoto" onClick={voltar} />
          )}
        </span>
        <span className="flex flex-1 justify-center">
          {barra !== undefined && (
            <Passos
              atual={barra}
              total={4}
              rotulo="Passos da entrada"
              sobreCena
              className="w-full max-w-40 rounded-pilula lg:bg-noite lg:p-2"
            />
          )}
        </span>
        <span className="size-12 flex-none">
          {ajuda && <BotaoDeAjuda aoAbrirAjuda={aoAbrirAjuda} />}
        </span>
      </div>
      <div
        ref={painel}
        className="sem-barra absolute inset-x-0 top-[calc(var(--faixa)-24px)] bottom-0 overflow-x-hidden overflow-y-auto overscroll-contain rounded-t-folha bg-background lg:static lg:rounded-none"
      >
        <div
          key={passo}
          className="mov flex min-h-full flex-col starting:translate-x-9 starting:opacity-0"
        >
          <div
            className={cn(
              "mx-auto w-full max-w-lg flex-1 px-4 pt-6",
              rodape ? "pb-4" : "pb-[max(24px,env(safe-area-inset-bottom))]",
            )}
          >
            {antes}
            <div className={cn("grid gap-2 pb-4", centro && "justify-items-center text-center")}>
              <h1
                ref={focarTitulo}
                tabIndex={-1}
                className="disp text-titulo-1 text-balance outline-none"
              >
                {titulo}
              </h1>
              {descricao && (
                <p className="text-corpo text-balance text-muted-foreground">{descricao}</p>
              )}
            </div>
            <div className="grid gap-4">{children}</div>
          </div>
          {rodape && (
            <div className="sticky bottom-0 bg-background px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
              <div className="mx-auto grid max-w-lg gap-1">{rodape}</div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

const ATRASOS = [
  "delay-120",
  "delay-160",
  "delay-200",
  "delay-240",
  "delay-280",
  "delay-320",
  "delay-360",
  "delay-400",
] as const

/** Item que chega depois do título, um pouco atrás do anterior. */
export function Chega({ i, children }: { i: number; children: ReactNode }) {
  return (
    <div className={cn("mov starting:translate-y-4 starting:opacity-0", ATRASOS[Math.min(i, 7)])}>
      {children}
    </div>
  )
}

/** A garantia fica junto do campo que ela explica. */
export function Garantia({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center justify-center gap-2 text-corpo-p text-muted-foreground">
      <Icon name="lock" fill className="text-corpo-g text-primary" />
      {children}
    </p>
  )
}

/** O que a pessoa pediu, repetido acima da pergunta seguinte. */
export function PedidoFeito({ icone, children }: { icone: NomeIcone; children: ReactNode }) {
  return (
    <span className="mov mb-3 inline-flex min-h-9 max-w-full items-center gap-2 rounded-pilula bg-ceu/40 py-1 pr-3 pl-1 text-corpo-p font-semibold wrap-anywhere starting:scale-80 starting:opacity-0">
      <span className="grid size-7 flex-none place-items-center rounded-pilula bg-ceu text-ceu-foreground">
        <Icon name={icone} fill className="text-subtitulo" />
      </span>
      {children}
    </span>
  )
}
