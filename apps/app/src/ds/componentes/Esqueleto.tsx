import { cn } from "../cn"

const BARRA = "block animate-pulse rounded-pilula bg-lona"

/** Esqueleto com a forma real do conteúdo: nunca um spinner no meio da tela. */
export function Esqueleto({
  variante = "texto",
  className,
}: {
  variante?: "linha" | "cartao" | "texto" | "titulo" | "foto"
  className?: string
}) {
  if (variante === "linha") {
    return (
      <div className={cn("flex gap-3.5 py-4", className)} aria-hidden="true">
        <span className="size-22 flex-none animate-pulse rounded-grande bg-lona" />
        <span className="flex-1 pt-1">
          <i className={cn(BARRA, "mb-2.5 h-3.5 w-[62%]")} />
          <i className={cn(BARRA, "mb-2.5 h-3.5 w-[84%]")} />
          <i className={cn(BARRA, "h-3.5 w-[46%]")} />
        </span>
      </div>
    )
  }
  if (variante === "cartao") {
    return (
      <div
        className={cn("rounded-folha bg-card p-4", className)}
        role="status"
        aria-label="Carregando"
      >
        <span className={cn(BARRA, "mb-3 h-3.5 w-1/3")} />
        <span className={cn(BARRA, "mb-2 h-4 w-11/12")} />
        <span className={cn(BARRA, "h-4 w-2/3")} />
      </div>
    )
  }
  const classe = { texto: "h-3.5 w-full", titulo: "h-6 w-1/2", foto: "h-32 w-full" }[variante]
  return (
    <span
      className={cn("block animate-pulse rounded-medio bg-lona", classe, className)}
      aria-hidden="true"
    />
  )
}

export function LinhaEsqueleto() {
  return <Esqueleto variante="linha" />
}
