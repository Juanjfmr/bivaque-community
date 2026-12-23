import type { AssuntoDeAjuda } from "@bivaque/contracts/ajuda"
import { type FormEvent, useEffect, useRef, useState } from "react"
import type { PedidoDeAjudaParaEnviar, ResultadoDoPedidoDeAjuda } from "@/lib/dados/ajuda"
import { ASSUNTOS_DO_PEDIDO } from "@/src/ajuda/conteudo"
import {
  iniciarEnvioDeAjuda,
  limparAvisosDoEnvioDeAjuda,
  useSituacaoDoEnvioDeAjuda,
} from "@/src/ajuda/envio"
import { SEM_CONEXAO_AJUDA } from "@/src/ajuda/falha"
import {
  atributosDoErroDoAssunto,
  type campoDoPrimeiroErro,
  chaveDoEnvio,
  type ErrosDoPedido,
  ID_DO_CAMPO,
  ID_DO_ERRO_DO_ASSUNTO,
  validarPedidoDeAjuda,
} from "@/src/ajuda/formulario"
import {
  armazenamentoDeAjuda,
  guardarRascunhoDeAjuda,
  lerRascunhoDeAjuda,
  limparMemoriaDeAjuda,
  limparRascunhosDeAjudaOrfaos,
  mudarRascunhoDeAjuda,
} from "@/src/ajuda/rascunho"
import type { EstadoDaSessaoNaAjuda } from "@/src/ajuda/sessao"
import { AreaDeTexto, Botao, Campo, Entrada, ErroDoCampo, Radio, RadioGrupo } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { conectadoAgora } from "@/src/sessao/rede"

const MAXIMO = 1000

/**
 * O formulário da folha "Falar com a gente": assuntos do contrato, texto e
 * contato só para quem não tem conta (ou para quem ainda não se sabe). O
 * rascunho de assunto e texto fica no aparelho com conta e só em memória sem
 * conta; o contato fica só no estado da tela.
 */
export function FormularioDeAjuda({
  estado,
  escopo,
  assuntoInicial,
  aoEnviado,
}: {
  estado: EstadoDaSessaoNaAjuda
  escopo: string
  assuntoInicial?: AssuntoDeAjuda
  aoEnviado: (resultado: ResultadoDoPedidoDeAjuda) => void
}) {
  const chaveDaGuarda = chaveDeEnvio(escopo, "ajuda")
  const situacao = useSituacaoDoEnvioDeAjuda(chaveDaGuarda)
  const guarda = useRef(criarGuardaDeEnvio(chaveDaGuarda)).current
  const armazenamento = armazenamentoDeAjuda(estado === "conta")
  const [inicial] = useState<{
    assunto: AssuntoDeAjuda | ""
    texto: string
    chave: string | null
  }>(() => {
    const rascunho = lerRascunhoDeAjuda(escopo, armazenamento)
    return {
      assunto: rascunho.assunto !== "" ? rascunho.assunto : (assuntoInicial ?? ""),
      texto: rascunho.texto,
      chave: situacao.chave ?? rascunho.chave,
    }
  })
  const [assunto, setAssunto] = useState<AssuntoDeAjuda | "">(inicial.assunto)
  const [texto, setTexto] = useState(inicial.texto)
  const [contato, setContato] = useState("")
  const [chave, setChave] = useState<string | null>(inicial.chave)
  const [erros, setErros] = useState<ErrosDoPedido>({})
  const [erroLocal, setErroLocal] = useState("")

  // A sessão confirmada apaga o rascunho que só existia em memória; órfãs do aparelho saem.
  useEffect(() => {
    if (estado === "conta") {
      limparMemoriaDeAjuda()
      limparRascunhosDeAjudaOrfaos(escopo)
    } else if (estado === "visitante") {
      limparRascunhosDeAjudaOrfaos(null)
    }
  }, [estado, escopo])

  useEffect(() => {
    if (situacao.focoEmContato === 0) return
    document.getElementById(ID_DO_CAMPO.contato)?.focus()
  }, [situacao.focoEmContato])

  const estadoEfetivo: EstadoDaSessaoNaAjuda =
    estado !== "visitante" && situacao.exigeContato ? "visitante" : estado
  const comConta = estadoEfetivo === "conta"
  const contatoOpcional = estadoEfetivo === "desconhecida"
  const mostrarContato = !comConta
  const chaveEfetiva = situacao.chave ?? chave
  const enviando = situacao.enviando

  const mudar = (mudanca: { assunto?: AssuntoDeAjuda | ""; texto?: string; contato?: string }) => {
    setErros({})
    setErroLocal("")
    limparAvisosDoEnvioDeAjuda(chaveDaGuarda)
    // Qualquer alteração no conteúdo descarta a chave: a próxima tentativa gera outra.
    const proximo = mudarRascunhoDeAjuda({ assunto, texto, chave: chaveEfetiva }, mudanca)
    if (mudanca.assunto !== undefined) setAssunto(proximo.assunto as AssuntoDeAjuda | "")
    if (mudanca.texto !== undefined) setTexto(proximo.texto)
    if (mudanca.contato !== undefined) setContato(mudanca.contato)
    setChave(proximo.chave)
    guardarRascunhoDeAjuda(escopo, proximo, armazenamento)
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
    const validado = validarPedidoDeAjuda({
      assunto,
      texto,
      contato,
      comConta,
      contatoOpcional,
    })
    if (!validado.ok) {
      setErros(validado.erros)
      setErroLocal("")
      focarCampo(validado.primeiro)
      return
    }
    if (!conectadoAgora()) {
      setErroLocal(SEM_CONEXAO_AJUDA)
      return
    }
    setErros({})
    setErroLocal("")
    const chaveAtual = chaveDoEnvio(chaveEfetiva)
    setChave(chaveAtual)
    guardarRascunhoDeAjuda(
      escopo,
      { assunto: validado.dados.assunto, texto: validado.dados.texto, chave: chaveAtual },
      armazenamento,
    )
    const pedido: PedidoDeAjudaParaEnviar = {
      assunto: validado.dados.assunto,
      texto: validado.dados.texto,
      ...(validado.dados.contato === null ? {} : { contato: validado.dados.contato }),
      chave: chaveAtual,
    }
    iniciarEnvioDeAjuda({
      chave: chaveDaGuarda,
      escopo,
      estado: estadoEfetivo,
      pedido,
      guarda,
      armazenamento,
      aoConcluir: aoEnviado,
    })
  }

  const erroContatoServidor = situacao.exigeContato ? situacao.erro : ""
  const erroContato =
    erros.contato ?? (erroContatoServidor === "" ? undefined : erroContatoServidor)
  const erroDeEnvio = erroLocal !== "" ? erroLocal : erroContatoServidor === "" ? situacao.erro : ""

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
          {...atributosDoErroDoAssunto(erros.assunto !== undefined)}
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
        <ErroDoCampo id={ID_DO_ERRO_DO_ASSUNTO}>{erros.assunto}</ErroDoCampo>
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

      {mostrarContato && (
        <Campo
          id="ajuda-contato"
          rotulo="Onde respondemos?"
          ajuda={
            contatoOpcional
              ? "Se você já tem conta, pode deixar em branco. Usamos só para responder."
              : "Usamos só para responder."
          }
          erro={erroContato}
          opcional={contatoOpcional}
        >
          <Entrada
            id="ajuda-contato"
            value={contato}
            maxLength={90}
            autoCapitalize="none"
            autoComplete="off"
            placeholder="E-mail ou telefone com DDD"
            aria-invalid={!!erroContato}
            disabled={enviando}
            onChange={(evento) => mudar({ contato: evento.target.value })}
          />
        </Campo>
      )}

      <div className="grid gap-3">
        <ErroDoCampo>{erroDeEnvio}</ErroDoCampo>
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
