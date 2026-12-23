import { useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { publicarPergunta } from "@/lib/dados/criar"
import { TOPICOS_DAS_PERGUNTAS } from "@/lib/dados/perguntas"
import { useBusca } from "@/src/busca/consulta"
import { termoAceito } from "@/src/busca/termo-url"
import {
  AreaDeTexto,
  Botao,
  BotaoIcone,
  Campo,
  contar,
  Esqueleto,
  Formulario,
  LinhaAjuste,
  Lista,
  Pilulas,
  RodapeFormulario,
  TEXTOS,
  TituloSecao,
  useAvisos,
  useDisposicao,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { mensagemDaFalha, pausadaSemDado } from "@/src/perguntas/estado"
import { dadosDaPergunta, errosDoFormularioDaPergunta } from "@/src/perguntas/formulario"
import { abrirPergunta, aposPublicarPergunta, voltarDaTela } from "@/src/perguntas/navegacao"
import {
  acompanharApagamentoDoRascunhoPerguntar,
  apagarRascunhoPerguntar,
  guardarRascunhoPerguntar,
  lerRascunhoPerguntar,
} from "@/src/perguntas/rascunho"
import { escopoDaConta } from "@/src/sessao/cache"
import { SemConexao } from "./Estados"

function topicosValidos(): readonly string[] {
  return TOPICOS_DAS_PERGUNTAS.map((topico) => topico.id)
}

/** Perguntar à cidade: título (8 a 300), detalhes (até 60), assunto e rascunho por conta. */
function FormularioDaPergunta({ origem }: { origem: unknown }) {
  const navegar = useNavigate()
  const cliente = useQueryClient()
  const avisar = useAvisos()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const escopo = escopoDaConta()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "publicar"))).current
  const montado = useRef(true)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const [inicial] = useState(() => lerRascunhoPerguntar(escopo))
  const [titulo, setTitulo] = useState(inicial.titulo)
  const [texto, setTexto] = useState(inicial.texto)
  const [topico, setTopico] = useState(() =>
    topicosValidos().includes(inicial.topico) ? inicial.topico : "outros",
  )
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const ultimoRascunho = useRef(inicial)
  const jaSalvou = useRef(false)

  useEffect(() => {
    const rascunho = { titulo, texto, topico }
    if (!jaSalvou.current) {
      jaSalvou.current = true
      const atual = lerRascunhoPerguntar(escopo)
      if (atual.titulo === "" && atual.texto === "" && (titulo !== "" || texto !== "")) {
        ultimoRascunho.current = { titulo: "", texto: "", topico: "" }
        setTitulo("")
        setTexto("")
        setTopico("outros")
        return
      }
    }
    ultimoRascunho.current = rascunho
    guardarRascunhoPerguntar(escopo, rascunho)
  }, [escopo, titulo, texto, topico])

  useEffect(
    () =>
      acompanharApagamentoDoRascunhoPerguntar(escopo, () => {
        const salvo = ultimoRascunho.current
        setTitulo((atual) => (atual === salvo.titulo ? "" : atual))
        setTexto((atual) => (atual === salvo.texto ? "" : atual))
        setTopico((atual) => (atual === salvo.topico ? "outros" : atual))
      }),
    [escopo],
  )

  const aceito = termoAceito(titulo) ?? ""
  const [termo, setTermo] = useState(aceito)
  useEffect(() => {
    if (aceito === "") {
      setTermo("")
      return
    }
    const relogio = window.setTimeout(() => setTermo(aceito), 350)
    return () => window.clearTimeout(relogio)
  }, [aceito])
  const busca = useBusca(termo)
  const parecidas = busca.data?.perguntas.slice(0, 3) ?? []
  const consultaEmDia = termo !== "" && termo === aceito
  const parecidasPausada = consultaEmDia && pausadaSemDado(busca)
  const parecidasCarregando =
    aceito !== "" && !parecidasPausada && (!consultaEmDia || busca.isPending)
  const parecidasComErro = consultaEmDia && !parecidasPausada && busca.isError
  const parecidasProntas = consultaEmDia && busca.isSuccess && parecidas.length > 0
  const mostrarParecidas =
    aceito !== "" &&
    (parecidasCarregando || parecidasComErro || parecidasProntas || parecidasPausada)

  const erros = errosDoFormularioDaPergunta({ titulo, texto, topico })
  const bloqueado = titulo.trim() === "" || erros.titulo !== undefined || erros.texto !== undefined
  const motivo =
    titulo.trim() === ""
      ? "Escreva o que você quer perguntar às famílias."
      : (erros.titulo ?? erros.texto ?? "")

  const abrirPerguntaParecida = (id: string) => {
    void abrirPergunta({ navegar, id, origem: "/perguntar" })
  }

  const enviar = () => {
    if (bloqueado || guarda.ocupado()) return
    const rascunhoEnviado = { titulo, texto, topico }
    setErro("")
    setEnviando(true)
    void guarda
      .executar(() => publicarPergunta(dadosDaPergunta({ titulo, texto, topico })))
      .then((resultado) => {
        setEnviando(false)
        if (resultado.tipo === "enviado") {
          apagarRascunhoPerguntar(escopo, undefined, rascunhoEnviado)
          void cliente.invalidateQueries({ queryKey: ["perguntas", escopo] })
          avisar({ texto: "Pergunta publicada." })
          void aposPublicarPergunta({
            navegar,
            id: resultado.valor,
            origem,
            aindaNaTela: montado.current,
          })
        } else if (resultado.tipo === "falha") {
          setErro(mensagemDaFalha(resultado.falha, "publicar"))
        }
      })
  }

  return (
    <Formulario
      onSubmit={enviar}
      rodape={
        <RodapeFormulario
          rotulo={TEXTOS.acoes.publicarPergunta}
          motivo={motivo}
          bloqueado={bloqueado}
          enviando={enviando}
        />
      }
    >
      <div className={cn("grid gap-4 px-4 pt-2", emColuna && "mx-auto w-full max-w-2xl")}>
        <p className="text-corpo text-muted-foreground">
          As famílias da cidade respondem. Quem responde aparece com o nome público.
        </p>
        <Campo
          id="perguntar-titulo"
          rotulo="Sua pergunta"
          erro={titulo.trim() === "" ? undefined : erros.titulo}
          contador={titulo !== "" ? `${titulo.length}/300` : undefined}
        >
          <AreaDeTexto
            autoFocus
            value={titulo}
            maxLength={300}
            onChange={(ev) => setTitulo(ev.target.value)}
            placeholder="Ex.: eletricista que atende no sábado?"
            className="min-h-24"
          />
        </Campo>

        {mostrarParecidas && (
          <section aria-label="Perguntas parecidas">
            <TituloSecao titulo="Talvez já tenha resposta" />
            {parecidasCarregando && <Esqueleto variante="linha" />}
            {parecidasPausada && (
              <SemConexao tentar={() => void busca.refetch()} className="mt-2" />
            )}
            {parecidasComErro && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p role="alert" className="text-corpo-p text-muted-foreground">
                  Não foi possível buscar perguntas parecidas.
                </p>
                <Botao variante="texto" tamanho="p" onClick={() => void busca.refetch()}>
                  {TEXTOS.acoes.tentarDeNovo}
                </Botao>
              </div>
            )}
            {parecidasProntas && (
              <Lista variante="linhas">
                {parecidas.map((pergunta) => (
                  <LinhaAjuste
                    key={pergunta.id}
                    icone="forum"
                    titulo={pergunta.title}
                    desc={
                      pergunta.respostas > 0
                        ? contar(pergunta.respostas, "resposta", "respostas")
                        : "Sem resposta ainda"
                    }
                    onClick={() => abrirPerguntaParecida(pergunta.id)}
                  />
                ))}
              </Lista>
            )}
          </section>
        )}

        <Campo
          id="perguntar-detalhes"
          rotulo="Detalhes"
          opcional
          ajuda="Até 60 caracteres."
          erro={erros.texto}
          contador={texto !== "" ? `${texto.length}/60` : undefined}
        >
          <AreaDeTexto
            value={texto}
            maxLength={60}
            onChange={(ev) => setTexto(ev.target.value)}
            placeholder="Bairro, dia ou o que já tentou"
            className="min-h-20"
          />
        </Campo>

        <fieldset className="min-w-0">
          <legend className="mb-2 text-corpo-p font-semibold">Assunto</legend>
          <Pilulas
            ops={TOPICOS_DAS_PERGUNTAS.map((topicoDaLista) => [
              topicoDaLista.id,
              topicoDaLista.rotulo,
            ])}
            valor={topico}
            onChange={setTopico}
            rotulo="Assunto"
            className="-mx-4 flex-wrap"
          />
        </fieldset>

        {erro !== "" && (
          <p role="alert" className="text-corpo-p text-fechado">
            {erro}
          </p>
        )}
      </div>
    </Formulario>
  )
}

export function Perguntar() {
  const localizacao = useLocation()
  const router = useRouter()
  const disposicao = useDisposicao()
  const origem = (localizacao.state as { origem?: unknown }).origem
  return (
    <div className="-mx-4 min-w-0">
      <header
        className={cn(
          "flex items-center gap-2 px-2 py-2",
          !disposicao.umaColuna && "mx-auto w-full max-w-2xl",
        )}
      >
        <BotaoIcone
          icone="arrow_back"
          rotulo="Voltar"
          onClick={() => void voltarDaTela(router, origem)}
        />
        <h1 className="disp min-w-0 flex-1 text-titulo-2">Fazer uma pergunta</h1>
      </header>
      <FormularioDaPergunta origem={origem} />
    </div>
  )
}
