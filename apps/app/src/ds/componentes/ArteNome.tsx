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

/** Negócio sem foto: as iniciais dele sobre a forma da categoria, sempre na mesma cor. */
export function ArteNome({
  id,
  nome,
  forma = "biscoito12",
  icone,
  mini = false,
  className,
}: {
  id: string
  nome: string
  forma?: NomeForma | undefined
  icone?: NomeIcone | undefined
  /** até 64 px: só as iniciais, no centro */
  mini?: boolean
  className?: string
}) {
  const semente = sementeDe(id)
  const tom = (semente % TONS) + 1
  return (
    <span
      aria-hidden="true"
      className={cn("relative isolate block size-full overflow-hidden", className)}
      style={{ backgroundColor: `var(--bv-nome-${tom})`, color: `var(--bv-sobre-nome-${tom})` }}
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
