import type { ReactNode } from "react"
import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"
import { Ilustracao, type NomeIlustracao } from "./Ilustracao"

/** Cartão grande verde da Vizinhança e da Minha Mudança. Sem `onClick` é um bloco (e pode ter `acoes`). */
export function CartaoDestaque({
  sobretitulo,
  icone,
  titulo,
  descricao,
  ilustracao,
  acoes,
  rodape,
  children,
  onClick,
  variante = "vizinhanca",
  className,
}: {
  sobretitulo: ReactNode
  icone: NomeIcone
  titulo: ReactNode
  descricao?: ReactNode
  ilustracao?: NomeIlustracao
  acoes?: ReactNode
  rodape?: ReactNode
  children?: ReactNode
  onClick?: () => void
  variante?: "vizinhanca" | "mudanca"
  className?: string
}) {
  const classe = cn(
    "relative block w-full overflow-hidden rounded-folha bg-primary p-5 text-left text-primary-foreground",
    onClick && "toque",
  )
  const miolo = (
    <>
      <span className="flex items-center gap-2 text-rotulo tracking-wide uppercase opacity-80">
        <Icon name={icone} className="text-corpo" />
        {sobretitulo}
      </span>
      {titulo && (
        <span className={cn("disp mt-1 block text-titulo-2", ilustracao && "pr-20")}>{titulo}</span>
      )}
      {descricao && <span className="block max-w-[72%] text-corpo-p opacity-85">{descricao}</span>}
      {ilustracao && (
        <span className="absolute top-5 right-5 size-16 rotate-6 overflow-hidden rounded-folha">
          <Ilustracao id={ilustracao} className="size-full" />
        </span>
      )}
      {children}
      {acoes && <span className="mt-4 flex flex-wrap gap-2">{acoes}</span>}
      {rodape}
    </>
  )
  return (
    <div className={cn(variante === "vizinhanca" && "px-4 pt-5", className)}>
      <div className="mov starting:translate-y-3 starting:opacity-0">
        {onClick ? (
          <button type="button" onClick={onClick} className={classe}>
            {miolo}
          </button>
        ) : (
          <div className={classe}>{miolo}</div>
        )}
      </div>
    </div>
  )
}
