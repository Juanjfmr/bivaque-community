import { Icon } from "./Icon"
import type { AcaoDoCriar } from "./MenuLateral"
import {
  MenuSuspenso,
  MenuSuspensoConteudo,
  MenuSuspensoGatilho,
  MenuSuspensoItem,
} from "./MenuSuspenso"

/**
 * O menu do botão Criar fica fora do pacote inicial: só carrega quando alguém
 * abre no computador.
 */
export type PropsDoMenuCriar = {
  acoes: readonly AcaoDoCriar[]
  rotuloCriar: string
  classeDoGatilho: string
  largo: boolean
  aoFechar: () => void
}

export default function MenuCriar({
  acoes,
  rotuloCriar,
  classeDoGatilho,
  largo,
  aoFechar,
}: PropsDoMenuCriar) {
  return (
    <MenuSuspenso
      defaultOpen
      onOpenChange={(aberto) => {
        if (!aberto) aoFechar()
      }}
    >
      <MenuSuspensoGatilho className={classeDoGatilho}>
        <Icon name="add" />
        <span className={largo ? undefined : "sr-only"}>{rotuloCriar}</span>
      </MenuSuspensoGatilho>
      <MenuSuspensoConteudo lado="right" alinhamento="start" rotulo={rotuloCriar} className="w-64">
        {acoes.map((acao) => (
          <MenuSuspensoItem
            key={acao.rotulo}
            className="min-h-12 text-corpo"
            onClick={acao.aoEscolher}
          >
            <Icon name={acao.icone} />
            {acao.rotulo}
          </MenuSuspensoItem>
        ))}
      </MenuSuspensoConteudo>
    </MenuSuspenso>
  )
}
