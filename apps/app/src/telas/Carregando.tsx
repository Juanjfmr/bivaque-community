import { Esqueleto } from "@/src/ds"

export function Carregando() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6">
      <Esqueleto variante="titulo" className="mb-4" />
      <Esqueleto variante="cartao" />
    </div>
  )
}
