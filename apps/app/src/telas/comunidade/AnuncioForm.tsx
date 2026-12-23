import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router"
import { type ReactNode, useState } from "react"
import type { AnuncioDetalhado } from "@/lib/dados/mercado"
import { useAnuncio } from "@/src/desapegos/consulta"
import { mensagemDaFalha, telaDaLeitura } from "@/src/desapegos/estado"
import { camposDoAnuncio } from "@/src/desapegos/formulario"
import { caminhoDoAnuncio, LISTA_DE_DESAPEGOS, voltarDaTela } from "@/src/desapegos/navegacao"
import { camposDaEdicao, lerRascunhoDoDesapego, rascunhoVazio } from "@/src/desapegos/rascunho"
import { Esqueleto, Estado, TEXTOS } from "@/src/ds"
import { escopoDaConta } from "@/src/sessao/cache"
import { SemConexao } from "./Estados"
import { FormularioDeDesapego } from "./FormularioDeDesapego"

function FormularioNovo() {
  const escopo = escopoDaConta()
  const [rascunho] = useState(() => lerRascunhoDoDesapego(escopo) ?? rascunhoVazio())
  return (
    <FormularioDeDesapego modo="novo" inicial={rascunho.campos} chaveInicial={rascunho.chave} />
  )
}

function FormularioDeEdicao({ anuncio }: { anuncio: AnuncioDetalhado }) {
  const escopo = escopoDaConta()
  const [originais] = useState(() => camposDoAnuncio(anuncio))
  const [inicial] = useState(() =>
    camposDaEdicao(originais, lerRascunhoDoDesapego(escopo, anuncio.id)),
  )
  const fotoOriginal = anuncio.fotos[0] ?? anuncio.foto
  return (
    <FormularioDeDesapego
      modo="edicao"
      id={anuncio.id}
      inicial={inicial}
      originais={originais}
      fotoOriginal={fotoOriginal}
    />
  )
}

/** Publicar um desapego (`/anunciar`). */
export function Anunciar() {
  return <FormularioNovo />
}

/** Editar o próprio desapego (`/anuncio/$id/editar`). */
export function EditarAnuncio() {
  const parametros = useParams({ strict: false }) as { id?: string }
  const id = typeof parametros.id === "string" ? parametros.id : ""
  const localizacao = useLocation()
  const navegar = useNavigate()
  const router = useRouter()
  const consulta = useAnuncio(id)
  const origem = (localizacao.state as { origem?: unknown }).origem
  const voltarParaLista = () => {
    void voltarDaTela(router, origem, LISTA_DE_DESAPEGOS, false)
  }
  const irParaDetalhe = () => {
    const caminho = caminhoDoAnuncio(id)
    if (caminho !== null) void navegar({ href: caminho, replace: true })
  }
  const tela = id === "" ? "indisponivel" : telaDaLeitura(consulta)

  let conteudo: ReactNode = (
    <div className="mx-auto w-full max-w-2xl px-4 pt-2">
      <Esqueleto variante="titulo" className="mb-2" />
      <Esqueleto variante="texto" />
    </div>
  )

  if (tela === "indisponivel") {
    conteudo = (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Anúncio não encontrado"
        descricao="Ele pode ter saído do ar ou não estar mais disponível."
        acao="Ver desapegos"
        onAcao={voltarParaLista}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela === "sem-permissao") {
    conteudo = (
      <Estado
        tipo="sem-permissao"
        titulo="Não foi possível abrir este anúncio"
        descricao={mensagemDaFalha(consulta.error, "editar")}
        acao="Ver desapegos"
        onAcao={voltarParaLista}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela === "sem-conexao") {
    conteudo = <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
  } else if (tela === "erro") {
    conteudo = (
      <Estado
        tipo="erro"
        titulo="Não carregou"
        descricao={mensagemDaFalha(consulta.error, "editar")}
        acao={TEXTOS.acoes.tentarDeNovo}
        onAcao={() => void consulta.refetch()}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela === "dados" && consulta.data !== undefined) {
    const anuncio = consulta.data
    if (anuncio.tipo === "property") {
      conteudo = (
        <Estado
          tipo="vazio"
          ilustracao="imoveis"
          titulo="Este anúncio é de imóvel"
          descricao="A edição aqui é só de desapegos de itens."
          acao="Ver anúncio"
          onAcao={irParaDetalhe}
          className="mx-auto max-w-2xl"
        />
      )
    } else if (!anuncio.meu) {
      conteudo = (
        <Estado
          tipo="sem-permissao"
          titulo="Você não pode editar este anúncio"
          descricao="Só quem anunciou pode editar."
          acao="Ver anúncio"
          onAcao={irParaDetalhe}
          className="mx-auto max-w-2xl"
        />
      )
    } else {
      conteudo = <FormularioDeEdicao key={anuncio.id} anuncio={anuncio} />
    }
  }

  return <div className="min-w-0">{conteudo}</div>
}
