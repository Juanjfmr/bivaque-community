import { Avatar as BaseAvatar } from "@base-ui/react/avatar"

export type AvatarProps = {
  nome: string
  foto?: string | undefined
  tamanho?: "sm" | "md" | "lg"
}

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  const primeira = partes[0]?.[0] ?? ""
  const ultima = partes.length > 1 ? (partes.at(-1)?.[0] ?? "") : ""
  return `${primeira}${ultima}`.toLocaleUpperCase("pt-BR")
}

/** Foto da pessoa com iniciais de reserva (nunca imagem quebrada). */
export function Avatar({ nome, foto, tamanho = "md" }: AvatarProps) {
  return (
    <BaseAvatar.Root className="bv-avatar" data-tamanho={tamanho}>
      {foto ? <BaseAvatar.Image src={foto} alt="" className="bv-avatar__foto" /> : null}
      <BaseAvatar.Fallback className="bv-avatar__iniciais bv-label" aria-label={nome}>
        {iniciais(nome)}
      </BaseAvatar.Fallback>
    </BaseAvatar.Root>
  )
}
