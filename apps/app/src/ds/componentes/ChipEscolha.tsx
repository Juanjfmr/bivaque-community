import { Chip } from "./Chip"
import {
  MenuSuspenso,
  MenuSuspensoConteudo,
  MenuSuspensoGatilho,
  MenuSuspensoRadioGrupo,
  MenuSuspensoRadioItem,
} from "./MenuSuspenso"

/** Chip de filtro que abre a lista de opções; escolhido, mostra a opção no lugar do nome. */
export function ChipEscolha({
  rotulo,
  todos,
  valor,
  ops,
  onChange,
}: {
  rotulo: string
  /** a opção que tira o filtro ("Todas") */
  todos: string
  valor: string | null
  ops: readonly (readonly [valor: string, rotulo: string])[]
  onChange: (valor: string | null) => void
}) {
  const atual = ops.find(([id]) => id === valor)?.[1]
  return (
    <MenuSuspenso>
      <MenuSuspensoGatilho
        render={
          <Chip menu on={atual !== undefined} aria-label={`${rotulo}: ${atual ?? todos}`}>
            {atual ?? rotulo}
          </Chip>
        }
      />
      <MenuSuspensoConteudo alinhamento="start" rotulo={rotulo} className="w-64">
        <MenuSuspensoRadioGrupo
          value={valor ?? ""}
          onValueChange={(v) => onChange(v === "" ? null : String(v))}
        >
          {[["", todos] as const, ...ops].map(([id, texto]) => (
            <MenuSuspensoRadioItem key={id} value={id}>
              {texto}
            </MenuSuspensoRadioItem>
          ))}
        </MenuSuspensoRadioGrupo>
      </MenuSuspensoConteudo>
    </MenuSuspenso>
  )
}
