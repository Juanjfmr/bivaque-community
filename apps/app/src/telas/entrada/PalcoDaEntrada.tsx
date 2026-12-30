import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
} from "react"
import { CenaRua, CenaVila, type LuzDaVila, useDisposicao } from "@/src/ds"

/** Quanto da vila aparece acima do painel em cada passo; tela baixa mostra menos. */
const FAIXA_COMUM = "[--faixa:156px] [@media(max-height:739px)]:[--faixa:112px]"
const FAIXAS: Readonly<Record<string, string>> = {
  cidade: "[--faixa:288px] [@media(max-height:739px)]:[--faixa:148px]",
  resposta: "[--faixa:268px] [@media(max-height:739px)]:[--faixa:176px]",
  participar: "[--faixa:176px] [@media(max-height:739px)]:[--faixa:124px]",
  nome: "[--faixa:268px] [@media(max-height:739px)]:[--faixa:124px]",
}

/** A vila acende a cada resposta. Passo que não está aqui já saiu da noite fechada. */
const LUZES: Readonly<Record<string, LuzDaVila>> = {
  abertura: 0,
  carregando: 0,
  participar: 0,
  momento: 2,
  chegando: 2,
  saindo: 2,
  resposta: 3,
  nome: 3,
  pronto: 3,
}

type Apresentar = (passo: string, alturaDoTexto?: number) => void

const PalcoContexto = createContext<Apresentar | null>(null)

/** Cada tela da entrada diz o passo; a cena acompanha sem ser desmontada. */
export function useApresentar(passo: string, alturaDoTexto = 0) {
  const apresentar = useContext(PalcoContexto)
  useLayoutEffect(() => {
    apresentar?.(passo, alturaDoTexto)
  }, [apresentar, passo, alturaDoTexto])
}

/**
 * O palco da entrada: a vila ao fundo e o painel do passo por cima. A cena fica
 * montada enquanto as telas trocam, desliza para caber na faixa de cada passo e
 * não apaga quando a pessoa volta. No computador a rua ocupa a coluna da esquerda.
 */
export function PalcoDaEntrada({ children }: { children: ReactNode }) {
  const { umaColuna } = useDisposicao()
  const [cena, setCena] = useState<{ passo: string; luz: LuzDaVila; texto: number }>({
    passo: "carregando",
    luz: 0,
    texto: 0,
  })
  const apresentar = useCallback<Apresentar>((passo, texto = 0) => {
    setCena((atual) => {
      const luz = Math.max(atual.luz, LUZES[passo] ?? 1) as LuzDaVila
      return atual.passo === passo && atual.luz === luz && atual.texto === texto
        ? atual
        : { passo, luz, texto }
    })
  }, [])
  const abertura = cena.passo === "abertura"

  return (
    <PalcoContexto value={apresentar}>
      <main
        className={`relative h-full min-h-0 overflow-clip bg-cena text-foreground lg:grid lg:grid-cols-2 ${FAIXAS[cena.passo] ?? FAIXA_COMUM}`}
      >
        <div className="absolute inset-0 overflow-clip [container-type:size] lg:hidden">
          {/* na abertura o chão da vila encosta no texto; nos passos, o gramado encosta no painel */}
          <CenaVila
            luz={cena.luz}
            aproximada={cena.passo === "nome" || cena.passo === "pronto"}
            className={
              abertura
                ? "mov translate-y-[calc(min(167.5cqw,100cqh-var(--texto)-20px)-167.5cqw)] duration-700!"
                : "mov translate-y-[calc(var(--faixa)-14px-138.8cqw)] duration-700!"
            }
            alturaDoTexto={cena.texto}
          />
          {!abertura && (
            <span className="absolute inset-x-0 top-0 h-24 bg-linear-to-b from-cena/75 to-transparent" />
          )}
        </div>
        {!umaColuna && <CenaRua className="hidden h-full lg:block" />}
        <div className="contents lg:col-start-2 lg:grid lg:min-h-0 lg:grid-rows-[auto_minmax(0,1fr)] lg:bg-background">
          {children}
        </div>
      </main>
    </PalcoContexto>
  )
}
