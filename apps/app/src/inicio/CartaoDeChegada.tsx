"use client"

import { Botao } from "@/components/bivaque/botao"
import { Icone } from "@/components/bivaque/icone"
import { useNavegacao } from "@/lib/navegacao/react"

/**
 * "Chegou agora em <cidade>?" (V1-002). Aparece só com chegada declarada recente
 * (a regra mora no servidor) e leva ao Guia, que é da cidade do perfil. Não
 * promete um roteiro com nome que o Guia não tem: é o guia de chegada que já existe.
 */
export function CartaoDeChegada({ cidade }: { cidade: string }) {
  const navegacao = useNavegacao()
  return (
    <section
      aria-labelledby="cartao-de-chegada"
      data-home="chegada"
      className="flex items-start gap-3 rounded-2xl bg-(--surface-lowest) px-4 py-3 shadow-[0_6px_18px_var(--shadow-soft)] ring-1 ring-(--outline-variant)"
    >
      <span
        aria-hidden="true"
        className="mt-0.5 grid size-11 shrink-0 place-items-center rounded-xl bg-(--bv-forest-deep) text-(--grafite-texto)"
      >
        <Icone nome="flight_land" className="size-6" />
      </span>
      <div className="grid min-w-0 grow gap-2">
        <h2 id="cartao-de-chegada" className="text-[15px] font-semibold">
          Chegou agora em {cidade}?
        </h2>
        <p className="text-sm text-(--on-surface-variant)">
          Moradia, mudança, escola e serviços num roteiro só.
        </p>
        <Botao
          tom="tonal"
          icone="map"
          onClick={() => void navegacao.irPara("guia")}
          className="justify-self-start"
        >
          Abrir o guia de chegada
        </Botao>
      </div>
    </section>
  )
}
