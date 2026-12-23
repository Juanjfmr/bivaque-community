import type { ChangeEventHandler } from "react"
import { cn } from "../cn"
import { useLigacaoDoCampo } from "./Campo"

export function CampoArquivo({
  accept,
  disabled,
  arquivo,
  onChange,
}: {
  accept?: string
  disabled?: boolean
  arquivo?: File | undefined
  onChange: ChangeEventHandler<HTMLInputElement>
}) {
  const ligacao = useLigacaoDoCampo({})
  return (
    <div className="grid min-w-0 gap-2">
      <div className="relative flex min-h-12 w-fit items-center rounded-medio border border-contorno bg-card px-4 font-semibold text-primary has-[:disabled]:opacity-50 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-ring">
        <span>Escolher arquivo</span>
        <input
          {...ligacao}
          type="file"
          accept={accept}
          disabled={disabled}
          onChange={onChange}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
      </div>
      <span
        className={cn(
          "min-h-6 min-w-0 wrap-anywhere text-corpo-p",
          arquivo ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {arquivo?.name ?? "Nenhum arquivo escolhido"}
      </span>
    </div>
  )
}
