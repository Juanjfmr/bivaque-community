import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import {
  type IndicacaoDaConta,
  lerIndicacoes,
  type PaginaDeIndicacoes,
  retirarIndicacao,
} from "@/lib/dados/indicacoes"
import { caminhoComParametros, rotaPorNome } from "@/lib/navegacao/rotas"
import { Botao, Confirmacao, Estado, Etiqueta, Lista, useAvisos } from "@/src/ds"
import { mensagemDaFalha } from "@/src/negocios/falha"
import {
  bairroDaIndicacao,
  diaDaIndicacao,
  invalidarDepoisDeEscrever,
  notaDaIndicacao,
} from "@/src/negocios/indicacoes"
import { rotuloDaCategoriaDaSugestao, rotuloDaSituacaoDaSugestao } from "@/src/negocios/sugestao"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { FolhaDaIndicacao } from "@/src/telas/negocios/FolhasDaIndicacao"
import {
  sugestoesDasMinhas,
  type useMinhasIndicacoes,
  useMinhasSugestoesDeNegocio,
} from "@/src/voce/consulta"
import { CartaoDaContribuicao } from "./CartaoDaContribuicao"
import { LeituraDaLista, VerMais } from "./Estados"

function CartaoDaIndicacao({ indicacao }: { indicacao: IndicacaoDaConta }) {
  const navegar = useNavigate()
  const cliente = useQueryClient()
  const avisar = useAvisos()
  const escopo = escopoDaConta()
  const negocioId = indicacao.negocioId
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "indicacao", negocioId))).current
  const montado = useRef(true)
  const [ocupado, setOcupado] = useState(false)
  const [aberta, setAberta] = useState<PaginaDeIndicacoes | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const executar = async <T,>(tarefa: () => Promise<T>) => {
    if (guarda.ocupado()) return undefined
    setOcupado(true)
    const resultado = await guarda.executar(tarefa)
    if (montado.current) setOcupado(false)
    if (resultado.tipo === "falha") {
      avisar({ texto: mensagemDaFalha(resultado.falha, "indicacao"), tipo: "erro" })
    }
    return resultado.tipo === "enviado" ? { valor: resultado.valor } : undefined
  }

  const editar = async () => {
    // A ficha diz o que esta conta pode mudar agora; a lista não traz isso.
    const lida = await executar(() => lerIndicacoes(negocioId))
    if (lida !== undefined && montado.current) setAberta(lida.valor)
  }

  const retirar = async () => {
    const feito = await executar(() => retirarIndicacao(negocioId))
    if (feito === undefined) return
    invalidarDepoisDeEscrever(cliente, escopo, negocioId)
    avisar({ texto: "Indicação retirada." })
  }

  const nota = notaDaIndicacao(indicacao.nota)
  const bairro = indicacao.mostrarBairro ? bairroDaIndicacao(indicacao.bairro) : null
  return (
    <CartaoDaContribuicao
      etiqueta={
        <Etiqueta tom={indicacao.notaOcultada ? "perigo" : "primaria"}>
          {indicacao.notaOcultada ? "Nota fora do ar" : indicacao.categoriaNome}
        </Etiqueta>
      }
      titulo={indicacao.negocio}
      aoAbrir={() => {
        const caminho = caminhoComParametros("negocio", { id: negocioId })
        if (caminho !== null) void navegar({ href: caminho })
      }}
      detalhe={
        <>
          {nota !== null && (
            <p className="mb-1 whitespace-pre-line text-corpo text-foreground">{nota}</p>
          )}
          <p>
            {[
              bairro === null ? "Seu bairro não aparece" : `Aparece como família de ${bairro}`,
              diaDaIndicacao(indicacao.dia),
            ]
              .filter((parte) => parte !== "")
              .join(" · ")}
          </p>
        </>
      }
    >
      <Botao
        variante="tonal"
        tamanho="p"
        icone="edit"
        className="self-start justify-self-start"
        carregando={ocupado}
        disabled={ocupado}
        onClick={() => void editar()}
      >
        Editar ou retirar indicação
      </Botao>
      {aberta !== null && (
        <FolhaDaIndicacao
          aberta
          onFechar={() => setAberta(null)}
          negocioId={negocioId}
          negocioNome={indicacao.negocio}
          editando
          minha={aberta.minhaIndicacao}
          podeEscreverNota={aberta.podeEscreverNota}
          aoConcluir={(mensagem) => {
            setAberta(null)
            invalidarDepoisDeEscrever(cliente, escopo, negocioId)
            avisar({ texto: mensagem })
          }}
          aoPedirRetirada={() => {
            setAberta(null)
            setConfirmando(true)
          }}
          aoAtualizar={() => invalidarDepoisDeEscrever(cliente, escopo, negocioId)}
        />
      )}
      <Confirmacao
        aberta={confirmando}
        alterar={setConfirmando}
        titulo="Retirar sua indicação?"
        detalhe="A nota sai junto e deixa de contar para este negócio."
        aceitar="Retirar"
        executar={() => void retirar()}
      />
    </CartaoDaContribuicao>
  )
}

/** Negócios que a pessoa sugeriu e a equipe ainda confere ou já conferiu. */
function MinhasSugestoes() {
  const consulta = useMinhasSugestoesDeNegocio()
  const itens = consulta.data === undefined ? [] : sugestoesDasMinhas(consulta.data.pages)
  if (consulta.data !== undefined && itens.length === 0 && !consulta.isError) return null
  return (
    <section aria-labelledby="titulo-sugestoes" className="mt-3 grid gap-2">
      <h2 id="titulo-sugestoes" className="disp text-titulo-3">
        Sugestões de negócio
      </h2>
      <LeituraDaLista
        consulta={consulta}
        acao="contribuicoes"
        semPermissao="Não foi possível carregar suas sugestões"
        semDados="Suas sugestões não carregaram"
        semReler="Não foi possível reler suas sugestões."
      >
        <Lista variante="linhas" className="mx-0">
          {itens.map((sugestao) => (
            <div key={sugestao.id} className="px-4 py-3">
              <b className="block text-corpo font-semibold wrap-break-word">{sugestao.nome}</b>
              <span className="block text-corpo-p text-muted-foreground wrap-break-word">
                {[
                  rotuloDaCategoriaDaSugestao(sugestao.categoria),
                  sugestao.bairro,
                  rotuloDaSituacaoDaSugestao(sugestao.situacao),
                ]
                  .filter((parte) => parte !== "")
                  .join(" · ")}
              </span>
            </div>
          ))}
        </Lista>
        <VerMais consulta={consulta} />
      </LeituraDaLista>
    </section>
  )
}

export function MinhasIndicacoes({
  consulta,
}: {
  consulta: ReturnType<typeof useMinhasIndicacoes>
}) {
  const navegar = useNavigate()
  const sugerir = rotaPorNome("sugerir-negocio")?.caminho ?? "/negocios/sugerir"
  return (
    <>
      <LeituraDaLista
        consulta={consulta}
        acao="contribuicoes"
        semPermissao="Não foi possível carregar suas indicações"
        semDados="Suas indicações não carregaram"
        semReler="Não foi possível reler suas indicações."
      >
        {consulta.data?.length === 0 && (
          <Estado
            tipo="vazio"
            ilustracao="comida"
            titulo="Nenhuma indicação ainda"
            descricao="Conhece um negócio que vale a visita?"
            acao="Indicar um negócio"
            onAcao={() => void navegar({ href: sugerir })}
          />
        )}
        {consulta.data?.map((indicacao) => (
          <CartaoDaIndicacao key={indicacao.id} indicacao={indicacao} />
        ))}
      </LeituraDaLista>
      <MinhasSugestoes />
    </>
  )
}
