import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { abrirAnunciar } from "@/src/desapegos/navegacao"
import { FaixaMomento } from "@/src/ds"
import { epocaDe } from "@/src/inicio/epoca"
import { escopoDaConta } from "@/src/sessao/cache"
import { dispensar, foiDispensado } from "@/src/voce/dispensados"

/** O assunto da época do ano. Fora das datas, ou depois de tirada, não aparece. */
export default function FaixaDaEpoca({
  chegando,
  perguntar,
}: {
  /** Quem já tem a própria mudança em curso não vê a de todo mundo. */
  chegando: boolean
  perguntar: (titulo: string) => void
}) {
  const navegar = useNavigate()
  const escopo = escopoDaConta()
  const [epoca] = useState(() => epocaDe())
  const [tirada, setTirada] = useState(() => epoca !== null && foiDispensado(escopo, epoca.chave))
  if (epoca === null || tirada || (chegando && epoca.id === "mudanca")) return null
  return (
    <FaixaMomento
      titulo={epoca.titulo}
      texto={epoca.texto}
      servicos={epoca.servicos.map(({ destino, ...servico }) => ({
        ...servico,
        onAbrir: () => void navegar({ href: destino }),
      }))}
      onPerguntar={() => perguntar(epoca.pergunta)}
      onDesapegar={epoca.desapego ? () => void abrirAnunciar({ navegar, origem: "/" }) : undefined}
      onFechar={() => {
        dispensar(escopo, epoca.chave)
        setTirada(true)
      }}
    />
  )
}
