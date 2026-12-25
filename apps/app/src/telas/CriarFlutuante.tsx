import { type ComponentType, lazy, Suspense } from "react"
import { useDisposicao } from "@/src/ds"
import type { PropsDoCriar } from "./CriarNoCelular"

/* sem rede o botão só não aparece: a tela continua de pé */
const CriarNoCelular = lazy(
  (): Promise<{ default: ComponentType<PropsDoCriar> }> =>
    import("./CriarNoCelular").catch(() => ({ default: () => null })),
)

/** Botão Criar sobre as abas no celular; no computador ele mora no menu lateral. */
export function CriarFlutuante(props: PropsDoCriar) {
  const disposicao = useDisposicao()
  if (!disposicao.umaColuna) return null
  return (
    <Suspense fallback={null}>
      <CriarNoCelular {...props} />
    </Suspense>
  )
}
