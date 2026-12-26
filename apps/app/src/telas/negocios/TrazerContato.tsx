import { useId, useRef, useState } from "react"
import { formatarTelefone } from "@/lib/dados/negocios"
import { AreaDeTexto, Botao, BotaoIcone, ErroDoCampo, Icon, vibrar } from "@/src/ds"
import {
  ARQUIVO_DE_CONTATO_MAX,
  agendaDoAparelho,
  type ContatoEscolhido,
  escolherDaAgenda,
  lerContato,
} from "@/src/negocios/contato-escolhido"

/** Um contato só, escolhido pela pessoa. O número fica nesta tela até o envio. */
export function TrazerContato({
  contato,
  aoMudar,
  perdeu = false,
  erro: erroDoEnvio,
}: {
  contato: ContatoEscolhido | null
  aoMudar: (contato: ContatoEscolhido | null) => void
  /** há rascunho, mas o número não ficou guardado */
  perdeu?: boolean
  erro?: string | undefined
}) {
  const [agenda] = useState(agendaDoAparelho)
  const [digitando, setDigitando] = useState(agenda === null)
  const [texto, setTexto] = useState("")
  const [erro, setErro] = useState("")
  const arquivo = useRef<HTMLInputElement>(null)
  const idDoErro = useId()

  const usar = (escolhido: ContatoEscolhido) => {
    vibrar(12)
    setTexto("")
    setErro("")
    setDigitando(agenda === null)
    aoMudar(escolhido)
  }
  const tentar = (valor: string) => {
    const lido = lerContato(valor)
    if (lido !== null) usar(lido)
    else setErro("Não achamos um telefone com DDD aqui.")
  }
  const escolher = async () => {
    if (agenda === null) return
    try {
      const escolhido = await escolherDaAgenda(agenda)
      if (escolhido === null) return
      if (escolhido !== "sem-telefone") return usar(escolhido)
      setErro("Esse contato não tem um telefone com DDD. Escolha outro ou cole aqui.")
    } catch {
      setErro("Os contatos não abriram. Cole o contato aqui.")
    }
    setDigitando(true)
  }

  if (contato !== null) {
    return (
      <div
        role="status"
        className="flex items-center gap-3 rounded-grande bg-secondary py-2 pr-2 pl-4 text-secondary-foreground"
      >
        <Icon name="check_circle" fill className="text-primary" />
        <span className="min-w-0 flex-1">
          <b className="block text-corpo font-semibold wrap-break-word">
            {contato.nome || "Contato do negócio"}
          </b>
          <span className="num block text-corpo-p">{formatarTelefone(contato.telefone)}</span>
        </span>
        <BotaoIcone icone="close" rotulo="Tirar o contato" onClick={() => aoMudar(null)} />
      </div>
    )
  }

  const mostrado = erro !== "" ? erro : (erroDoEnvio ?? "")
  return (
    <section
      aria-label="Contato do negócio"
      className="grid gap-3 rounded-folha bg-secondary p-4 text-secondary-foreground"
    >
      <div>
        <h2 className="disp text-titulo-3">Contato do negócio</h2>
        <p className="mt-1 text-corpo-p">
          {perdeu
            ? "Escolha de novo: o número não fica guardado no rascunho."
            : "É por ele que as famílias chamam. Só o que você escolher, nunca a agenda toda."}
        </p>
      </div>
      {agenda !== null && (
        <div className="flex flex-wrap gap-2">
          <Botao type="button" icone="person_add" onClick={() => void escolher()}>
            Escolher contato
          </Botao>
          <Botao
            type="button"
            variante="texto"
            icone="edit"
            aria-expanded={digitando}
            onClick={() => {
              setErro("")
              setDigitando(true)
            }}
          >
            Digitar ou colar
          </Botao>
        </div>
      )}
      {digitando && (
        <>
          <AreaDeTexto
            aria-label="Telefone ou contato copiado do WhatsApp"
            aria-invalid={mostrado !== ""}
            aria-describedby={mostrado === "" ? undefined : idDoErro}
            value={texto}
            maxLength={5000}
            placeholder="Digite o número com DDD, ou cole a mensagem"
            className="min-h-20"
            onChange={(evento) => {
              const novo = evento.target.value
              setErro("")
              setTexto(novo)
              /* colou de uma vez: já lê. Digitando, espera o botão */
              if (novo.length - texto.length > 7) tentar(novo)
            }}
            onKeyDown={(evento) => evento.stopPropagation()}
          />
          <div className="flex flex-wrap gap-2">
            <Botao
              type="button"
              variante="tonal"
              disabled={texto.trim() === ""}
              onClick={() => tentar(texto)}
            >
              Usar este contato
            </Botao>
            <Botao type="button" variante="texto" onClick={() => arquivo.current?.click()}>
              Abrir arquivo de contato
            </Botao>
          </div>
        </>
      )}
      <input
        ref={arquivo}
        hidden
        type="file"
        aria-label="Arquivo de contato"
        accept=".vcf,text/vcard,text/x-vcard"
        onChange={(evento) => {
          const escolhido = evento.target.files?.[0]
          evento.target.value = ""
          if (escolhido === undefined) return
          if (escolhido.size > ARQUIVO_DE_CONTATO_MAX) {
            setErro("Escolha o arquivo de um contato só.")
            return
          }
          void escolhido.text().then(tentar, () => setErro("O arquivo não abriu. Cole o contato."))
        }}
      />
      {mostrado !== "" && (
        <div id={idDoErro}>
          <ErroDoCampo>{mostrado}</ErroDoCampo>
        </div>
      )}
    </section>
  )
}
