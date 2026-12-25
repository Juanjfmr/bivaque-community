import { Avatar } from "./Avatar"

/** O avatar do topo como botão que abre o perfil. */
export function BotaoPerfil({ iniciais, onClick }: { iniciais?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Você"
      onClick={onClick}
      className="toque grid size-12 flex-none place-items-center rounded-pilula"
    >
      <Avatar tamanho="p" {...(iniciais === undefined ? {} : { iniciais })} />
    </button>
  )
}
