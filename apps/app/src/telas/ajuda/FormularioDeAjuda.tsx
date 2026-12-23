import type { AssuntoDeAjuda } from "@bivaque/contracts/ajuda"
import { type FormEvent, useEffect, useRef, useState } from "react"
import type { PedidoDeAjudaParaEnviar, ResultadoDoPedidoDeAjuda } from "@/lib/dados/ajuda"
import { ASSUNTOS_DO_PEDIDO } from "@/src/ajuda/conteudo"
import { tentarEnviarPedidoDeAjuda } from "@/src/ajuda/envio"
import { mensagemDeFalhaDeAjuda, SEM_CONEXAO_AJUDA } from "@/src/ajuda/falha"
import {
  type campoDoPrimeiroErro,
  chaveDoEnvio,
  type ErrosDoPedido,
  ID_DO_CAMPO,
  validarPedidoDeAjuda,
} from "@/src/ajuda/formulario"
import {
  apagarRascunhoDeAjuda,
  guardarRascunhoDeAjuda,
  lerRascunhoDeAjuda,
  mudarRascunhoDeAjuda,
} from "@/src/ajuda/rascunho"
import { AreaDeTexto, Botao, Campo, Entrada, ErroDoCampo, Radio, RadioGrupo } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { conectadoAgora } from "@/src/sessao/rede"

const MAXIMO = 1000

/**
 * O formulário da folha "Falar com a gente": assuntos do contrato, texto e
 * contato só para quem não tem conta. O rascunho de assunto e texto fica no
 * aparelho por conta; o contato fica só no estado da tela.
 */
export function FormularioDeAjuda({
  comConta,
  escopo,
  assuntoInicial,
  aoEnviado,
}: {
  comConta: boolean
  escopo: string
  assuntoInicial?: AssuntoDeAjuda
  aoEnviado: (resultado: ResultadoDoPedidoDeAjuda) => void
}) {
  const [inicial] = useState<{
    assunto: AssuntoDeAjuda | ""
    texto: string
    chave: string | null
  }>(() => {
    const rascunho = lerRascunhoDeAjuda(escopo)
    return {
      assunto: rascunho.assunto !== "" ? rascunho.assunto : (assuntoInicial ?? ""),
      texto: rascunho.texto,
      chave: rascunho.chave,
    }
  })
  const [assunto, setAssunto] = useState<AssuntoDeAjuda | "">(inicial.assunto)
  const [texto, setTexto] = useState(inicial.texto)
  const [contato, setContato] = useState("")
  const [chave, setChave] = useState<string | null>(inicial.chave)
  const [erros, setErros] = useState<ErrosDoPedido>({})
  const [erroEnvio, setErroEnvio] = useState("")
  const [enviando, setEnviando] = useState(false)
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "ajuda"))).current
  const montado = useRef(true)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const mudar = (mudanca: { assunto?: AssuntoDeAjuda | ""; texto?: string; contato?: string }) => {
    setErros({})
    setErroEnvio("")
    // Qualquer alteração no conteúdo descarta a chave: a próxima tentativa gera outra.
    const proximo = mudarRascunhoDeAjuda({ assunto, texto, chave }, mudanca)
    if (mudanca.assunto !== undefined) setAssunto(proximo.assunto as AssuntoDeAjuda | "")
    if (mudanca.texto !== undefined) setTexto(proximo.texto)
    if (mudanca.contato !== undefined) setContato(mudanca.contato)
    setChave(proximo.chave)
    guardarRascunhoDeAjuda(escopo, proximo)
  }

  const focarCampo = (campo: ReturnType<typeof campoDoPrimeiroErro>) => {
    if (campo === null) return
    const raiz = document.getElementById(ID_DO_CAMPO[campo])
    const alvo =
      campo === "assunto" ? (raiz?.querySelector<HTMLElement>("[role=radio]") ?? raiz) : raiz
    alvo?.focus()
  }

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (enviando || guarda.ocupado()) return
    const validado = validarPedidoDeAjuda({ assunto, texto, contato, comConta })
    if (!validado.ok) {
      setErros(validado.erros)
      setErroEnvio("")
      focarCampo(validado.primeiro)
      return
    }
    if (!conectadoAgora()) {
      setErroEnvio(SEM_CONEXAO_AJUDA)
      return
    }
    setErros({})
    setErroEnvio("")
    const chaveAtual = chaveDoEnvio(chave)
    setChave(chaveAtual)
    guardarRascunhoDeAjuda(escopo, {
      assunto: validado.dados.assunto,
      texto: validado.dados.texto,
      chave: chaveAtual,
    })
    const pedido: PedidoDeAjudaParaEnviar = {
      assunto: validado.dados.assunto,
      texto: validado.dados.texto,
      ...(validado.dados.contato === null ? {} : { contato: validado.dados.contato }),
      chave: chaveAtual,
    }
    setEnviando(true)
    void tentarEnviarPedidoDeAjuda({
      guarda,
      pedido,
      mensagem: mensagemDeFalhaDeAjuda,
    }).then((resultado) => {
      if (!montado.current) return
      setEnviando(false)
      if (resultado.tipo === "ignorado") return
      if (resultado.tipo === "falha") {
        setErroEnvio(resultado.mensagem)
        return
      }
      apagarRascunhoDeAjuda(escopo, undefined, validado.dados)
      setAssunto("")
      setTexto("")
      setContato("")
      setChave(null)
      aoEnviado(resultado.valor)
    })
  }

  return (
    <form
      noValidate
      onSubmit={enviar}
      className="sem-barra grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-6 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]"
    >
      <div id="ajuda-assunto" className="grid gap-2">
        <p id="ajuda-assunto-rotulo" className="text-corpo font-semibold">
          Sobre o que é?
        </p>
        <RadioGrupo
          aria-labelledby="ajuda-assunto-rotulo"
          value={assunto}
          onValueChange={(valor) => {
            if (typeof valor === "string") mudar({ assunto: valor as AssuntoDeAjuda | "" })
          }}
          className="divide-y divide-linha"
          disabled={enviando}
        >
          {ASSUNTOS_DO_PEDIDO.map((opcao) => (
            // biome-ignore lint/a11y/noLabelWithoutControl: o rádio está dentro do rótulo
            <label key={opcao.valor} className="flex min-h-12 items-center gap-3 text-corpo">
              <Radio value={opcao.valor} className="-ml-3" />
              {opcao.rotulo}
            </label>
          ))}
        </RadioGrupo>
        <ErroDoCampo>{erros.assunto}</ErroDoCampo>
      </div>

      <Campo
        id="ajuda-texto"
        rotulo="O que aconteceu?"
        ajuda="Não escreva senha, CPF nem código."
        erro={erros.texto}
        contador={texto.length > MAXIMO - 200 ? `${texto.length} de ${MAXIMO}` : undefined}
      >
        <AreaDeTexto
          id="ajuda-texto"
          cresce
          value={texto}
          maxLength={MAXIMO}
          placeholder="Conte com as suas palavras"
          aria-invalid={!!erros.texto}
          disabled={enviando}
          onChange={(evento) => mudar({ texto: evento.target.value })}
        />
      </Campo>

      {!comConta && (
        <Campo
          id="ajuda-contato"
          rotulo="Onde respondemos?"
          ajuda="Usamos só para responder."
          erro={erros.contato}
        >
          <Entrada
            id="ajuda-contato"
            value={contato}
            maxLength={90}
            autoCapitalize="none"
            autoComplete="off"
            placeholder="E-mail ou telefone com DDD"
            aria-invalid={!!erros.contato}
            disabled={enviando}
            onChange={(evento) => mudar({ contato: evento.target.value })}
          />
        </Campo>
      )}

      <div className="grid gap-3">
        <ErroDoCampo>{erroEnvio}</ErroDoCampo>
        <Botao
          type="submit"
          tamanho="g"
          cheio
          icone="send"
          disabled={enviando}
          carregando={enviando}
          textoCarregando="Enviando"
        >
          Enviar
        </Botao>
      </div>
    </form>
  )
}
