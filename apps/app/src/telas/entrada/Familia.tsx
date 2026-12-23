import { Browser } from "@capacitor/browser"
import { Capacitor } from "@capacitor/core"
import { useState } from "react"
import { Botao, Campo, Entrada, ErroDoCampo } from "@/src/ds"
import { mensagemDoConvite } from "@/src/entrada/mensagens"
import { mensagemDaFalha } from "@/src/entrada/respostas"
import { aceitarConvite, FalhaDaEntrada } from "@/src/entrada/servidor"
import { MolduraDaEntrada } from "./MolduraDaEntrada"
import { useAcaoDaEntrada } from "./useAcaoDaEntrada"

const MENSAGEM =
  "Oi! Quero entrar no Bivaque, o app das famílias militares. Pode me mandar uma Chave Familiar? Se ainda não tem conta, entre com seu e-mail ou Google e confirme seu vínculo com um documento."
const CHAVE_VALIDA = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/

export function Familia({
  conectado,
  voltar,
  finalizar,
  nome,
  setNome,
  sair,
}: {
  conectado: boolean
  voltar: () => Promise<void>
  finalizar: () => void
  nome: string
  setNome: (valor: string) => void
  sair: () => void
}) {
  const [passo, ir] = useState("chave")
  const [chave, setChave] = useState("")
  const acao = useAcaoDaEntrada(conectado)
  const progresso = { atual: passo === "nome" ? 4 : 3, total: 4 }

  function mudar(p: string) {
    acao.setErro("")
    ir(p)
  }

  async function pedir() {
    const url = `https://wa.me/?text=${encodeURIComponent(MENSAGEM)}`
    if (Capacitor.isNativePlatform()) await Browser.open({ url })
    else window.open(url, "_blank", "noopener,noreferrer")
  }

  if (passo === "pedir")
    return (
      <MolduraDaEntrada
        passo={passo}
        titulo="Peça a chave ao militar da família"
        descricao="A mensagem já está pronta."
        progresso={progresso}
        {...(!acao.ocupado ? { voltar: () => mudar("chave") } : {})}
      >
        <p className="rounded-folha bg-card p-4 text-corpo select-text">{MENSAGEM}</p>
        <ErroDoCampo>{acao.erro}</ErroDoCampo>
        <Botao cheio icone="forum" disabled={acao.bloqueado} onClick={() => void acao.agir(pedir)}>
          Mandar pelo WhatsApp
        </Botao>
        <Botao cheio variante="texto" onClick={() => mudar("chave")}>
          Já tenho a chave
        </Botao>
        <Botao cheio variante="texto" onClick={sair}>
          Sair e olhar os negócios
        </Botao>
      </MolduraDaEntrada>
    )

  if (passo === "nome")
    return (
      <MolduraDaEntrada
        passo={passo}
        titulo="Como podemos chamar você?"
        descricao="É assim que as outras famílias veem você."
        progresso={progresso}
        {...(!acao.ocupado ? { voltar: () => mudar("chave") } : {})}
      >
        <form
          className="grid gap-4"
          onSubmit={(evento) => {
            evento.preventDefault()
            void acao.agir(
              async () => {
                await aceitarConvite({ codigo: chave, nome: nome.trim() })
                setChave("")
                finalizar()
              },
              (falha) => {
                if (
                  falha instanceof FalhaDaEntrada &&
                  (falha.codigo === "convite-invalido" || falha.status === 429)
                )
                  ir("chave")
                return mensagemDaFalha(falha, mensagemDoConvite(falha))
              },
            )
          }}
        >
          <Campo id="entrada-nome-familiar" rotulo="Nome ou apelido" erro={acao.erro}>
            <Entrada
              value={nome}
              maxLength={80}
              autoComplete="given-name"
              disabled={acao.ocupado}
              onChange={(evento) => {
                setNome(evento.target.value)
                acao.setErro("")
              }}
            />
          </Campo>
          <Botao
            type="submit"
            cheio
            tamanho="g"
            carregando={acao.ocupado}
            disabled={acao.bloqueado || nome.trim().length < 2}
          >
            Confirmar convite
          </Botao>
        </form>
      </MolduraDaEntrada>
    )

  return (
    <MolduraDaEntrada
      passo={passo}
      titulo="Digite sua Chave Familiar"
      descricao="São os oito caracteres que chegaram com o convite."
      progresso={progresso}
      {...(!acao.bloqueado ? { voltar: () => void acao.agir(voltar) } : {})}
    >
      <form
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          if (CHAVE_VALIDA.test(chave)) mudar("nome")
          else acao.setErro("Confira os oito caracteres da chave.")
        }}
      >
        <Campo id="entrada-chave" rotulo="Chave Familiar" erro={acao.erro}>
          <Entrada
            value={chave}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            disabled={acao.ocupado}
            onChange={(evento) => {
              setChave(
                evento.target.value
                  .normalize("NFKC")
                  .toUpperCase()
                  .replace(/[^A-Z0-9]/g, "")
                  .slice(0, 8),
              )
              acao.setErro("")
            }}
          />
        </Campo>
        <Botao type="submit" cheio tamanho="g" disabled={acao.ocupado || chave.length !== 8}>
          Continuar
        </Botao>
      </form>
      <Botao cheio variante="texto" disabled={acao.ocupado} onClick={() => mudar("pedir")}>
        Não tenho a chave
      </Botao>
    </MolduraDaEntrada>
  )
}
