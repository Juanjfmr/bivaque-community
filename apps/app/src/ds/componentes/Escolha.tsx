import { Icon, type NomeIcone } from "./Icon"
import {
  MenuSuspenso,
  MenuSuspensoConteudo,
  MenuSuspensoGatilho,
  MenuSuspensoRadioGrupo,
  MenuSuspensoRadioItem,
} from "./MenuSuspenso"

/** Filtro em uma linha: o que está escolhido e a lista de opções ao tocar. */
export function Escolha({
  rotulo,
  icone,
  valor,
  ops,
  onChange,
}: {
  rotulo: string
  icone: NomeIcone
  valor: string
  ops: readonly (readonly [valor: string, rotulo: string])[]
  onChange: (valor: string) => void
}) {
  const atual = ops.find(([id]) => id === valor)?.[1] ?? ""
  return (
    <MenuSuspenso>
      <MenuSuspensoGatilho
        aria-label={`${rotulo}: ${atual}`}
        className="toque flex min-h-12 min-w-0 items-center gap-1.5 rounded-pilula px-2 text-corpo-p font-semibold text-primary focus-visible:outline-3 focus-visible:outline-ring"
      >
        <Icon name={icone} className="size-5" />
        <span className="truncate">{atual}</span>
        <Icon name="expand_more" className="size-5" />
      </MenuSuspensoGatilho>
      <MenuSuspensoConteudo alinhamento="start" className="w-56">
        <MenuSuspensoRadioGrupo value={valor} onValueChange={(v) => onChange(String(v))}>
          {ops.map(([id, texto]) => (
            <MenuSuspensoRadioItem key={id} value={id} className="min-h-12">
              {texto}
            </MenuSuspensoRadioItem>
          ))}
        </MenuSuspensoRadioGrupo>
      </MenuSuspensoConteudo>
    </MenuSuspenso>
  )
}
