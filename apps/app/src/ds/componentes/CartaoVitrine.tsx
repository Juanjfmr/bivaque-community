import { type ReactNode, useState } from "react"
import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"

/** Negócio em destaque: foto real de ponta a ponta, ou a arte que a tela passar. */
export function CartaoVitrine({
  nome,
  detalhe,
  foto,
  semFoto,
  nota,
  baixo = false,
  onAbrir,
}: {
  nome: string
  /** tipo e bairro, já escritos */
  detalhe: string
  foto?: string
  semFoto?: ReactNode
  /** horário, Vila ou indicações */
  nota?: { icone: NomeIcone; texto: string }
  /** menor, para o fim da página */
  baixo?: boolean
  onAbrir: () => void
}) {
  const [falhou, falhar] = useState(false)
  return (
    <button
      type="button"
      onClick={onAbrir}
      className={cn(
        "toque relative block flex-none overflow-hidden rounded-folha bg-noite text-left text-noite-foreground",
        baixo ? "h-52 w-43" : "h-73 w-59",
      )}
    >
      {foto && !falhou ? (
        <img
          src={foto}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => falhar(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        semFoto
      )}
      <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-noite via-noite/90 via-65% to-transparent px-4 pt-16 pb-4">
        <b className="disp line-clamp-2 text-subtitulo">{nome}</b>
        <span className="mt-0.5 block truncate text-corpo-p opacity-90">{detalhe}</span>
        {nota && (
          <span className="mt-1.5 flex items-center gap-1 text-rotulo text-ceu">
            <Icon name={nota.icone} fill className="text-corpo" />
            {nota.texto}
          </span>
        )}
      </span>
    </button>
  )
}
