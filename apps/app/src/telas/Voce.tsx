import { useSessao } from "@/src/sessao/useSessao"

const SITUACAO: Readonly<Record<0 | 1 | 2, string>> = {
  0: "Conta criada.",
  1: "Primeiro acesso, com CPF.",
  2: "Conta confirmada.",
}

export function Voce() {
  const sessao = useSessao()
  const nivel = sessao.data?.estado === "conta" ? sessao.data.nivel : null
  return (
    <section aria-labelledby="titulo-voce" className="grid gap-3">
      <h1 id="titulo-voce" className="disp text-titulo-1">
        Você
      </h1>
      <p className="text-corpo text-muted-foreground">
        {nivel === null ? "Sua conta no Bivaque." : SITUACAO[nivel]}
      </p>
    </section>
  )
}
