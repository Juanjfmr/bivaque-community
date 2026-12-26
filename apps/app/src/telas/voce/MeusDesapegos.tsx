import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { type AnuncioDaLista, excluirAnuncio, mudarSituacao } from "@/lib/dados/mercado"
import { rotuloDeData } from "@/lib/formato"
import {
  type AcaoDoSituacao,
  acaoInversa,
  acoesDoDono,
  prazoTerminou,
  rotuloDaSituacao,
  rotuloDoPreco,
  textoDaAcaoConcluida,
} from "@/src/desapegos/anuncio"
import { mensagemDaFalha } from "@/src/desapegos/estado"
import { caminhoDaEdicaoDoAnuncio, caminhoDoAnuncio } from "@/src/desapegos/navegacao"
import { atualizarSituacaoNoCache, esquecerAnuncio, relerDesapegos } from "@/src/desapegos/situacao"
import { Botao, Confirmacao, Estado, Etiqueta, useAvisos } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { JaVendeu } from "@/src/telas/comunidade/JaVendeu"
import { desapegosDosMeus, type useMeusDesapegos } from "@/src/voce/consulta"
import { CartaoDaContribuicao } from "./CartaoDaContribuicao"
import { LeituraDaLista, VerMais } from "./Estados"

function rotuloDaAcao(acao: AcaoDoSituacao, precoCents: number | null): string {
  if (acao === "pause") return "Pausar"
  if (acao === "reactivate") return "Reativar"
  return precoCents === 0 ? "Marcar como doado" : "Marcar como vendido"
}

function CartaoDoDesapego({ anuncio }: { anuncio: AnuncioDaLista }) {
  const navegar = useNavigate()
  const cliente = useQueryClient()
  const avisar = useAvisos()
  const escopo = escopoDaConta()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "situacao", anuncio.id))).current
  const montado = useRef(true)
  const [ocupado, setOcupado] = useState<AcaoDoSituacao | "excluir" | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const situacao = rotuloDaSituacao(anuncio) ?? "Disponível"
  const encerrado = anuncio.status === "sold" || anuncio.status === "closed"
  const venceu = prazoTerminou(anuncio)
  const ir = (caminho: string | null) => {
    if (caminho !== null) void navegar({ href: caminho })
  }

  const mudar = async (acao: AcaoDoSituacao, volta: AcaoDoSituacao | null) => {
    if (guarda.ocupado()) return
    setOcupado(acao)
    const resultado = await guarda.executar(() => mudarSituacao(anuncio.id, acao))
    if (montado.current) setOcupado(null)
    if (resultado.tipo === "falha") {
      avisar({ texto: mensagemDaFalha(resultado.falha, "situacao"), tipo: "erro" })
    } else if (resultado.tipo === "enviado") {
      atualizarSituacaoNoCache(cliente, escopo, anuncio.id, resultado.valor, anuncio.precoCents)
      void relerDesapegos(cliente, escopo)
      avisar({
        texto: textoDaAcaoConcluida(acao, anuncio.precoCents),
        ...(volta === null ? {} : { desfazer: () => void mudar(volta, null) }),
      })
    }
  }

  const excluir = async () => {
    if (guarda.ocupado()) return
    setOcupado("excluir")
    const resultado = await guarda.executar(() => excluirAnuncio(anuncio.id))
    if (montado.current) setOcupado(null)
    if (resultado.tipo === "falha") {
      avisar({ texto: mensagemDaFalha(resultado.falha, "excluir"), tipo: "erro" })
    } else if (resultado.tipo === "enviado") {
      esquecerAnuncio(cliente, escopo, anuncio.id)
      avisar({ texto: "Desapego excluído." })
    }
  }

  return (
    <CartaoDaContribuicao
      etiqueta={
        <Etiqueta
          tom={encerrado ? "sucesso" : "primaria"}
          icone={encerrado ? "check_circle" : "sell"}
        >
          {situacao} · {rotuloDoPreco(anuncio.precoCents)}
        </Etiqueta>
      }
      titulo={anuncio.titulo}
      aoAbrir={() => ir(caminhoDoAnuncio(anuncio.id))}
      {...(anuncio.status === "active" && !venceu && anuncio.naListaAte !== null
        ? { detalhe: `Na lista até ${rotuloDeData(anuncio.naListaAte)}` }
        : {})}
    >
      {venceu && <JaVendeu anuncio={anuncio} />}
      <div className="flex flex-wrap gap-2">
        {!venceu &&
          [...acoesDoDono(anuncio.status)].reverse().map((acao) => (
            <Botao
              key={acao}
              variante="tonal"
              tamanho="p"
              carregando={ocupado === acao}
              disabled={ocupado !== null}
              onClick={() => void mudar(acao, acaoInversa(acao, anuncio.status))}
            >
              {rotuloDaAcao(acao, anuncio.precoCents)}
            </Botao>
          ))}
        <Botao
          variante="tonal"
          tamanho="p"
          icone="edit"
          disabled={ocupado !== null}
          onClick={() => ir(caminhoDaEdicaoDoAnuncio(anuncio.id))}
        >
          Editar
        </Botao>
        <Botao
          variante="texto"
          tamanho="p"
          icone="delete"
          className="text-fechado"
          carregando={ocupado === "excluir"}
          disabled={ocupado !== null}
          onClick={() => setConfirmando(true)}
        >
          Excluir
        </Botao>
      </div>
      <Confirmacao
        aberta={confirmando}
        alterar={setConfirmando}
        titulo="Excluir este desapego?"
        detalhe="O anúncio e as fotos saem para todo mundo. Essa ação não pode ser desfeita."
        aceitar="Excluir"
        executar={() => void excluir()}
      />
    </CartaoDaContribuicao>
  )
}

export function MeusDesapegos({ consulta }: { consulta: ReturnType<typeof useMeusDesapegos> }) {
  const navegar = useNavigate()
  const itens = consulta.data === undefined ? [] : desapegosDosMeus(consulta.data.pages)
  return (
    <LeituraDaLista
      consulta={consulta}
      acao="contribuicoes"
      semPermissao="Não foi possível carregar seus desapegos"
      semDados="Seus desapegos não carregaram"
      semReler="Não foi possível reler seus desapegos."
    >
      {itens.length === 0 && !consulta.hasNextPage && !consulta.isFetchNextPageError && (
        <Estado
          tipo="vazio"
          ilustracao="mudanca"
          titulo="Nenhum desapego ainda"
          descricao="Venda ou doe algo que não vai na mudança."
          acao="Anunciar um desapego"
          onAcao={() => void navegar({ href: "/anunciar" })}
        />
      )}
      {itens.map((anuncio) => (
        <CartaoDoDesapego key={anuncio.id} anuncio={anuncio} />
      ))}
      <VerMais consulta={consulta} />
    </LeituraDaLista>
  )
}
