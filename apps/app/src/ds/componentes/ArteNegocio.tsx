import type { NomeForma } from "../formas"
import { Forma } from "./Forma"
import { Ilustracao, type NomeIlustracao } from "./Ilustracao"

/** Arte de reserva do negócio: ilustração do tipo sobre as formas da categoria. */
export function ArteNegocio({
  forma = "biscoito12",
  ilustracao,
}: {
  forma?: NomeForma
  ilustracao: NomeIlustracao
}) {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 isolate grid place-items-center overflow-hidden bg-lona"
    >
      <Forma
        nome={forma}
        className="absolute -top-[42%] -right-[10%] size-full rotate-12 text-primary opacity-8"
      />
      <Forma
        nome="sol"
        className="absolute -bottom-[42%] -left-[14%] size-[98%] text-primary opacity-8"
      />
      <span className="relative grid size-full place-items-center">
        <Ilustracao id={ilustracao} className="absolute h-[82%] max-h-72 max-w-[80%]" />
      </span>
    </span>
  )
}
