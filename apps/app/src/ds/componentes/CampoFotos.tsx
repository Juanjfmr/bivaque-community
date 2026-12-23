import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { reduzirFoto } from "../foto"
import { BotaoIcone } from "./BotaoIcone"
import { ErroDoCampo } from "./Campo"
import { Icon } from "./Icon"

/** Prepara as fotos e libera o formulário mesmo que o campo tenha saído da tela no meio. */
export async function prepararFotos(
  arquivos: File[],
  setOcupado: (v: boolean) => void,
  reduzir: (a: File) => Promise<string> = reduzirFoto,
) {
  const novas: string[] = []
  let falhou = ""
  setOcupado(true)
  try {
    for (const a of arquivos) {
      try {
        novas.push(await reduzir(a))
      } catch (err) {
        falhou = err instanceof Error ? err.message : "Essa foto não abriu. Tente outra."
      }
    }
  } finally {
    setOcupado(false)
  }
  return { novas, falhou }
}

/** Várias fotos de uma vez. A primeira é a capa; tocar em outra troca a capa. */
export function CampoFotos({
  fotos,
  onChange,
  max = 5,
  ocupado,
  setOcupado,
  rotuloAdicionar = "Colocar fotos",
}: {
  fotos: string[]
  onChange: (f: string[]) => void
  max?: number
  ocupado: boolean
  setOcupado: (v: boolean) => void
  rotuloAdicionar?: string
}) {
  const [erro, setErro] = useState("")
  const campo = useRef<HTMLInputElement>(null)
  const atual = useRef({ fotos, onChange })
  useLayoutEffect(() => {
    atual.current = { fotos, onChange }
  })
  const montado = useRef(true)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])
  const incluir = async (arquivos: File[]) => {
    const cabem = max - fotos.length
    setErro("")
    const { novas, falhou } = await prepararFotos(arquivos.slice(0, cabem), setOcupado)
    if (!montado.current) return
    if (novas.length) {
      atual.current.onChange([...new Set([...atual.current.fotos, ...novas])].slice(0, max))
    }
    setErro(falhou || (arquivos.length > cabem ? `Cabem ${max} fotos. Ficaram as primeiras.` : ""))
  }
  const [capa, ...outras] = fotos
  return (
    <div className="grid gap-2">
      <input
        ref={campo}
        hidden
        multiple
        type="file"
        accept="image/*"
        aria-label="Escolher fotos"
        onChange={(ev) => {
          const a = [...(ev.target.files ?? [])]
          ev.target.value = ""
          if (a.length) void incluir(a)
        }}
      />
      {capa === undefined ? (
        <button
          type="button"
          disabled={ocupado}
          onClick={() => campo.current?.click()}
          className="toque flex min-h-36 w-full flex-col items-center justify-center gap-1 rounded-folha px-4 py-3 text-center bg-secondary text-secondary-foreground disabled:opacity-60"
        >
          <Icon name="add_a_photo" className="text-titulo-2" />
          <b className="text-corpo font-semibold">{ocupado ? "Preparando…" : rotuloAdicionar}</b>
          <span className="text-corpo-p">Até {max}. A primeira é a que as famílias veem antes</span>
        </button>
      ) : (
        <>
          <div className="relative overflow-hidden rounded-folha bg-card">
            <img
              src={capa}
              alt="Foto de capa"
              decoding="async"
              className="aspect-4/3 w-full object-cover"
            />
            <span className="absolute bottom-3 left-3 rounded-pilula bg-background px-3 py-1 text-corpo-p font-semibold">
              Capa
            </span>
            <BotaoIcone
              variante="vidro"
              icone="delete"
              rotulo="Remover foto 1"
              disabled={ocupado}
              className="absolute right-3 bottom-3"
              onClick={() => onChange(outras)}
            />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {outras.map((f, i) => (
              <div key={f} className="relative">
                <button
                  type="button"
                  disabled={ocupado}
                  aria-label={`Usar a foto ${i + 2} na capa`}
                  onClick={() => onChange([f, ...fotos.filter((x) => x !== f)])}
                  className="toque block aspect-square w-full overflow-hidden rounded-grande bg-card"
                >
                  <img src={f} alt="" decoding="async" className="size-full object-cover" />
                </button>
                <BotaoIcone
                  variante="vidro"
                  tamanho="p"
                  icone="close"
                  rotulo={`Remover foto ${i + 2}`}
                  disabled={ocupado}
                  className="absolute -top-2 -right-2 drop-shadow-[0_1px_2px_var(--bv-sombra)]"
                  onClick={() => onChange(fotos.filter((x) => x !== f))}
                />
              </div>
            ))}
            {fotos.length < max && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => campo.current?.click()}
                className="toque flex aspect-square flex-col items-center justify-center gap-0.5 rounded-grande bg-secondary text-rotulo font-semibold text-secondary-foreground"
              >
                <Icon name="add_a_photo" />
                {ocupado ? "Um instante" : "Mais fotos"}
              </button>
            )}
          </div>
          {fotos.length > 1 && (
            <p className="text-corpo-p text-muted-foreground">
              Toque em uma foto para ela virar a capa.
            </p>
          )}
        </>
      )}
      <ErroDoCampo>{erro}</ErroDoCampo>
    </div>
  )
}
