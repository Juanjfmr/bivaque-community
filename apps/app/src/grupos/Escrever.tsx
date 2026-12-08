import { useEffect, useRef, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  anexarFotoAoGrupo,
  type GrupoReal,
  type PerguntaDoGrupo,
  type PublicacaoCriada,
  perguntarNoGrupo,
  publicarNoGrupo,
} from "@/lib/dados/grupos"
import {
  excluirRascunhoDoGrupo,
  guardarRascunhoDoGrupo,
  lerRascunhosDoGrupo,
} from "@/lib/grupos-locais"
import { SeletorDeFoto } from "@/lib/nativo/SeletorDeFoto"
import { useSobreposicaoDaEntrada } from "@/lib/navegacao/react"
import { Botao as BotaoPeca } from "@/src/pecas/pecas"
import {
  AVISO_DA_CIDADE,
  corpoDaPergunta,
  errosDaPerguntaDoGrupo,
  perguntaValida,
  podePerguntar,
} from "./pergunta"
import { type Recusa, recusaAoPublicar } from "./publicacao"

type Foto = { caminho: string; previa: string }

/** Limite de caracteres da publicação; o servidor recusa fora dele. */
export const LIMITE_DO_TEXTO = 2000

/**
 * O compositor de publicação do grupo.
 *
 * O envio não sai da tela: a publicação entra na lista do grupo e recebe o
 * foco (`aoPublicar`), sem passar pela página da publicação. A recusa do
 * servidor é traduzida em frase com próximo passo (`recusaAoPublicar`) — o
 * texto e as fotos continuam no compositor, aberto, para a pessoa corrigir ou
 * tentar de novo.
 *
 * Em grupo Aberto o compositor também pergunta (RUN-178): a pergunta é uma
 * linha de origem dupla no banco — nasce no grupo e aparece nas Indicações da
 * cidade com o nome dele — e por isso não tem foto.
 */
export function Escrever({
  grupo,
  cidade,
  aoPublicar,
  aoPerguntar,
}: {
  grupo: GrupoReal
  cidade: string
  aoPublicar: (criada: PublicacaoCriada) => void
  aoPerguntar: (pergunta: PerguntaDoGrupo) => void
}) {
  const { aberto, aoMudarAberto: setAberto } = useSobreposicaoDaEntrada("grupo-escrever")
  const [texto, setTexto] = useState("")
  const [tipo, setTipo] = useState<"publicacao" | "pergunta">("publicacao")
  const [titulo, setTitulo] = useState("")
  const [assunto, setAssunto] = useState("")
  const [fotos, setFotos] = useState<readonly Foto[]>([])
  const [rascunhos, setRascunhos] = useState<readonly string[]>([])
  const [erro, setErro] = useState("")
  // O erro do texto e o da foto ficam no campo que os originou, não no rodapé.
  const [erroDoTexto, setErroDoTexto] = useState("")
  const [erroDaFoto, setErroDaFoto] = useState("")
  const [erroDaPergunta, setErroDaPergunta] = useState("")
  const [recusa, setRecusa] = useState<Recusa | null>(null)
  // Depois de publicar, quem decide o foco é a tela do grupo (a publicação nova
  // ou este botão): o diálogo não devolve o foco por conta própria.
  const publicou = useRef(false)
  const [ocupado, setOcupado] = useState(false)
  // O limite é dito antes do envio: texto que o servidor recusaria não sai.
  const [avisoDoLimite, setAvisoDoLimite] = useState(false)
  const [enviandoFoto, setEnviandoFoto] = useState(false)
  const leitor = useRef<FileReader | null>(null)
  const [controle] = useState(() => new AbortController())
  useEffect(() => {
    setRascunhos(lerRascunhosDoGrupo(cidade, grupo.id))
  }, [cidade, grupo.id])
  useEffect(
    () => () => {
      leitor.current?.abort()
      controle.abort()
    },
    [controle],
  )
  async function anexar(arquivos: readonly File[]) {
    if (enviandoFoto || ocupado) return
    setErro("")
    setErroDaFoto("")
    if (fotos.length + arquivos.length > 4) {
      setErroDaFoto("Escolha até quatro fotos por publicação.")
      return
    }
    setEnviandoFoto(true)
    try {
      for (const arquivo of arquivos) {
        if (
          !["image/jpeg", "image/png", "image/webp"].includes(arquivo.type) ||
          arquivo.size > 5 * 1024 * 1024
        ) {
          throw new Error("Escolha fotos JPEG, PNG ou WebP de até 5 MB.")
        }
        const previa = await new Promise<string>((resolve, reject) => {
          const leitura = new FileReader()
          leitor.current = leitura
          leitura.onload = () =>
            typeof leitura.result === "string"
              ? resolve(leitura.result)
              : reject(new Error("Não foi possível ler a foto."))
          leitura.onerror = () => reject(new Error("Não foi possível ler a foto."))
          leitura.onabort = () => reject(new DOMException("Cancelado", "AbortError"))
          leitura.readAsDataURL(arquivo)
        })
        const caminho = await anexarFotoAoGrupo(grupo.id, previa, { signal: controle.signal })
        if (!controle.signal.aborted) setFotos((atuais) => [...atuais, { caminho, previa }])
      }
    } catch (falha: unknown) {
      if (!controle.signal.aborted)
        setErroDaFoto(
          falha instanceof FalhaDaApi
            ? "Não foi possível enviar a foto. Escolha uma imagem válida e tente de novo."
            : falha instanceof Error
              ? falha.message
              : "Não foi possível enviar a foto.",
        )
    } finally {
      if (!controle.signal.aborted) setEnviandoFoto(false)
    }
  }
  async function publicar() {
    if (ocupado || enviandoFoto) return
    setAvisoDoLimite(false)
    setErroDoTexto("")
    if (tipo === "pergunta") {
      const escrita = corpoDaPergunta({ titulo, assunto })
      const erros = errosDaPerguntaDoGrupo(escrita)
      if (!perguntaValida(escrita)) {
        setRecusa(null)
        setErroDaPergunta(erros.titulo ?? erros.assunto ?? "Revise a pergunta antes de publicar.")
        return
      }
      setOcupado(true)
      setErro("")
      setErroDaPergunta("")
      setRecusa(null)
      try {
        const criada = await perguntarNoGrupo(grupo.id, escrita, { signal: controle.signal })
        if (controle.signal.aborted) return
        setTitulo("")
        setAssunto("")
        setAberto(false)
        aoPerguntar(criada)
      } catch (falha: unknown) {
        if (!controle.signal.aborted) setRecusa(recusaAoPublicar(falha))
      } finally {
        if (!controle.signal.aborted) setOcupado(false)
      }
      return
    }
    const escrito = texto.trim()
    if (escrito.length < 1) {
      setRecusa(null)
      setErroDoTexto("Escreva alguma coisa antes de publicar.")
      return
    }
    if (escrito.length > LIMITE_DO_TEXTO) {
      setRecusa(null)
      setAvisoDoLimite(true)
      return
    }
    setOcupado(true)
    setErro("")
    setRecusa(null)
    try {
      const criada = await publicarNoGrupo(
        grupo.id,
        { texto, fotos: fotos.map((foto) => foto.caminho) },
        { signal: controle.signal },
      )
      if (controle.signal.aborted) return
      const indice = rascunhos.indexOf(texto)
      if (indice >= 0) {
        const lista = excluirRascunhoDoGrupo(cidade, grupo.id, indice)
        if (lista) setRascunhos(lista)
      }
      setTexto("")
      setFotos([])
      // A sobreposição se fecha sem `history.back()`: o compositor é o que
      // abriu esta entrada, e voltar demais tiraria a pessoa do grupo.
      publicou.current = true
      setAberto(false)
      aoPublicar(criada)
    } catch (falha: unknown) {
      if (!controle.signal.aborted) setRecusa(recusaAoPublicar(falha))
    } finally {
      if (!controle.signal.aborted) setOcupado(false)
    }
  }
  function salvar() {
    const lista = guardarRascunhoDoGrupo(cidade, grupo.id, texto)
    if (lista === "limite") {
      setErro(
        "Limite de 10 rascunhos neste grupo atingido. Exclua um antes de salvar outro. Seu texto continua no formulário.",
      )
      return
    }
    if (!lista) {
      setErro("Informe 10 a 2000 caracteres e verifique o armazenamento da sessão.")
      return
    }
    setRascunhos(lista)
    setErro("")
    setAberto(false)
  }
  function tentarDeNovo() {
    setRecusa(null)
    void publicar()
  }
  const passouDoLimite = texto.length > LIMITE_DO_TEXTO || avisoDoLimite
  return (
    <section
      data-compositor-grupo="sim"
      className="grid min-w-0 gap-2 rounded-2xl bg-(--surface-container) p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b className="text-sm">Publicações do grupo</b>
        <BotaoPeca
          tom="principal"
          icone="edit_square"
          data-acao="escrever-grupo"
          onClick={() => setAberto(true)}
        >
          Escrever
        </BotaoPeca>
      </div>
      {rascunhos.length === 0 ? (
        <small className="text-xs text-(--on-surface-variant)">
          Escreva para conversar com os membros do grupo.
        </small>
      ) : (
        <div data-rascunhos-grupo="sim" className="grid gap-2">
          <small>Seus rascunhos — não publicados ({rascunhos.length})</small>
          {rascunhos.map((rascunho, indice) => (
            <article
              key={rascunho}
              data-rascunho-grupo="sim"
              className="grid gap-2 rounded-xl bg-(--surface-lowest) p-3"
            >
              <p className="whitespace-pre-wrap break-words text-sm">{rascunho}</p>
              <div className="flex justify-end gap-2">
                <Botao
                  tom="texto"
                  onClick={() => {
                    setTexto(rascunho)
                    setRecusa(null)
                    setAberto(true)
                  }}
                >
                  Continuar
                </Botao>
                <Botao
                  tom="texto"
                  data-acao="excluir-rascunho-grupo"
                  onClick={() => {
                    const lista = excluirRascunhoDoGrupo(cidade, grupo.id, indice)
                    if (lista) setRascunhos(lista)
                    else setErro("Não foi possível excluir o rascunho.")
                  }}
                >
                  Excluir
                </Botao>
              </div>
            </article>
          ))}
        </div>
      )}
      {recusa !== null && !aberto ? (
        <p role="alert" className="text-sm text-(--destructive)">
          {recusa.frase}
        </p>
      ) : null}
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent
          data-dialogo="escrever-grupo"
          className="max-h-[90svh] overflow-y-auto"
          onCloseAutoFocus={(evento) => {
            if (!publicou.current) return
            publicou.current = false
            evento.preventDefault()
          }}
        >
          <DialogTitle>Escrever no grupo</DialogTitle>
          <DialogDescription className="break-words">
            A publicação será lida por quem tem acesso a {grupo.nome}. As fotos são tratadas para
            remover a localização.
          </DialogDescription>
          {podePerguntar(grupo) ? (
            <fieldset data-tipo-grupo="sim" className="grid gap-2">
              <legend className="text-sm font-medium">O que você quer escrever?</legend>
              <div className="flex flex-wrap gap-2">
                <Botao
                  tom={tipo === "publicacao" ? "tonal" : "contornado"}
                  aria-pressed={tipo === "publicacao"}
                  disabled={ocupado}
                  onClick={() => setTipo("publicacao")}
                >
                  Publicação
                </Botao>
                <Botao
                  tom={tipo === "pergunta" ? "tonal" : "contornado"}
                  aria-pressed={tipo === "pergunta"}
                  disabled={ocupado}
                  onClick={() => setTipo("pergunta")}
                >
                  Pergunta
                </Botao>
              </div>
            </fieldset>
          ) : null}
          {tipo === "pergunta" ? (
            <div className="grid gap-2">
              <div className="grid gap-1.5">
                <label htmlFor="titulo-pergunta-grupo" className="text-sm font-medium">
                  Sua pergunta
                </label>
                <Textarea
                  id="titulo-pergunta-grupo"
                  value={titulo}
                  onChange={(evento) => {
                    setTitulo(evento.target.value)
                    setErroDaPergunta("")
                  }}
                  aria-invalid={erroDaPergunta === "" ? undefined : true}
                  aria-describedby="titulo-pergunta-grupo-contagem titulo-pergunta-grupo-erro"
                  className="min-h-24 rounded-xl"
                />
                <p
                  id="titulo-pergunta-grupo-contagem"
                  className="text-xs text-(--muted-foreground)"
                >
                  {titulo.trim().length}/300 caracteres
                </p>
                <p
                  id="titulo-pergunta-grupo-erro"
                  aria-live="polite"
                  className="text-sm text-(--destructive)"
                >
                  {erroDaPergunta}
                </p>
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="assunto-pergunta-grupo" className="text-sm font-medium">
                  Assunto (opcional)
                </label>
                <input
                  id="assunto-pergunta-grupo"
                  value={assunto}
                  maxLength={60}
                  onChange={(evento) => setAssunto(evento.target.value)}
                  className="min-h-11 rounded-xl border border-(--outline-variant) bg-(--surface-lowest) px-3 text-sm"
                />
              </div>
              <p
                data-aviso-cidade="sim"
                className="rounded-xl bg-(--secondary-container) px-3 py-2 text-sm"
              >
                {AVISO_DA_CIDADE}
              </p>
            </div>
          ) : (
            <div className="grid gap-1.5">
              <label htmlFor="texto-grupo" className="text-sm font-medium">
                Sua publicação
              </label>
              <Textarea
                id="texto-grupo"
                value={texto}
                onChange={(evento) => {
                  const valor = evento.target.value
                  setTexto(valor)
                  setErroDoTexto("")
                  if (valor.trim().length <= LIMITE_DO_TEXTO) setAvisoDoLimite(false)
                }}
                aria-invalid={passouDoLimite || erroDoTexto !== "" ? true : undefined}
                aria-describedby="texto-grupo-contagem texto-grupo-erro"
                className="min-h-24 rounded-xl"
              />
              <p id="texto-grupo-contagem" className="text-xs text-(--muted-foreground)">
                {texto.length}/{LIMITE_DO_TEXTO} caracteres
              </p>
              <p id="texto-grupo-erro" aria-live="polite" className="text-sm text-(--destructive)">
                {passouDoLimite
                  ? `Sua publicação tem ${texto.length} caracteres; o limite é ${LIMITE_DO_TEXTO}. Encurte o texto para publicar — ele continua aqui.`
                  : erroDoTexto}
              </p>
            </div>
          )}
          <p className="text-sm">
            {grupo.regras || "O grupo ainda não informou regras sobre fotos."}
          </p>
          {tipo === "pergunta" ? null : (
            <>
              <label className="grid min-w-0 gap-2 text-sm" htmlFor="texto-grupo-fotos">
                Adicionar fotos (até 4, de até 5 MB)
                <SeletorDeFoto
                  id="texto-grupo-fotos"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={ocupado || enviandoFoto || fotos.length >= 4}
                  aria-describedby="texto-grupo-fotos-erro"
                  aria-invalid={erroDaFoto === "" ? undefined : true}
                  onChange={(evento) => {
                    const arquivos = Array.from(evento.currentTarget.files ?? [])
                    evento.currentTarget.value = ""
                    void anexar(arquivos)
                  }}
                  className="min-h-11 w-full min-w-0"
                />
              </label>
              <p
                id="texto-grupo-fotos-erro"
                aria-live="polite"
                className="text-sm text-(--destructive)"
              >
                {erroDaFoto}
              </p>
              {enviandoFoto ? <p role="status">Enviando foto…</p> : null}
              <div className="grid grid-cols-2 gap-2">
                {fotos.map((foto, indice) => (
                  <div key={foto.caminho} className="grid gap-1">
                    <img
                      src={foto.previa}
                      alt={`Foto ${indice + 1} escolhida para a publicação`}
                      className="h-28 w-full max-w-full rounded-xl object-cover"
                    />
                    <Botao
                      tom="texto"
                      disabled={ocupado}
                      onClick={() =>
                        setFotos((atuais) => atuais.filter((item) => item.caminho !== foto.caminho))
                      }
                    >
                      Remover foto {indice + 1}
                    </Botao>
                  </div>
                ))}
              </div>
            </>
          )}
          {recusa !== null ? (
            <div
              role="alert"
              data-recusa={recusa.tipo}
              className="grid gap-2 rounded-xl bg-(--surface-low) p-3 text-sm"
            >
              <p>{recusa.frase}</p>
              {recusa.tipo === "recuperavel" ? (
                <Botao tom="tonal" icone="refresh" disabled={ocupado} onClick={tentarDeNovo}>
                  Tentar de novo
                </Botao>
              ) : null}
              {recusa.tipo === "recusa" && recusa.tentavel ? (
                <small className="text-(--on-surface-variant)">
                  {tipo === "pergunta"
                    ? "Sua pergunta continua aqui."
                    : "Seu texto e suas fotos continuam aqui."}
                </small>
              ) : null}
            </div>
          ) : null}
          {erro ? (
            <p role="alert" className="text-sm text-(--destructive)">
              {erro}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Botao tom="texto" onClick={() => setAberto(false)}>
              Cancelar
            </Botao>
            {tipo === "pergunta" ? null : (
              <Botao
                tom="contornado"
                data-acao="salvar-rascunho-grupo"
                disabled={ocupado || enviandoFoto}
                onClick={salvar}
              >
                Salvar rascunho
              </Botao>
            )}
            <Botao
              disabled={
                ocupado ||
                enviandoFoto ||
                (tipo === "pergunta"
                  ? !perguntaValida(corpoDaPergunta({ titulo, assunto }))
                  : texto.trim().length < 1 || texto.trim().length > LIMITE_DO_TEXTO)
              }
              onClick={() => void publicar()}
            >
              {ocupado ? "Publicando…" : tipo === "pergunta" ? "Perguntar à cidade" : "Publicar"}
            </Botao>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
