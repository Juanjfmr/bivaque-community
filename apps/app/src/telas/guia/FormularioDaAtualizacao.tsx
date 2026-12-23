import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { sugerirAtualizacao } from "@/lib/dados/guia"
import {
  AreaDeTexto,
  Botao,
  Campo,
  Entrada,
  ErroDoCampo,
  Folha,
  FolhaCabecalho,
  proximoCampo,
  useAvisos,
} from "@/src/ds"
import { invalidarAposEnvioNoGuia, tentarEnviarNoGuia } from "@/src/guia/envio"
import {
  guardarRascunhoDaAtualizacao,
  lerRascunhoDaAtualizacao,
  limparRascunhoDaAtualizacao,
} from "@/src/guia/rascunho"
import {
  CAMPOS_DA_ATUALIZACAO_VAZIOS,
  type CamposDaAtualizacao,
  dadosDaAtualizacao,
  errosDaAtualizacao,
  LIMITES_DO_GUIA,
} from "@/src/guia/validacao"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"

const TITULO = "Sugerir atualização"
const CONFIRMACAO = "O Bivaque vai analisar antes de atualizar a referência no Guia."

/**
 * "Sugerir atualização": a folha mora no endereço (`?sugestao=1`) e o rascunho
 * em memória por conta e referência. Fechar ou voltar do sistema não apaga o
 * texto; só o envio confirmado limpa e manda reler as sugestões da referência.
 */
export function FormularioDaAtualizacao({
  aberta,
  onFechar,
  verbeteId,
}: {
  aberta: boolean
  onFechar: () => void
  verbeteId: string
}) {
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const avisar = useAvisos()
  const guarda = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "guia", "atualizacao", verbeteId)),
  ).current
  const [campos, setCampos] = useState<CamposDaAtualizacao>(() =>
    lerRascunhoDaAtualizacao(escopo, verbeteId),
  )
  const [tentou, setTentou] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [enviado, setEnviado] = useState(false)
  const [focoNoFormulario, setFocoNoFormulario] = useState(false)
  const abertaRef = useRef(aberta)
  abertaRef.current = aberta
  const confirmacaoRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    guardarRascunhoDaAtualizacao(escopo, verbeteId, campos)
  }, [escopo, verbeteId, campos])

  useEffect(() => {
    if (!aberta && enviado) {
      setEnviado(false)
      setTentou(false)
      setErro("")
    }
  }, [aberta, enviado])

  useEffect(() => {
    if (enviado) confirmacaoRef.current?.focus()
  }, [enviado])

  useEffect(() => {
    if (!focoNoFormulario || enviado) return
    const campo = document.getElementById("guia-atualizacao-descricao")
    if (campo === null) return
    campo.focus()
    setFocoNoFormulario(false)
  }, [focoNoFormulario, enviado])

  const erros = errosDaAtualizacao(campos)
  const mostrar = (chave: keyof typeof erros) => (tentou ? erros[chave] : undefined)

  const mudar = (parcial: Partial<CamposDaAtualizacao>) => {
    if (enviando) return
    setCampos((atual) => ({ ...atual, ...parcial }))
  }

  const enviar = async () => {
    setTentou(true)
    setErro("")
    if (enviando || guarda.ocupado() || Object.keys(erros).length > 0) return
    setEnviando(true)
    const enviado = campos
    const resultado = await tentarEnviarNoGuia({
      guarda,
      acao: "atualizar",
      executar: () => sugerirAtualizacao(verbeteId, dadosDaAtualizacao(enviado)),
    })
    setEnviando(false)
    if (resultado.tipo === "ignorado") return
    if (resultado.tipo === "falha") {
      setErro(resultado.mensagem)
      return
    }
    limparRascunhoDaAtualizacao(escopo, verbeteId)
    setCampos(CAMPOS_DA_ATUALIZACAO_VAZIOS)
    setEnviado(true)
    invalidarAposEnvioNoGuia(cliente, escopo, "atualizacao", verbeteId)
    if (!abertaRef.current) avisar({ texto: CONFIRMACAO })
    setTentou(false)
  }

  const fechar = () => {
    if (enviando) return
    if (enviado) {
      setEnviado(false)
      setTentou(false)
      setErro("")
    }
    onFechar()
  }

  return (
    <Folha aberta={aberta} onFechar={fechar}>
      <FolhaCabecalho
        titulo={enviado ? "Sugestão recebida" : TITULO}
        {...(enviado
          ? {}
          : { descricao: "Conte o que está errado ou desatualizado nesta referência." })}
      />
      {enviado ? (
        <div className="min-h-0 overflow-y-auto pb-6">
          <div className="grid gap-3 px-6">
            <p ref={confirmacaoRef} role="status" tabIndex={-1} className="text-corpo outline-none">
              {CONFIRMACAO}
            </p>
            <Botao
              variante="tonal"
              icone="edit"
              onClick={() => {
                setEnviado(false)
                setTentou(false)
                setFocoNoFormulario(true)
              }}
            >
              Fazer outra sugestão
            </Botao>
            <Botao variante="texto" onClick={fechar}>
              Fechar
            </Botao>
          </div>
        </div>
      ) : (
        <div className="min-h-0 overflow-y-auto pb-6">
          <form
            noValidate
            className="grid gap-4 px-6"
            onSubmit={(evento) => {
              evento.preventDefault()
              void enviar()
            }}
            onKeyDown={proximoCampo}
          >
            <fieldset disabled={enviando} className="m-0 grid min-w-0 gap-4 border-0 p-0">
              <Campo
                id="guia-atualizacao-descricao"
                rotulo="O que precisa mudar?"
                ajuda="Escreva com suas palavras o que está diferente."
                erro={mostrar("descricao")}
                contador={`${campos.descricao.length}/${LIMITES_DO_GUIA.descricaoDaAtualizacao}`}
              >
                <AreaDeTexto
                  id="guia-atualizacao-descricao"
                  value={campos.descricao}
                  maxLength={LIMITES_DO_GUIA.descricaoDaAtualizacao}
                  onChange={(evento) => mudar({ descricao: evento.target.value })}
                  placeholder="Ex.: o telefone mudou."
                  className="min-h-32 p-3"
                />
              </Campo>

              <Campo
                id="guia-atualizacao-referencia"
                rotulo="Onde está essa informação?"
                opcional
                ajuda="Site, telefone ou outro lugar que confirme o que você viu."
                erro={mostrar("referencia")}
                contador={
                  campos.referencia !== ""
                    ? `${campos.referencia.length}/${LIMITES_DO_GUIA.referencia}`
                    : undefined
                }
              >
                <Entrada
                  id="guia-atualizacao-referencia"
                  value={campos.referencia}
                  maxLength={LIMITES_DO_GUIA.referencia}
                  autoComplete="off"
                  placeholder="Ex.: liguei e me informaram o novo número."
                  onChange={(evento) => mudar({ referencia: evento.target.value })}
                />
              </Campo>
            </fieldset>

            {erro !== "" && <ErroDoCampo>{erro}</ErroDoCampo>}

            <Botao
              type="submit"
              cheio
              arredondado="bloco"
              icone="send"
              carregando={enviando}
              textoCarregando="Enviando"
            >
              Enviar sugestão
            </Botao>
          </form>
        </div>
      )}
    </Folha>
  )
}
