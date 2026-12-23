import type { MouseEvent, ReactNode } from "react"
import { BotaoIcone } from "./BotaoIcone"
import type { NomeIcone } from "./Icon"

/** Item guardado (negócio ou desapego), com a imagem dele e o botão de tirar. */
export function CartaoSalvo({
  imagem,
  titulo,
  detalhe,
  icone,
  onAbrir,
  onTirar,
}: {
  imagem: ReactNode
  titulo: string
  detalhe: string
  icone: NomeIcone
  onAbrir: (ev: MouseEvent<HTMLButtonElement>) => void
  onTirar: () => void
}) {
  return (
    <div className="relative w-[min(9.75rem,calc(100vw-4rem))]">
      <button
        type="button"
        onClick={onAbrir}
        className="toque block w-full rounded-folha text-left"
      >
        <span className="block aspect-square w-full overflow-hidden rounded-folha bg-muted">
          {imagem}
        </span>
        <b className="mt-2 text-corpo leading-5 font-semibold wrap-break-word">{titulo}</b>
        <span className="mt-0.5 block wrap-break-word text-corpo-p text-muted-foreground">
          {detalhe}
        </span>
      </button>
      <BotaoIcone
        variante="sobreFoto"
        icone={icone}
        preenchido
        rotulo="Remover dos salvos"
        onClick={onTirar}
        className="absolute top-1.5 right-1.5"
      />
    </div>
  )
}
