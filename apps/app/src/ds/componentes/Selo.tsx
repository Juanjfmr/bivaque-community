import { cn } from "../cn"
import { caminhoForma } from "../formas"
import { Icon, type NomeIcone } from "./Icon"

const B_CORPO =
  "M23 5H54C73 5 84 15 84 31C84 42 78 49 67 53C81 57 89 67 89 80C89 91 79 95 63 95H23L14 86V59H36V44H14V14L23 5Z M36 20V40H54C63 40 68 36 68 30C68 24 63 20 54 20H36Z M36 61V80H63C71 80 76 77 76 71C76 65 71 61 63 61H36Z"

/** Selo do Bivaque: B branco com a soleira em Céu. Na forma "sol", é o carimbo de indicação. */
export function SeloB({
  className,
  forma = "circulo",
}: {
  className?: string
  forma?: "circulo" | "sol"
}) {
  const sol = forma === "sol"
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      {sol ? (
        <path d={caminhoForma("sol")} className="fill-primary" />
      ) : (
        <circle cx="50" cy="50" r="50" className="fill-primary" />
      )}
      <g transform={sol ? "translate(24.25 25) scale(.5)" : "translate(22 21) scale(.58)"}>
        <path className="fill-white" fillRule="evenodd" d={B_CORPO} />
        <path className="fill-ceu" d="M36 44H48V59H36V44Z" />
      </g>
    </svg>
  )
}

export type TipoSelo = "verificado" | "dono" | "vila"

const SELOS: Record<TipoSelo, { icone: NomeIcone; texto: string; classe: string }> = {
  verificado: {
    icone: "verified",
    texto: "Verificado",
    classe: "bg-secondary text-secondary-foreground",
  },
  dono: {
    icone: "verified",
    texto: "Dono verificado",
    classe: "bg-primary text-primary-foreground",
  },
  vila: { icone: "holiday_village", texto: "Vila", classe: "bg-ceu text-ceu-foreground" },
}

/** Selo de estado: verificado, dono verificado e Vila. */
export function Selo({
  tipo,
  rotulo,
  className,
}: {
  tipo: TipoSelo
  rotulo?: string
  className?: string
}) {
  const s = SELOS[tipo]
  return (
    <span
      className={cn(
        "inline-flex min-h-6 max-w-full items-center gap-1 rounded-pilula px-2 text-legenda font-semibold",
        s.classe,
        className,
      )}
    >
      <Icon name={s.icone} fill className="text-corpo-p" />
      {rotulo || s.texto}
    </span>
  )
}
