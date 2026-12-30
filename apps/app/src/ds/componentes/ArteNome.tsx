import { cn } from "../cn"
import type { NomeForma } from "../formas"
import { Forma } from "./Forma"
import { Icon, type NomeIcone } from "./Icon"

const SEM_PESO = new Set("da de do das dos e o a os as em na no la".split(" "))

/** Duas letras do nome, sem contar os conectivos: "Banho e Tosa" vira "BT". */
export function iniciaisDoNegocio(nome: string): string {
  const partes = nome
    .replace(/\(.*?\)/g, " ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((parte) => parte !== "" && !SEM_PESO.has(parte.toLowerCase()))
  const primeira = partes[0] ?? ""
  return ((primeira[0] ?? "") + (partes[1]?.[0] ?? primeira[1] ?? "")).toUpperCase()
}

const TONS = 8

/** Número estável por negócio: a mesma cor e o mesmo giro em todas as telas. */
function sementeDe(id: string): number {
  return [...id].reduce((soma, letra) => (soma * 31 + letra.charCodeAt(0)) >>> 0, 7)
}

/** O par de cores do negócio (fundo e letra), o mesmo em todas as telas. */
export function coresDoNome(id: string): { backgroundColor: string; color: string } {
  const tom = (sementeDe(id) % TONS) + 1
  return { backgroundColor: `var(--bv-nome-${tom})`, color: `var(--bv-sobre-nome-${tom})` }
}

/** Negócio sem foto: as iniciais dele sobre a forma da categoria, sempre na mesma cor. */
export function ArteNome({
  id,
  nome,
  forma = "biscoito12",
  icone,
  mini = false,
  cartaz = false,
  className,
}: {
  id: string
  nome: string
  forma?: NomeForma | undefined
  icone?: NomeIcone | undefined
  /** até 64 px: só as iniciais, no centro */
  mini?: boolean
  /** abertura da página do negócio: iniciais enormes sobre a forma */
  cartaz?: boolean
  className?: string
}) {
  const semente = sementeDe(id)
  if (cartaz) {
    return (
      <span
        aria-hidden="true"
        className={cn("relative isolate block size-full overflow-hidden", className)}
        style={coresDoNome(id)}
      >
        <Forma
          nome={forma}
          className="absolute -top-[18%] -right-[22%] aspect-square w-[92%] opacity-16"
        />
        <b className="disp absolute top-[15%] left-3 text-[calc(184px-3rem)] leading-none font-extrabold tracking-tighter">
          {iniciaisDoNegocio(nome)}
        </b>
        {icone && <Icon name={icone} className="absolute top-[34%] right-8 text-titulo-1" />}
      </span>
    )
  }
  return (
    <span
      aria-hidden="true"
      className={cn("relative isolate block size-full overflow-hidden", className)}
      style={coresDoNome(id)}
    >
      <span
        className="absolute inset-0"
        style={{ transform: `rotate(${((semente >> 4) % 40) - 20}deg)` }}
      >
        <Forma nome={forma} className="absolute -top-[22%] -right-[30%] size-[112%] opacity-16" />
      </span>
      <b
        className={cn(
          "disp absolute leading-none font-extrabold",
          mini ? "inset-0 grid place-items-center text-titulo-2" : "top-3 left-3 text-display",
        )}
      >
        {iniciaisDoNegocio(nome)}
      </b>
      {!mini && icone && <Icon name={icone} className="absolute right-3 bottom-3" />}
    </span>
  )
}
