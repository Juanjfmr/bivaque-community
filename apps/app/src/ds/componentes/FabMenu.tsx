import {
  CLASSE_ITEM_MENU,
  MenuCaixa,
  MenuFundo,
  MenuGatilho,
  MenuItem,
  MenuRaiz,
} from "../_primitivos/menu"
import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"

export type OpcaoCriar = {
  icone: NomeIcone
  titulo: string
  texto: string
  onEscolher: () => void
  /** a pessoa ainda não pode: mostra o cadeado */
  trancada?: boolean | undefined
}

/** Botão Criar: encolhe para o + quando a lista desce; ao tocar, as opções saem do botão. */
export function FabMenu({
  aberto,
  aoMudar,
  opcoes,
  rotulo = "Criar",
  mini = false,
  oculto = false,
  bloqueado = false,
  className,
}: {
  aberto: boolean
  aoMudar: (aberto: boolean) => void
  opcoes: OpcaoCriar[]
  rotulo?: string
  mini?: boolean
  oculto?: boolean
  bloqueado?: boolean
  className?: string
}) {
  const curto = mini || aberto
  return (
    <MenuRaiz open={aberto} onOpenChange={(o) => aoMudar(o)}>
      <MenuGatilho
        aria-label={aberto ? `Fechar o menu ${rotulo}` : rotulo}
        inert={oculto && !aberto}
        className={cn(
          "toque flex min-h-14 min-w-14 max-w-full items-center justify-center gap-2 bg-primary text-corpo font-semibold text-primary-foreground shadow-elevacao-2",
          aberto ? "rounded-folha" : "rounded-grande",
          curto ? "px-4" : "pr-6 pl-4",
          oculto && !aberto && "translate-y-44 opacity-0",
          bloqueado && !aberto && "opacity-80",
          className,
        )}
      >
        <span className={cn("mov inline-flex", aberto && "rotate-45")}>
          <Icon name="add" />
        </span>
        {!curto && <span>{rotulo}</span>}
      </MenuGatilho>
      <MenuFundo />
      <MenuCaixa lado="top" alinhamento="end" rotulo={rotulo} className="w-80 rounded-folha">
        {opcoes.map((o) => (
          <MenuItem
            key={o.titulo}
            onClick={o.onEscolher}
            className={cn(CLASSE_ITEM_MENU, "gap-3 py-3")}
          >
            <span
              className="grid size-11 flex-none place-items-center rounded-grande bg-secondary text-secondary-foreground"
              aria-hidden="true"
            >
              <Icon name={o.icone} />
            </span>
            <span className="min-w-0 flex-1 wrap-break-word">
              <b className="block text-corpo font-semibold">{o.titulo}</b>
              <span className="block text-corpo-p text-muted-foreground">{o.texto}</span>
            </span>
            {o.trancada && <Icon name="lock" className="text-muted-foreground" />}
          </MenuItem>
        ))}
      </MenuCaixa>
    </MenuRaiz>
  )
}

export const BotaoCriar = FabMenu
