/* Escolha única com teclado de grupo de rádio (setas trocam, um só Tab) em cima do Base UI. */

import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import type { ComponentProps } from "react"
import { vibrar } from "../tokens/toque"

type PropsGrupo = Omit<
  ComponentProps<typeof RadioGroup>,
  "value" | "onValueChange" | "onChange"
> & {
  valor: string | null
  onChange: (v: string) => void
}

export function GrupoUnico({ valor, onChange, ...props }: PropsGrupo) {
  return (
    <RadioGroup
      value={valor}
      onValueChange={(v) => {
        vibrar(6)
        onChange(String(v))
      }}
      {...props}
    />
  )
}

export function ItemUnico({
  valor,
  ...props
}: Omit<ComponentProps<typeof Radio.Root>, "value"> & { valor: string }) {
  return <Radio.Root value={valor} nativeButton render={<button type="button" />} {...props} />
}
