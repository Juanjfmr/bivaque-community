import { useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { publicarPergunta } from "@/lib/dados/criar"
import { excluirPergunta, TOPICOS_DAS_PERGUNTAS } from "@/lib/dados/perguntas"
import {
  AreaDeTexto,
  Botao,
  BotaoIcone,
  Campo,
  Chip,
  Folha,
  FolhaCabecalho,
  Formulario,
  Pilulas,
  RodapeFormulario,
  TEXTOS,
  useAvisos,
  useDisposicao,
} from "@/src/ds"
import { desfazerPublicacao } from "@/src/navegacao/desfazer-publicacao"
import { relerPerguntas } from "@/src/perguntas/consulta"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { mensagemDaFalha } from "@/src/perguntas/estado"
import {
  dadosDaPergunta,
  errosDoFormularioDaPergunta,
  MINIMO_DA_PERGUNTA,
} from "@/src/perguntas/formulario"
import { aposExcluirPergunta, aposPublicarPergunta, voltarDaTela } from "@/src/perguntas/navegacao"
import { caminhoDaPergunta } from "@/src/perguntas/perfil"
import {
  acompanharApagamentoDoRascunhoPerguntar,
  apagarRascunhoPerguntar,
  guardarRascunhoPerguntar,
  lerRascunhoPerguntar,
} from "@/src/perguntas/rascunho"
import { assuntoSugerido, COMECOS_DA_PERGUNTA, ehPedido } from "@/src/perguntas/sugestoes"
import { escopoDaConta } from "@/src/sessao/cache"
import { Comunidade } from "@/src/telas/Comunidade"
import { useBairroDaConta } from "@/src/voce/consulta"
import { TalvezJaTenhaResposta } from "./TalvezJaTenhaResposta"

function topicosValidos(): readonly string[] {
  return TOPICOS_DAS_PERGUNTAS.map((topico) => topico.id)
}

/** Perguntar à cidade: título (8 a 300), detalhes (até 60), assunto e rascunho por conta. */
function FormularioDaPergunta({
  origem,
  cabecalho,
}: {
  origem: unknown
  cabecalho: (titulo: string, descricao: string) => ReactNode
}) {
  const navegar = useNavigate()
  const router = useRouter()
  const cliente = useQueryClient()
  const avisar = useAvisos()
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
    topicosValidos().includes(inicial.topico) ? inicial.topico : "",
  )
  const [detalhar, setDetalhar] = useState(inicial.texto !== "")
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
        setTopico("")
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
        setTopico((atual) => (atual === salvo.topico ? "" : atual))
      }),
    [escopo],
  )

  const conta = useBairroDaConta()
  const cidade = conta.data?.cidade ?? ""
  const campo = useRef<HTMLDivElement>(null)
  // Assunto vazio é o app sugerindo pelo texto; a escolha da pessoa vale mais.
  const assunto = topico || assuntoSugerido(titulo) || "outros"
  const procura = ehPedido(titulo)
  const erros = errosDoFormularioDaPergunta({ titulo, texto, topico: assunto })
  const vazia = titulo.trim() === ""
  const bloqueado = vazia || erros.titulo !== undefined || erros.texto !== undefined
  const motivo = vazia
    ? ""
    : titulo.trim().length < MINIMO_DA_PERGUNTA
      ? "Conte um pouco mais para as famílias entenderem."
      : (erros.titulo ?? erros.texto ?? "")

  const comecar = (comeco: string) => {
    setTitulo(comeco)
    const area = campo.current?.querySelector("textarea")
    area?.focus()
    requestAnimationFrame(() => area?.setSelectionRange(comeco.length, comeco.length))
  }

  const enviar = () => {
    if (bloqueado || guarda.ocupado()) return
    const rascunhoEnviado = { titulo, texto, topico }
    setErro("")
    setEnviando(true)
    void guarda
      .executar(() => publicarPergunta(dadosDaPergunta({ titulo, texto, topico: assunto })))
      .then((resultado) => {
        setEnviando(false)
        if (resultado.tipo === "enviado") {
          apagarRascunhoPerguntar(escopo, undefined, rascunhoEnviado)
          void relerPerguntas(cliente, escopo)
          const publicada = resultado.valor
          avisar({
            texto: procura ? "Pedido publicado." : "Pergunta publicada.",
            desfazer: () =>
              void desfazerPublicacao({
                excluir: () => excluirPergunta(publicada),
                sair: () =>
                  aposExcluirPergunta({
                    router,
                    cliente,
                    escopo,
                    perguntaId: publicada,
                    origem,
                    aindaNaTela: router.state.location.pathname === caminhoDaPergunta(publicada),
                  }),
                avisar,
                desfeito: procura ? "Pedido retirado." : "Pergunta retirada.",
                mensagem: (falha) => mensagemDaFalha(falha, "excluir"),
              }),
          })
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
          rotulo={procura ? "Publicar pedido" : TEXTOS.acoes.publicarPergunta}
          motivo={motivo}
          bloqueado={bloqueado}
          enviando={enviando}
        />
      }
    >
      {cabecalho(
        procura ? "Dizer o que você procura" : "Fazer uma pergunta",
        `As famílias ${cidade === "" ? "da cidade" : `de ${cidade}`} respondem. Seu nome aparece com a pergunta.`,
      )}
      <div className="flex flex-col gap-4 px-6 pt-2" ref={campo}>
        <Campo
          id="perguntar-titulo"
          rotulo={procura ? "O que você procura" : "Sua pergunta"}
          ajuda={vazia ? undefined : "Rascunho salvo"}
          contador={titulo.length > 240 ? `${titulo.length} de 300` : undefined}
        >
          <AreaDeTexto
            autoFocus
            value={titulo}
            maxLength={300}
            enterKeyHint="next"
            onChange={(ev) => setTitulo(ev.target.value)}
            placeholder="Ex.: alguém indica eletricista que atenda no sábado?"
            className="min-h-24 resize-none"
          />
        </Campo>

        {titulo === "" && (
          // biome-ignore lint/a11y/useSemanticElements: atalhos de texto, não campos de um conjunto
          <div
            role="group"
            aria-label="Começar a pergunta"
            className="sem-barra -mx-6 flex gap-2 overflow-x-auto px-6 py-1"
          >
            {COMECOS_DA_PERGUNTA.map((comeco) => (
              <Chip key={comeco} claro onClick={() => comecar(comeco)}>
                {comeco.trim()}…
              </Chip>
            ))}
          </div>
        )}

        <TalvezJaTenhaResposta texto={titulo} />

        {detalhar ? (
          <Campo
            id="perguntar-detalhes"
            rotulo="Detalhes"
            opcional
            erro={erros.texto}
            contador={texto !== "" ? `${texto.length} de 60` : undefined}
          >
            <AreaDeTexto
              autoFocus={inicial.texto === ""}
              value={texto}
              maxLength={60}
              onChange={(ev) => setTexto(ev.target.value)}
              placeholder="Dia, bairro ou o que já tentou"
              className="min-h-20 resize-none"
            />
          </Campo>
        ) : (
          <Botao
            variante="texto"
            icone="add"
            className="-ml-3 self-start"
            onClick={() => setDetalhar(true)}
          >
            Adicionar detalhes
          </Botao>
        )}

        {!vazia && (
          <fieldset className="min-w-0">
            <legend className="mb-2 text-corpo-p font-semibold">Assunto</legend>
            <Pilulas
              ops={TOPICOS_DAS_PERGUNTAS.map((opcao) => [opcao.id, opcao.rotulo])}
              valor={assunto}
              onChange={setTopico}
              rotulo="Assunto"
              className="-mx-6 px-6"
            />
          </fieldset>
        )}

        {erro !== "" && (
          <p role="alert" className="text-corpo-p text-fechado">
            {erro}
          </p>
        )}
      </div>
    </Formulario>
  )
}

/**
 * Perguntar (`/perguntar`): no celular é uma folha por cima da Comunidade; no
 * computador é uma página. Fechar volta para onde a pessoa estava.
 */
export function Perguntar() {
  const localizacao = useLocation()
  const router = useRouter()
  const disposicao = useDisposicao()
  const origem = (localizacao.state as { origem?: unknown }).origem
  const voltar = () => void voltarDaTela(router, origem)
  if (disposicao.umaColuna) {
    return (
      <>
        <div inert>
          <Comunidade />
        </div>
        <Folha aberta onFechar={voltar}>
          <FormularioDaPergunta
            origem={origem}
            cabecalho={(titulo, descricao) => (
              <FolhaCabecalho titulo={titulo} descricao={descricao} />
            )}
          />
        </Folha>
      </>
    )
  }
  return (
    <div className="mx-auto w-full max-w-2xl min-w-0">
      <FormularioDaPergunta
        origem={origem}
        cabecalho={(titulo, descricao) => (
          <header className="flex items-start gap-2 py-2">
            <BotaoIcone icone="arrow_back" rotulo="Voltar" onClick={voltar} />
            <div className="min-w-0 flex-1 pt-2">
              <h1 className="disp text-titulo-2">{titulo}</h1>
              <p className="text-corpo-p text-muted-foreground">{descricao}</p>
            </div>
          </header>
        )}
      />
    </div>
  )
}
