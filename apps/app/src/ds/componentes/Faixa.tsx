import type { ReactNode } from "react"
import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"

/** Faixa de aviso dentro da tela (visitante, sem internet). Sempre ícone e texto. */
export function Faixa({
  icone,
  children,
  tom = "neutro",
  acao,
}: {
  icone: NomeIcone
  children: ReactNode
  tom?: "neutro" | "ceu" | "perigo"
  acao?: ReactNode
}) {
  return (
    <div
      className={cn(
        "mx-4 flex flex-wrap items-center gap-3 rounded-grande px-4 py-3 text-corpo-p",
        tom === "ceu" && "bg-ceu/40 text-foreground",
        tom === "perigo" && "bg-destructive/10 text-foreground",
        tom === "neutro" && "bg-card text-muted-foreground",
      )}
      role={acao ? undefined : "status"}
    >
      <Icon
        name={icone}
        className={cn(
          "text-subtitulo",
          tom === "ceu" && "text-aviso",
          tom === "perigo" && "text-fechado",
        )}
      />
      <span className="min-w-0 flex-[1_1_6rem] wrap-break-word">{children}</span>
      {acao && <span className="ml-auto">{acao}</span>}
    </div>
  )
}
