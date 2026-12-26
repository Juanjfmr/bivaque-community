import { useNavigate } from "@tanstack/react-router"
import type { AnuncioDaLista } from "@/lib/dados/mercado"
import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { rotuloDoPreco } from "@/src/desapegos/anuncio"
import { useAlternarSalvoDoAnuncio } from "@/src/desapegos/useSalvar"
import { ArteNome, CartaoSalvo, FotoDesapego } from "@/src/ds"
import { formaDaCategoria, iconeDaCategoria } from "@/src/inicio/categorias"
import { useAlternarSalvo } from "@/src/negocios/useSalvar"

export function CartaoDoDesapegoSalvo({ anuncio }: { anuncio: AnuncioDaLista }) {
  const navegar = useNavigate()
  const alternar = useAlternarSalvoDoAnuncio()
  return (
    <CartaoSalvo
      imagem={<FotoDesapego fotos={anuncio.foto === null ? [] : [anuncio.foto]} />}
      titulo={anuncio.titulo}
      detalhe={[rotuloDoPreco(anuncio.precoCents), anuncio.bairro].filter(Boolean).join(", ")}
      icone="favorite"
      onAbrir={() => {
        const caminho = caminhoComParametros("anuncio", { id: anuncio.id })
        if (caminho !== null) void navegar({ href: caminho })
      }}
      onTirar={() => alternar(anuncio.id, true)}
    />
  )
}

export function CartaoDoNegocioSalvo({ negocio }: { negocio: ResumoDoNegocio }) {
  const navegar = useNavigate()
  const alternar = useAlternarSalvo()
  return (
    <CartaoSalvo
      imagem={
        negocio.foto !== undefined ? (
          <img
            src={negocio.foto}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <ArteNome
            id={negocio.id}
            nome={negocio.nome}
            forma={formaDaCategoria(negocio.categoria)}
            icone={iconeDaCategoria(negocio.categoria)}
          />
        )
      }
      titulo={negocio.nome}
      detalhe={negocio.categoriaNome}
      icone="bookmark"
      onAbrir={() => {
        const caminho = caminhoComParametros("negocio", { id: negocio.id })
        if (caminho !== null) void navegar({ href: caminho })
      }}
      onTirar={() => alternar(negocio.id, true)}
    />
  )
}
