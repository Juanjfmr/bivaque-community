import { useNavigate } from "@tanstack/react-router"
import { lazy, Suspense } from "react"
import { useAcoesDeCriar } from "@/src/criar/acoes"
import { MenuLateral } from "@/src/ds/componentes/MenuLateral"
import { ABAS_PRINCIPAIS } from "@/src/navegacao/abas"

const Marca = lazy(() =>
  import("@/src/ds/componentes/Selo").then((modulo) => ({ default: modulo.SeloB })),
)

/** O menu lateral do computador, com as abas e o Criar desta conta; entra sob demanda. */
export default function MenuDoComputador({
  atual,
  aoTrocar,
}: {
  atual: string | null
  aoTrocar: (aba: string) => void
}) {
  const navegar = useNavigate()
  const { acoes } = useAcoesDeCriar()
  return (
    <MenuLateral
      abas={ABAS_PRINCIPAIS.map((item) => ({
        id: item.aba,
        icone: item.icone,
        rotulo: item.rotulo,
      }))}
      atual={atual}
      aoTrocar={aoTrocar}
      marca={
        <Suspense fallback={<span className="block size-10" aria-hidden="true" />}>
          <Marca className="size-10" />
        </Suspense>
      }
      nome="Bivaque"
      acoes={acoes.map(({ rotulo, icone, caminho }) => ({
        rotulo,
        icone,
        aoEscolher: () => void navegar({ href: caminho }),
      }))}
    />
  )
}
