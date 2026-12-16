import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox"
import { Switch as BaseSwitch } from "@base-ui/react/switch"
import { useId } from "react"
import { Icon } from "./Icon"

type Comum = {
  rotulo: string
  descricao?: string | undefined
  marcado: boolean
  aoMudar: (marcado: boolean) => void
  desabilitado?: boolean | undefined
}

/** Caixa de seleção com rótulo clicável e alvo de 44 px. */
export function Checkbox({ rotulo, descricao, marcado, aoMudar, desabilitado }: Comum) {
  const id = useId()
  return (
    <label className="bv-selecao" htmlFor={id}>
      <BaseCheckbox.Root
        id={id}
        checked={marcado}
        onCheckedChange={(valor) => aoMudar(valor)}
        disabled={desabilitado ?? false}
        className="bv-checkbox"
      >
        <BaseCheckbox.Indicator className="bv-checkbox__marca">
          <Icon nome="confirmado" tamanho={16} />
        </BaseCheckbox.Indicator>
      </BaseCheckbox.Root>
      <span className="bv-selecao__texto">
        <span className="bv-body">{rotulo}</span>
        {descricao ? <span className="bv-caption bv-selecao__descricao">{descricao}</span> : null}
      </span>
    </label>
  )
}

/** Liga/desliga de efeito imediato (preferências). */
export function Switch({ rotulo, descricao, marcado, aoMudar, desabilitado }: Comum) {
  const id = useId()
  return (
    <label className="bv-selecao" data-tipo="switch" htmlFor={id}>
      <span className="bv-selecao__texto">
        <span className="bv-body">{rotulo}</span>
        {descricao ? <span className="bv-caption bv-selecao__descricao">{descricao}</span> : null}
      </span>
      <BaseSwitch.Root
        id={id}
        checked={marcado}
        onCheckedChange={(valor) => aoMudar(valor)}
        disabled={desabilitado ?? false}
        className="bv-switch"
      >
        <BaseSwitch.Thumb className="bv-switch__botao" />
      </BaseSwitch.Root>
    </label>
  )
}
