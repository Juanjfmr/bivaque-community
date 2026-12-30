import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { cn } from "../cn"
import { reduzirFoto } from "../foto"
import { BotaoIcone } from "./BotaoIcone"
import { ErroDoCampo } from "./Campo"
import { Icon } from "./Icon"

/** Lê e reduz a foto antes de guardar. */
export const lerFoto = (arquivo: File) => reduzirFoto(arquivo, 720)

const AREA =
  "toque flex w-full flex-col items-center justify-center gap-1 rounded-folha px-4 py-3 text-center bg-secondary text-secondary-foreground disabled:opacity-60"

/** Uma foto: prévia, trocar, remover e erro. */
export function CampoFoto({
  foto,
  onChange,
  ocupado,
  setOcupado,
  rotuloAdicionar = "Adicionar foto (opcional)",
  rotuloPrevia = "Prévia da foto",
  grande = false,
}: {
  foto?: string
  onChange: (foto?: string) => void
  ocupado: boolean
  setOcupado: (v: boolean) => void
  rotuloAdicionar?: string
  rotuloPrevia?: string
  /** a foto é o centro do formulário: área larga, com trocar e tirar por cima */
  grande?: boolean
}) {
  const [erro, setErro] = useState("")
  const campo = useRef<HTMLInputElement>(null)
  const atual = useRef(onChange)
  useLayoutEffect(() => {
    atual.current = onChange
  })
  const montado = useRef(true)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])
  const abrir = () => campo.current?.click()
  const remover = (
    <BotaoIcone
      variante="vidro"
      icone="close"
      rotulo="Remover foto"
      disabled={ocupado}
      onClick={() => {
        setErro("")
        onChange()
      }}
    />
  )
  return (
    <div className="grid gap-2">
      <input
        ref={campo}
        hidden
        type="file"
        accept="image/*"
        onChange={async (ev) => {
          const arquivo = ev.target.files?.[0]
          ev.target.value = ""
          if (!arquivo) return
          setErro("")
          setOcupado(true)
          try {
            const url = await lerFoto(arquivo)
            if (montado.current) atual.current(url)
          } catch (err) {
            setErro(
              err instanceof Error ? err.message : "Não conseguimos abrir sua foto. Tente outra.",
            )
          } finally {
            setOcupado(false)
          }
        }}
      />
      {!foto ? (
        <button
          type="button"
          disabled={ocupado}
          onClick={abrir}
          className={cn(AREA, grande ? "min-h-28" : "min-h-36")}
        >
          <Icon name="add_a_photo" className="text-titulo-2" />
          <b className="text-corpo font-semibold">
            {ocupado ? "Preparando foto…" : rotuloAdicionar}
          </b>
          {grande && <span className="text-corpo-p">É o que as famílias veem primeiro</span>}
        </button>
      ) : grande ? (
        <div className="relative overflow-hidden rounded-folha bg-card">
          <img
            src={foto}
            alt={rotuloPrevia}
            decoding="async"
            className="aspect-4/3 w-full object-cover"
          />
          <div className="absolute right-3 bottom-3 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={ocupado}
              onClick={abrir}
              className="toque flex min-h-12 items-center gap-2 rounded-pilula bg-background px-4 text-corpo-p font-semibold text-foreground"
            >
              <Icon name="add_a_photo" />
              {ocupado ? "Preparando…" : "Trocar"}
            </button>
            {remover}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-medio bg-card p-2">
          <img
            src={foto}
            alt={rotuloPrevia}
            decoding="async"
            className="size-20 rounded-medio object-cover"
          />
          <button
            type="button"
            disabled={ocupado}
            onClick={abrir}
            className="toque min-h-12 flex-1 font-semibold text-primary"
          >
            Trocar foto
          </button>
          {remover}
        </div>
      )}
      <ErroDoCampo>{erro}</ErroDoCampo>
    </div>
  )
}
