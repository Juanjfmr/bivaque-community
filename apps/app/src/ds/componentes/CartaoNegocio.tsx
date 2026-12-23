import type { ReactNode } from "react"
import type { Negocio } from "../negocio"
import { Icon } from "./Icon"
import { capaDe, Miniatura, preCarregar } from "./Miniatura"

/** Cartão de negócio no trilho horizontal. */
export function CartaoNegocio({
  negocio,
  selo,
  semFoto,
  aoAbrir,
}: {
  negocio: Negocio
  /** ex.: "Entrega na vila" */
  selo?: string
  semFoto?: ReactNode
  aoAbrir: () => void
}) {
  const aquecer = () => preCarregar(capaDe(negocio))
  return (
    <button
      type="button"
      onClick={aoAbrir}
      onPointerEnter={aquecer}
      onPointerDown={aquecer}
      className="toque flex w-39 flex-none flex-col rounded-grande text-left"
    >
      <Miniatura negocio={negocio} tamanho={156} semFoto={semFoto} />
      <b className="mt-2 text-corpo leading-5 font-semibold wrap-anywhere">{negocio.nome}</b>
      <span className="text-rotulo font-normal text-muted-foreground wrap-anywhere">
        {negocio.tipo}
      </span>
      {selo && (
        <span className="mt-1 inline-flex items-center gap-1 text-legenda font-semibold text-primary">
          <Icon name="holiday_village" fill className="text-corpo-p" />
          {selo}
        </span>
      )}
    </button>
  )
}
