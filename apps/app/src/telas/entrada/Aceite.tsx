import { Browser } from "@capacitor/browser"
import { Capacitor } from "@capacitor/core"
import { useState } from "react"
import { origemDaApi } from "@/lib/nativo/sessao"
import { Botao, Checkbox, ErroDoCampo, LinkDeTexto } from "@/src/ds"
import { aceitarTermos } from "@/src/entrada/servidor"
import { MolduraDaEntrada } from "./MolduraDaEntrada"
import { useAcaoDaEntrada } from "./useAcaoDaEntrada"

const DOCUMENTOS = [
  ["/privacidade", "Política de Privacidade"],
  ["/termos-de-uso", "Termo de Uso"],
  ["/codigo-de-conduta", "Código de Conduta"],
] as const

export function Aceite({
  conectado,
  aoAceitar,
  sair,
}: {
  conectado: boolean
  /** depois de o servidor gravar o aceite */
  aoAceitar: () => Promise<unknown>
  sair: () => void
}) {
  const [aceitou, setAceitou] = useState(false)
  const acao = useAcaoDaEntrada(conectado)
  const nativo = Capacitor.isNativePlatform()
  const origem = nativo ? origemDaApi() : ""
  return (
    <MolduraDaEntrada
      passo="aceite"
      titulo="Antes de continuar"
      descricao="Leia os documentos do Bivaque."
      {...(!acao.ocupado ? { voltar: sair } : {})}
    >
      <ul className="grid">
        {DOCUMENTOS.map(([caminho, rotulo]) => (
          <li key={caminho}>
            <LinkDeTexto
              href={origem + caminho}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(evento) => {
                if (!nativo) return
                evento.preventDefault()
                void acao.agir(() => Browser.open({ url: origem + caminho }))
              }}
            >
              {rotulo}
            </LinkDeTexto>
          </li>
        ))}
      </ul>
      <label htmlFor="entrada-aceite" className="flex items-center gap-2">
        <Checkbox
          id="entrada-aceite"
          checked={aceitou}
          onCheckedChange={setAceitou}
          disabled={acao.ocupado}
        />
        Li e aceito os três documentos.
      </label>
      <ErroDoCampo>{acao.erro}</ErroDoCampo>
      <Botao
        cheio
        tamanho="g"
        disabled={!aceitou || acao.bloqueado}
        carregando={acao.ocupado}
        onClick={() =>
          void acao.agir(async () => {
            await aceitarTermos()
            await aoAceitar()
          })
        }
      >
        Aceitar e continuar
      </Botao>
    </MolduraDaEntrada>
  )
}
