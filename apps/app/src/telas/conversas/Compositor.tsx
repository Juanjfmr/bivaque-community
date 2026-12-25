import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { enviarMensagem, type Mensagem } from "@/lib/dados/conversas"
import {
  acompanharEstadoDoEnvio,
  chaveDaMensagem,
  confirmarMensagemNaConversa,
  ENVIO_OCIOSO,
  esquecerChaveDaMensagem,
  guardarEstadoDoEnvio,
  lerEstadoDoEnvio,
  MAXIMO_DA_MENSAGEM,
  problemaDaMensagem,
} from "@/src/conversas/envio"
import { envioRecusado, faltaConfirmarConta, mensagemDaFalha } from "@/src/conversas/estado"
import {
  acompanharRascunhoDeMensagem,
  apagarRascunhoDeMensagem,
  guardarRascunhoDeMensagem,
  lerRascunhoDeMensagem,
} from "@/src/conversas/rascunho"
import { AreaDeTexto, Botao, Campo } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"

const CAMINHO_DA_CONFIRMACAO = "/voce?opcao=verificacao"

/**
 * O compositor da conversa: até 2000 caracteres, texto guardado por conta na
 * falha, trava por conta e conversa (fora do componente) e uma chave de envio
 * reaproveitada só no reenvio da mesma tentativa. O envio em curso e o último
 * erro vivem no cache: sair e voltar mostra o envio ou o texto e o erro.
 */
export function Compositor({
  conversaId,
  mensagens,
  aoSair,
}: {
  conversaId: string
  mensagens: readonly Mensagem[]
  aoSair: () => void
}) {
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const navegar = useNavigate()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "mensagem", conversaId))).current
  const [texto, setTexto] = useState(() => lerRascunhoDeMensagem(cliente, escopo, conversaId))
  const [estado, setEstado] = useState(() => {
    const atual = lerEstadoDoEnvio(cliente, escopo, conversaId)
    // O estado de envio recusado vale para a tela aberta; ao voltar, o texto e a
    // mensagem do erro ficam no compositor.
    return atual.recusada && !atual.enviando ? { ...atual, recusada: false } : atual
  })

  useEffect(() => {
    const parar = acompanharRascunhoDeMensagem(cliente, escopo, conversaId, () => setTexto(""))
    if (lerRascunhoDeMensagem(cliente, escopo, conversaId) === "") setTexto("")
    return parar
  }, [cliente, escopo, conversaId])

  useEffect(() => {
    const atual = lerEstadoDoEnvio(cliente, escopo, conversaId)
    if (atual.recusada && !atual.enviando) {
      guardarEstadoDoEnvio(cliente, escopo, conversaId, { ...atual, recusada: false })
    }
    setEstado(lerEstadoDoEnvio(cliente, escopo, conversaId))
    return acompanharEstadoDoEnvio(cliente, escopo, conversaId, () => {
      setEstado(lerEstadoDoEnvio(cliente, escopo, conversaId))
    })
  }, [cliente, escopo, conversaId])

  const mudarTexto = (valor: string) => {
    // Editar o texto é uma tentativa nova, mesmo que volte ao texto igual depois.
    if (valor !== texto) esquecerChaveDaMensagem(escopo, conversaId)
    setTexto(valor)
    guardarRascunhoDeMensagem(cliente, escopo, conversaId, valor)
    const atual = lerEstadoDoEnvio(cliente, escopo, conversaId)
    if (atual.erro !== "" || atual.verificacao) {
      guardarEstadoDoEnvio(cliente, escopo, conversaId, {
        ...atual,
        erro: "",
        verificacao: false,
      })
    }
  }

  const problema = texto.trim() === "" ? null : problemaDaMensagem(texto)
  const bloqueado = texto.trim() === "" || problema !== null

  const enviar = () => {
    if (bloqueado || guarda.ocupado()) return
    const enviado = texto
    const conteudo = enviado.trim()
    const chave = chaveDaMensagem(escopo, conversaId, conteudo, mensagens)
    guardarEstadoDoEnvio(cliente, escopo, conversaId, {
      enviando: true,
      erro: "",
      recusada: false,
      verificacao: false,
    })
    // A resposta pode chegar depois de sair da tela: o resultado fica no cache
    // (rascunho, estado do envio e conversa), não só neste componente.
    void guarda
      .executar(() => enviarMensagem(conversaId, conteudo, { clientKey: chave }))
      .then(async (resultado) => {
        if (resultado.tipo === "enviado") {
          esquecerChaveDaMensagem(escopo, conversaId)
          apagarRascunhoDeMensagem(cliente, escopo, conversaId, enviado)
          await confirmarMensagemNaConversa(cliente, escopo, conversaId, resultado.valor)
          guardarEstadoDoEnvio(cliente, escopo, conversaId, ENVIO_OCIOSO)
        } else if (resultado.tipo === "falha") {
          guardarEstadoDoEnvio(cliente, escopo, conversaId, {
            enviando: false,
            erro: mensagemDaFalha(resultado.falha, "enviar"),
            recusada: envioRecusado(resultado.falha),
            verificacao: faltaConfirmarConta(resultado.falha),
          })
        }
      })
  }

  if (estado.recusada) {
    return (
      <section aria-label="Envio indisponível" className="mt-4 border-t border-linha px-4 pt-4">
        <div role="status" className="grid gap-2 rounded-folha bg-card px-4 py-3">
          <p className="text-corpo font-semibold">Não é possível enviar nesta conversa</p>
          <p className="text-corpo-p text-muted-foreground">
            Ela pode estar bloqueada ou encerrada. O histórico continua aqui para leitura.
          </p>
          <div>
            <Botao variante="tonal" icone="arrow_back" onClick={aoSair}>
              Ver conversas
            </Botao>
          </div>
        </div>
      </section>
    )
  }

  const idCampo = `mensagem-${conversaId}`
  return (
    <section aria-label="Enviar mensagem" className="mt-4 border-t border-linha px-4 pt-4">
      <Campo
        id={idCampo}
        rotulo="Sua mensagem"
        ajuda={`Até ${MAXIMO_DA_MENSAGEM} caracteres.`}
        erro={estado.erro !== "" ? estado.erro : (problema ?? undefined)}
        contador={texto !== "" ? `${texto.length}/${MAXIMO_DA_MENSAGEM}` : undefined}
      >
        <AreaDeTexto
          id={idCampo}
          value={texto}
          maxLength={MAXIMO_DA_MENSAGEM}
          onChange={(evento) => mudarTexto(evento.target.value)}
          placeholder="Escreva uma mensagem"
          data-rascunho-persistido=""
          className="min-h-20"
        />
      </Campo>
      {estado.verificacao && (
        <div className="mt-3">
          <Botao
            variante="tonal"
            icone="verified_user"
            onClick={() => void navegar({ href: CAMINHO_DA_CONFIRMACAO })}
          >
            Confirmar minha conta
          </Botao>
        </div>
      )}
      <div className="mt-3 flex justify-end">
        <Botao icone="send" carregando={estado.enviando} disabled={bloqueado} onClick={enviar}>
          Enviar
        </Botao>
      </div>
    </section>
  )
}
