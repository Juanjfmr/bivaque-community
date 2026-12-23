import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { sugerirLugar } from "@/lib/dados/guia"
import {
  AreaDeTexto,
  Botao,
  Campo,
  Entrada,
  ErroDoCampo,
  Folha,
  FolhaCabecalho,
  proximoCampo,
  Selecao,
  useAvisos,
} from "@/src/ds"
import { CATEGORIAS_DO_GUIA_EM_ORDEM, rotuloDaCategoriaDoGuia } from "@/src/guia/categorias"
import { invalidarAposEnvioNoGuia, tentarEnviarNoGuia } from "@/src/guia/envio"
import {
  guardarRascunhoDoLugar,
  lerRascunhoDoLugar,
  limparRascunhoDoLugar,
} from "@/src/guia/rascunho"
import {
  CAMPOS_DO_LUGAR_VAZIOS,
  type CamposDoLugar,
  dadosDoLugar,
  errosDoLugar,
  LIMITES_DO_GUIA,
} from "@/src/guia/validacao"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"

const TITULO = "Sugerir um lugar"
const CONFIRMACAO = "O Bivaque vai analisar antes de publicar a referência no Guia."

/**
 * "Sugerir um lugar": o rascunho fica em memória por conta, então fechar a
 * folha (inclusive pelo Voltar do sistema) não apaga o que foi digitado e a
 * falha de rede mantém tudo. Só o envio confirmado limpa o formulário.
 */
export function FormularioDoLugar({ aberta, onFechar }: { aberta: boolean; onFechar: () => void }) {
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const avisar = useAvisos()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "guia", "lugar"))).current
  const [campos, setCampos] = useState<CamposDoLugar>(() => lerRascunhoDoLugar(escopo))
  const [tentou, setTentou] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [enviado, setEnviado] = useState(false)
  const [focoNoFormulario, setFocoNoFormulario] = useState(false)
  const abertaRef = useRef(aberta)
  abertaRef.current = aberta
  const confirmacaoRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    guardarRascunhoDoLugar(escopo, campos)
  }, [escopo, campos])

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
    const campo = document.getElementById("guia-lugar-nome")
    if (campo === null) return
    campo.focus()
    setFocoNoFormulario(false)
  }, [focoNoFormulario, enviado])

  const erros = errosDoLugar(campos)
  const mostrar = (chave: keyof typeof erros) => (tentou ? erros[chave] : undefined)

  const mudar = (parcial: Partial<CamposDoLugar>) => {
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
      acao: "lugar",
      executar: () => sugerirLugar(dadosDoLugar(enviado)),
    })
    setEnviando(false)
    if (resultado.tipo === "ignorado") return
    if (resultado.tipo === "falha") {
      setErro(resultado.mensagem)
      return
    }
    limparRascunhoDoLugar(escopo)
    setCampos(CAMPOS_DO_LUGAR_VAZIOS)
    setEnviado(true)
    invalidarAposEnvioNoGuia(cliente, escopo, "lugar")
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
        {...(enviado ? {} : { descricao: "Conte qual lugar ajuda quem está chegando à cidade." })}
      />
      {enviado ? (
        <div className="min-h-0 overflow-y-auto pb-6">
          <div className="grid gap-3 px-6">
            <p ref={confirmacaoRef} role="status" tabIndex={-1} className="text-corpo outline-none">
              {CONFIRMACAO}
            </p>
            <Botao
              variante="tonal"
              icone="add"
              onClick={() => {
                setEnviado(false)
                setTentou(false)
                setFocoNoFormulario(true)
              }}
            >
              Sugerir outro lugar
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
                id="guia-lugar-nome"
                rotulo="Nome do lugar"
                erro={mostrar("nome")}
                contador={
                  campos.nome !== "" ? `${campos.nome.length}/${LIMITES_DO_GUIA.nome}` : undefined
                }
              >
                <Entrada
                  id="guia-lugar-nome"
                  value={campos.nome}
                  maxLength={LIMITES_DO_GUIA.nome}
                  autoComplete="off"
                  placeholder="Ex.: Colégio Estadual do Centro"
                  onChange={(evento) => mudar({ nome: evento.target.value })}
                />
              </Campo>

              <Campo id="guia-lugar-categoria" rotulo="Categoria" erro={mostrar("categoria")}>
                <Selecao
                  id="guia-lugar-categoria"
                  value={campos.categoria}
                  onChange={(evento) =>
                    mudar({ categoria: evento.target.value as CamposDoLugar["categoria"] })
                  }
                >
                  <option value="">Escolha uma categoria</option>
                  {CATEGORIAS_DO_GUIA_EM_ORDEM.map((categoria) => (
                    <option key={categoria} value={categoria}>
                      {rotuloDaCategoriaDoGuia(categoria)}
                    </option>
                  ))}
                </Selecao>
              </Campo>

              <Campo
                id="guia-lugar-descricao"
                rotulo="O que é útil saber"
                opcional
                ajuda="Endereço, horário ou o que mais ajudar quem chega."
                erro={mostrar("descricao")}
                contador={`${campos.descricao.length}/${LIMITES_DO_GUIA.descricaoDoLugar}`}
              >
                <AreaDeTexto
                  id="guia-lugar-descricao"
                  value={campos.descricao}
                  maxLength={LIMITES_DO_GUIA.descricaoDoLugar}
                  onChange={(evento) => mudar({ descricao: evento.target.value })}
                  placeholder="Ex.: atende de segunda a sexta, na rua principal."
                  className="min-h-32 p-3"
                />
              </Campo>

              <Campo
                id="guia-lugar-site"
                rotulo="Site"
                opcional
                ajuda="Se houver, comece com http:// ou https://."
                erro={mostrar("site")}
              >
                <Entrada
                  id="guia-lugar-site"
                  type="url"
                  inputMode="url"
                  value={campos.site}
                  maxLength={LIMITES_DO_GUIA.site}
                  autoComplete="off"
                  placeholder="https://exemplo.com.br"
                  onChange={(evento) => mudar({ site: evento.target.value })}
                />
              </Campo>

              <Campo
                id="guia-lugar-telefone"
                rotulo="Telefone"
                opcional
                ajuda="Telefone do lugar, com DDD."
                erro={mostrar("telefone")}
              >
                <Entrada
                  id="guia-lugar-telefone"
                  type="tel"
                  inputMode="tel"
                  value={campos.telefone}
                  maxLength={LIMITES_DO_GUIA.telefone}
                  autoComplete="off"
                  placeholder="Ex.: (92) 3232-1010"
                  onChange={(evento) => mudar({ telefone: evento.target.value })}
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
