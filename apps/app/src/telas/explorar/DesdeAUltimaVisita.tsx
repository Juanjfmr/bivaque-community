import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { lerNovidades } from "@/lib/dados/novidades"
import { rotuloDoPreco } from "@/src/desapegos/anuncio"
import { FotoDesapego, Icon, type Novidade, Novidades } from "@/src/ds"
import { dispensarNovidades, marcarLida, registrarVisita } from "@/src/inicio/visita"
import { escopoDaConta } from "@/src/sessao/cache"
import { useIrPara } from "./navegacao"

const ROTULO_DA_RESPOSTA = {
  minha: "Responderam a sua pergunta",
  seguida: "Resposta que você acompanha",
  cidade: "Nova resposta",
} as const

/** O que mudou para esta família. Sem visita anterior, sem novidade ou sem leitura, não aparece. */
export default function DesdeAUltimaVisita() {
  const escopo = escopoDaConta()
  const ir = useIrPara()
  const [visita, setVisita] = useState(() => registrarVisita(escopo))
  const { desde } = visita
  const { data } = useQuery({
    queryKey: ["inicio-novidades", escopo, desde],
    queryFn: ({ signal }) => lerNovidades(desde ?? Date.now(), { signal }),
    enabled: desde !== null,
    retry: false,
    staleTime: 5 * 60_000,
  })
  if (desde === null || data === undefined) return null

  const itens: Novidade[] = []
  const { pergunta, desapego } = data
  const abrir = (id: string, seguir: () => void) => () => {
    setVisita(marcarLida(escopo, visita, id))
    seguir()
  }
  if (pergunta !== null) {
    const id = `resposta-${pergunta.resposta}`
    itens.push({
      id,
      visual: <Icon name="forum" fill className="text-titulo-1 text-primary" />,
      rotulo: ROTULO_DA_RESPOSTA[pergunta.motivo],
      titulo: pergunta.titulo,
      detalhe: pergunta.autor,
      onAbrir: abrir(id, () => ir("pergunta", { id: pergunta.id })),
    })
  }
  if (desapego !== null) {
    const id = `desapego-${desapego.id}`
    itens.push({
      id,
      visual: <FotoDesapego fotos={desapego.foto === null ? [] : [desapego.foto]} />,
      rotulo: desapego.perto ? "Desapego perto de você" : "Desapego novo",
      titulo: desapego.titulo,
      detalhe: [rotuloDoPreco(desapego.precoCentavos), desapego.bairro].filter(Boolean).join(", "),
      onAbrir: abrir(id, () => ir("anuncio", { id: desapego.id })),
    })
  }
  const novas = itens.filter((item) => !visita.lidas.includes(item.id))
  if (novas.length === 0) return null
  return <Novidades itens={novas} onFechar={() => setVisita(dispensarNovidades(escopo))} />
}
