import { cn } from "../cn"
import cedo from "../imagens/rua-cedo.webp"
import dia from "../imagens/rua-dia.webp"
import noite from "../imagens/rua-noite.webp"

export type LuzRua = "cedo" | "dia" | "noite"

/** Luz da rua pela hora do aparelho: dourada no começo e no fim do dia. */
export function luzDaHora(d = new Date()): LuzRua {
  const h = d.getHours() + d.getMinutes() / 60
  if (h < 5 || h >= 18.5) return "noite"
  return h < 7 || h >= 17 ? "cedo" : "dia"
}

const FOTOS: Record<LuzRua, string> = { cedo, dia, noite }

/** Pétalas do ipê: [esquerda %, topo px, atraso s, duração s]. */
const PETALAS = [
  { x: 72, y: 214, atraso: 0, dura: 7 },
  { x: 80, y: 196, atraso: 2.4, dura: 8.5 },
  { x: 87, y: 222, atraso: 4.1, dura: 7.5 },
  { x: 76, y: 236, atraso: 5.6, dura: 9 },
  { x: 91, y: 206, atraso: 1.3, dura: 10 },
] as const

/**
 * Cena decorativa da rua sob a luz da hora do aparelho. Puramente ilustrativa
 * (leitor de tela a ignora), só a foto da luz atual é carregada e as pétalas
 * ficam paradas com `prefers-reduced-motion`.
 */
export function CenaRua({
  luz = luzDaHora(),
  viva = true,
  className,
}: {
  luz?: LuzRua
  viva?: boolean
  className?: string
}) {
  return (
    <div
      className={cn("relative overflow-hidden bg-cena", className)}
      aria-hidden="true"
      data-luz={luz}
    >
      <img
        src={FOTOS[luz]}
        alt=""
        draggable={false}
        className="absolute inset-0 size-full object-cover object-[60%_72%]"
      />
      {luz !== "dia" && (
        <span className="absolute inset-x-0 top-0 h-56 bg-linear-to-b from-cena/75 via-cena/45 to-transparent" />
      )}
      {viva &&
        PETALAS.map((p) => (
          <span
            key={`${p.x}-${p.y}`}
            className="bv-petala absolute h-1 w-1.5 rounded-pilula bg-ipe"
            style={{
              left: `${p.x}%`,
              top: p.y,
              animationDelay: `${p.atraso}s`,
              animationDuration: `${p.dura}s`,
            }}
          />
        ))}
    </div>
  )
}
