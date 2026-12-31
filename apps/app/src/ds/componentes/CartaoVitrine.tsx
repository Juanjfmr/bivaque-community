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
  nota?: { icone: NomeIcone; texto: string } | undefined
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
        "toque relative flex max-w-[calc(100vw-2rem)] flex-none flex-col justify-end overflow-hidden rounded-folha bg-noite text-left text-noite-foreground",
        baixo
          ? "min-h-52 w-[min(10.75rem,calc(100vw-2rem))]"
          : "min-h-73 w-[min(14.75rem,calc(100vw-2rem))]",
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
      <span className="relative block w-full bg-linear-to-t from-noite via-noite/90 via-65% to-transparent px-4 pt-16 pb-4">
        <b
          className={cn("disp text-subtitulo wrap-break-word", baixo && "line-clamp-2 leading-5.5")}
        >
          {nome}
        </b>
        <span className="mt-0.5 block wrap-break-word text-corpo-p opacity-90">{detalhe}</span>
        {nota && (
          <span className="mt-1 flex items-center gap-1 text-rotulo text-ceu">
            <Icon name={nota.icone} fill className="text-corpo" />
            {nota.texto}
          </span>
        )}
      </span>
    </button>
  )
}
