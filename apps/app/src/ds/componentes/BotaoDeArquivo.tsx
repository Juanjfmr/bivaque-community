import { type ReactNode, useRef } from "react"
import { Botao } from "./Botao"

/** Botão de texto que abre a escolha de um arquivo e o entrega na hora. */
export function BotaoDeArquivo({
  accept,
  rotulo,
  children,
  aoEscolher,
}: {
  accept: string
  /** nome do campo de arquivo para tecnologia assistiva */
  rotulo: string
  children: ReactNode
  aoEscolher: (arquivo: File) => void
}) {
  const campo = useRef<HTMLInputElement>(null)
  return (
    <>
      <Botao type="button" variante="texto" onClick={() => campo.current?.click()}>
        {children}
      </Botao>
      <input
        ref={campo}
        hidden
        type="file"
        aria-label={rotulo}
        accept={accept}
        onChange={(evento) => {
          const arquivo = evento.target.files?.[0]
          evento.target.value = ""
          if (arquivo !== undefined) aoEscolher(arquivo)
        }}
      />
    </>
  )
}
