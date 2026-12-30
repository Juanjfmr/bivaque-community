import type { DestaqueDaPergunta } from "@/lib/dados/perguntas"
import { ArteNome, Miniatura } from "@/src/ds"
import { formaDaCategoria } from "@/src/inicio/categorias"

/** O negócio que a resposta indica, em miniatura: a foto ou as iniciais. */
export function RostoDoNegocio({
  negocio,
}: {
  negocio: NonNullable<DestaqueDaPergunta["negocio"]>
}) {
  return (
    <Miniatura
      tamanho={64}
      negocio={{
        nome: negocio.nome,
        tipo: negocio.categoria,
        ...(negocio.foto === null
          ? {}
          : { fotos: [{ tipo: "foto", src: negocio.foto, largura: 64, altura: 64 }] }),
      }}
      semFoto={
        <ArteNome
          id={negocio.id}
          nome={negocio.nome}
          forma={formaDaCategoria(negocio.categoria)}
          mini
        />
      }
    />
  )
}
