import { useNavigate } from "@tanstack/react-router"
import { useEffect } from "react"
import { Esqueleto } from "@/src/ds"

/** Troca o endereço sem piscar a tela de destino (ex.: passo certo da entrada). */
export function Redirecionar({ href }: { href: string }) {
  const navegar = useNavigate()
  useEffect(() => {
    void navegar({ href, replace: true })
  }, [href, navegar])
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6">
      <Esqueleto variante="cartao" />
    </div>
  )
}
