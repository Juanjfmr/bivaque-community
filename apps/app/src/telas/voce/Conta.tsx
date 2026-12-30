import { Browser } from "@capacitor/browser"
import { Capacitor } from "@capacitor/core"
import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { origemDaApi } from "@/lib/nativo/sessao"
import { Botao, ErroDoCampo, LinkDeTexto, Lista } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { tentarSairDaConta } from "@/src/voce/envio"
import { mensagemDaFalha } from "@/src/voce/falha"
import { limparRascunhosDoPerfil } from "@/src/voce/rascunho-perfil"
import { TituloDaOpcao } from "./TituloDaOpcao"

const DOCUMENTOS = [
  ["/privacidade", "Política de Privacidade"],
  ["/termos-de-uso", "Termo de Uso"],
  ["/codigo-de-conduta", "Código de Conduta"],
] as const

function DocumentosLegais() {
  const nativo = Capacitor.isNativePlatform()
  const origem = nativo ? origemDaApi() : ""
  return (
    <Lista variante="linhas" className="mx-0">
      {DOCUMENTOS.map(([caminho, rotulo]) => (
        <div key={caminho} className="px-4 py-1">
          <LinkDeTexto
            href={origem + caminho}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(evento) => {
              if (!nativo) return
              evento.preventDefault()
              void Browser.open({ url: origem + caminho })
            }}
          >
            {rotulo}
          </LinkDeTexto>
        </div>
      ))}
    </Lista>
  )
}

/** Conta e privacidade (`/voce?opcao=conta`): documentos legais, sair e excluir a conta. */
export function Conta() {
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const navegar = useNavigate()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "sair"))).current
  const montado = useRef(true)
  const [saindo, setSaindo] = useState(false)
  const [erro, setErro] = useState("")

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const sair = async () => {
    setErro("")
    if (saindo || guarda.ocupado()) return
    setSaindo(true)
    const resultado = await tentarSairDaConta({
      guarda,
      cliente,
      mensagem: (falha) => mensagemDaFalha(falha, "sair"),
    })
    if (resultado.tipo === "enviado") {
      limparRascunhosDoPerfil()
      void navegar({ href: "/", replace: true })
      return
    }
    if (!montado.current) return
    setSaindo(false)
    if (resultado.tipo === "falha") setErro(resultado.mensagem)
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pt-2 pb-4">
      <TituloDaOpcao>Conta e privacidade</TituloDaOpcao>

      <section aria-labelledby="titulo-documentos" className="grid gap-2">
        <h2 id="titulo-documentos" className="disp text-titulo-3">
          Documentos
        </h2>
        <p className="text-corpo-p text-muted-foreground">As regras do Bivaque, na íntegra.</p>
        <DocumentosLegais />
      </section>

      <section aria-labelledby="titulo-sessao" className="grid gap-2">
        <h2 id="titulo-sessao" className="disp text-titulo-3">
          Sessão
        </h2>
        <p className="text-corpo text-muted-foreground">
          Sair encerra a sua sessão neste aparelho.
        </p>
        <ErroDoCampo>{erro}</ErroDoCampo>
        <Botao
          variante="tonal"
          icone="logout"
          className="self-start"
          carregando={saindo}
          textoCarregando="Saindo"
          disabled={saindo}
          onClick={() => void sair()}
        >
          Sair da conta
        </Botao>
      </section>

      <section aria-labelledby="titulo-apagar" className="grid gap-2">
        <h2 id="titulo-apagar" className="disp text-titulo-3">
          Excluir conta
        </h2>
        <p className="text-corpo text-muted-foreground">
          Antes de confirmar, você vê o que sai agora, o que sai no prazo e o que permanece.
        </p>
        <Botao
          variante="perigo"
          icone="delete_forever"
          className="self-start"
          onClick={() => void navegar({ href: "/apagar-conta" })}
        >
          Excluir conta
        </Botao>
      </section>
    </div>
  )
}
