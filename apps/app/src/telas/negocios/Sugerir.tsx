import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { CIDADE_ATUAL, lerCidadeConsulta } from "@/lib/dados/cidade"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { useBusca } from "@/src/busca/consulta"
import { termoAceito } from "@/src/busca/termo-url"
import {
  Botao,
  BotaoIcone,
  Campo,
  CampoFoto,
  Entrada,
  ErroDoCampo,
  Esqueleto,
  Folha,
  FolhaCabecalho,
  Icon,
  proximoCampo,
  Selecao,
  TEXTOS,
  useDisposicao,
} from "@/src/ds"
import { type ContatoEscolhido, comMesmoNome } from "@/src/negocios/contato-escolhido"
import { mensagemDaFalha } from "@/src/negocios/falha"
import { buscaDoRoteador, lerFiltrosDaLocalizacao } from "@/src/negocios/filtros"
import { veioDaSugestao } from "@/src/negocios/navegacao"
import {
  AVISO_DO_TELEFONE,
  acompanharLimpezaDoRascunhoDaSugestao,
  apagarRascunhoDaSugestao,
  arquivoDaFotoDaSugestao,
  CAMPOS_DA_SUGESTAO_VAZIOS,
  CATEGORIAS_DA_SUGESTAO,
  cidadeParaSugerir,
  DETALHE_DA_SUGESTAO_RECEBIDA,
  dadosDaSugestao,
  errosDaSugestao,
  guardarRascunhoDaSugestao,
  lerRascunhoDaSugestao,
  rotuloDaCategoriaDaSugestao,
  TITULO_DA_SUGESTAO_RECEBIDA,
  tentarSugerir,
} from "@/src/negocios/sugestao"
import { invalidarSugestoes } from "@/src/negocios/sugestoes"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { useTextoParado } from "@/src/perguntas/useTextoParado"
import { escopoDaConta } from "@/src/sessao/cache"
import { useSessao } from "@/src/sessao/useSessao"
import { Negocios } from "@/src/telas/Negocios"
import { CampoCep } from "@/src/telas/voce/CampoCep"
import { SemConexao } from "./FalhaDeLeitura"
import { MinhasSugestoes } from "./MinhasSugestoes"
import { TrazerContato } from "./TrazerContato"

const TITULO = "Sugerir novo negócio"

/**
 * Sugerir um negócio da cidade atual (`/negocios/sugerir`): no celular é uma
 * folha por cima de Negócios; no computador é uma página. O estado mora aqui,
 * fora das duas, para girar o aparelho não apagar o contato. Fechar volta para
 * onde a pessoa estava.
 */
export function Sugerir() {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const router = useRouter()
  const cliente = useQueryClient()
  const sessao = useSessao()
  const escopo = escopoDaConta()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "sugestao"))).current
  const nivel = sessao.data?.estado === "conta" ? sessao.data.nivel : 0

  const [inicial] = useState(() => lerRascunhoDaSugestao(escopo))
  const [nome, setNome] = useState(inicial.nome)
  const [categoria, setCategoria] = useState(inicial.categoria)
  const [bairro, setBairro] = useState(inicial.bairro)
  const [peloCep, setPeloCep] = useState<"nao" | "buscando" | "achado">("nao")
  const [contato, setContato] = useState<ContatoEscolhido | null>(null)
  const telefone = contato?.telefone ?? ""
  // Só avisa de número perdido quem voltou a um rascunho, não quem está começando agora.
  const [retomou] = useState(inicial.categoria !== "" || inicial.bairro !== "")
  const [foto, setFoto] = useState<string | undefined>(inicial.foto ?? undefined)
  const [fotoOcupada, setFotoOcupada] = useState(false)
  const [tentou, setTentou] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [recebida, setRecebida] = useState(false)
  const disposicao = useDisposicao()
  const formulario = useRef<HTMLFormElement>(null)
  const confirmacao = useRef<HTMLElement>(null)
  const temRascunho = nome !== "" || categoria !== "" || bairro !== "" || foto !== undefined

  // O botão de enviar some com o formulário: o foco vai para a confirmação, que rola até a vista.
  useEffect(() => {
    if (recebida) confirmacao.current?.focus()
  }, [recebida])

  const cidade = useQuery({
    queryKey: ["cidade", escopo, "atual"],
    queryFn: ({ signal }) => lerCidadeConsulta(CIDADE_ATUAL, { signal }),
    retry: false,
    staleTime: 60_000,
  })

  // O rascunho guarda só o que não é contato de terceiro; o telefone fica no estado da tela.
  const ultimoRascunho = useRef({ nome, categoria, bairro, foto: foto ?? null })
  ultimoRascunho.current = { nome, categoria, bairro, foto: foto ?? null }
  useEffect(() => {
    guardarRascunhoDaSugestao(escopo, { nome, categoria, bairro, foto: foto ?? null })
  }, [escopo, nome, categoria, bairro, foto])

  // Instância remontada durante o envio: a confirmação limpa só o que ainda é o enviado.
  useEffect(
    () =>
      acompanharLimpezaDoRascunhoDaSugestao(escopo, () => {
        const salvo = ultimoRascunho.current
        setNome((atual) => (atual === salvo.nome ? "" : atual))
        setCategoria((atual) => (atual === salvo.categoria ? "" : atual))
        setBairro((atual) => (atual === salvo.bairro ? "" : atual))
        setFoto((atual) => ((atual ?? null) === salvo.foto ? undefined : atual))
      }),
    [escopo],
  )

  const parecidos = useBusca(termoAceito(useTextoParado(nome.trim())) ?? "")
  const jaExiste = comMesmoNome(parecidos.data?.negocios ?? [], nome)

  const campos = { ...CAMPOS_DA_SUGESTAO_VAZIOS, nome, categoria, bairro, telefone }
  const erros = errosDaSugestao(campos)
  const mostrar = (chave: keyof typeof erros) => (tentou ? erros[chave] : undefined)

  const voltar = () => {
    const historico = router.history
    const podeVoltar = historico.canGoBack === undefined || historico.canGoBack()
    if (veioDaSugestao(localizacao.state) && podeVoltar) {
      historico.back()
      return
    }
    void navegar({
      to: caminhoComParametros("negocios") ?? "/negocios",
      search: buscaDoRoteador(lerFiltrosDaLocalizacao(localizacao)),
      replace: true,
    })
  }

  const enviar = async () => {
    setTentou(true)
    setErro("")
    if (enviando || guarda.ocupado()) return
    if (Object.keys(erros).length > 0) {
      // O botão fica no fim da rolagem: leva ao primeiro campo com erro.
      if (erros.bairro !== undefined) setPeloCep("nao")
      requestAnimationFrame(() => {
        const campo = formulario.current?.querySelector<HTMLElement>(
          '[aria-invalid="true"], [data-invalid] button',
        )
        campo?.focus({ preventScroll: true })
        campo?.scrollIntoView({ block: "center" })
      })
      return
    }
    const arquivo = nivel === 2 && foto !== undefined ? arquivoDaFotoDaSugestao(foto) : undefined
    if (nivel === 2 && foto !== undefined && arquivo === undefined) {
      setErro("Não foi possível usar a foto. Escolha outra imagem.")
      return
    }
    setEnviando(true)
    const cidadeId = await cidadeParaSugerir(cidade)
    if (cidadeId === null) {
      setEnviando(false)
      setErro("Não foi possível confirmar sua cidade atual. Tente de novo.")
      return
    }
    const enviado = { nome, categoria, bairro, foto: foto ?? null }
    const contatoEnviado = contato
    const resultado = await tentarSugerir({
      guarda,
      dados: dadosDaSugestao({ cidadeId, campos, foto: arquivo }),
    })
    setEnviando(false)
    if (resultado.tipo === "ignorada") return
    if (resultado.tipo === "falha") {
      setErro(resultado.mensagem)
      return
    }
    // Só limpa o que ainda é o enviado: texto novo digitado durante o envio fica.
    apagarRascunhoDaSugestao(escopo, enviado)
    setContato((atual) => (atual === contatoEnviado ? null : atual))
    setTentou(false)
    setErro("")
    setPeloCep("nao")
    setRecebida(true)
    invalidarSugestoes(cliente, escopo)
  }

  const conteudo = (
    <>
      {recebida ? (
        <section
          ref={confirmacao}
          tabIndex={-1}
          aria-label="Sugestão recebida"
          className="grid gap-3 rounded-folha bg-card p-4 outline-hidden"
        >
          <h2 className="disp text-titulo-2">{TITULO_DA_SUGESTAO_RECEBIDA}</h2>
          <p className="text-corpo text-muted-foreground">{DETALHE_DA_SUGESTAO_RECEBIDA}</p>
          <Botao variante="tonal" icone="add" onClick={() => setRecebida(false)}>
            Sugerir outro negócio
          </Botao>
        </section>
      ) : (
        <form
          ref={formulario}
          noValidate
          className="grid gap-4"
          onSubmit={(evento) => {
            evento.preventDefault()
            void enviar()
          }}
          onKeyDown={proximoCampo}
        >
          {cidade.isPending && cidade.fetchStatus !== "paused" && <Esqueleto variante="texto" />}
          {cidade.data === undefined && cidade.fetchStatus === "paused" && (
            <SemConexao tentar={() => void cidade.refetch()} className="rounded-folha bg-card" />
          )}
          {cidade.isError && (
            <div className="grid gap-1">
              <ErroDoCampo>{mensagemDaFalha(cidade.error, "sugestao")}</ErroDoCampo>
              <Botao variante="texto" tamanho="p" onClick={() => void cidade.refetch()}>
                {TEXTOS.acoes.tentarDeNovo}
              </Botao>
            </div>
          )}

          <div className="grid gap-2">
            <TrazerContato
              contato={contato}
              perdeu={retomou}
              erro={mostrar("telefone")}
              aoMudar={(escolhido) => {
                setContato(escolhido)
                if (escolhido !== null && escolhido.nome !== "") setNome(escolhido.nome)
              }}
            />
            <p className="text-corpo-p text-muted-foreground">{AVISO_DO_TELEFONE}</p>
          </div>

          <Campo
            id="sugestao-nome"
            rotulo="Nome do negócio"
            erro={mostrar("nome")}
            contador={nome !== "" ? `${nome.length}/80` : undefined}
          >
            <Entrada
              id="sugestao-nome"
              value={nome}
              maxLength={80}
              autoComplete="off"
              placeholder="Como as famílias conhecem o negócio?"
              onChange={(evento) => setNome(evento.target.value)}
            />
          </Campo>

          {jaExiste !== undefined && (
            <Botao
              type="button"
              variante="tonal"
              cheio
              icone="storefront"
              onClick={() => {
                const href = caminhoComParametros("negocio", { id: jaExiste.id })
                if (href !== null) void navegar({ href })
              }}
            >
              Já está no Bivaque. Ver a página
            </Botao>
          )}

          <Campo id="sugestao-categoria" rotulo="Categoria" erro={mostrar("categoria")}>
            <Selecao
              id="sugestao-categoria"
              value={categoria}
              onChange={(evento) => setCategoria(evento.target.value)}
            >
              <option value="">Selecione</option>
              {CATEGORIAS_DA_SUGESTAO.map((valor) => (
                <option key={valor} value={valor}>
                  {rotuloDaCategoriaDaSugestao(valor)}
                </option>
              ))}
            </Selecao>
          </Campo>

          {peloCep === "buscando" ? (
            <CampoCep
              id="sugestao-bairro"
              onSemCep={() => setPeloCep("nao")}
              onAchou={(nome) => {
                setBairro(nome.slice(0, 60))
                setPeloCep("achado")
              }}
            />
          ) : (
            <div className="grid gap-1">
              <Campo
                id="sugestao-bairro"
                rotulo="Bairro"
                ajuda={
                  cidade.data === undefined
                    ? "O bairro onde o negócio atende."
                    : `Onde o negócio atende em ${cidade.data.cidade.nome}.`
                }
                erro={mostrar("bairro")}
              >
                <Entrada
                  id="sugestao-bairro"
                  value={bairro}
                  maxLength={60}
                  autoComplete="off"
                  placeholder="Ex.: Centro"
                  onChange={(evento) => {
                    setPeloCep("nao")
                    setBairro(evento.target.value)
                  }}
                />
              </Campo>
              <div className="flex flex-wrap items-center gap-2">
                {peloCep === "achado" && (
                  <p role="status" className="flex items-center gap-1 text-corpo-p text-ok">
                    <Icon name="check_circle" fill /> Achado pelo CEP
                  </p>
                )}
                <Botao variante="texto" tamanho="p" onClick={() => setPeloCep("buscando")}>
                  {peloCep === "achado" ? "Outro CEP" : "Preencher pelo CEP"}
                </Botao>
              </div>
            </div>
          )}

          {nivel === 2 && (
            <fieldset className="grid min-w-0 gap-2">
              <legend className="text-corpo-p font-semibold">
                Foto do negócio{" "}
                <span className="font-normal text-muted-foreground">(opcional)</span>
              </legend>
              <CampoFoto
                {...(foto === undefined ? {} : { foto })}
                onChange={setFoto}
                ocupado={fotoOcupada}
                setOcupado={setFotoOcupada}
                rotuloAdicionar="Adicionar foto do negócio"
              />
            </fieldset>
          )}

          {erro !== "" && <ErroDoCampo>{erro}</ErroDoCampo>}

          <Botao
            type="submit"
            cheio
            arredondado="bloco"
            icone="send"
            disabled={cidade.isPending}
            carregando={enviando}
            textoCarregando="Enviando"
          >
            Enviar sugestão
          </Botao>
          {temRascunho && (
            <p className="text-center text-legenda text-muted-foreground">
              Rascunho salvo, sem o número
            </p>
          )}
        </form>
      )}

      <MinhasSugestoes />
    </>
  )

  if (disposicao.umaColuna) {
    return (
      <>
        <div inert>
          <Negocios />
        </div>
        <Folha aberta onFechar={voltar}>
          <FolhaCabecalho titulo={TITULO} descricao={TEXTOS.ajuda.sugestao} />
          <div className="sem-barra grid min-h-0 gap-6 overflow-y-auto overscroll-contain px-6 pt-2 pb-[max(24px,env(safe-area-inset-bottom))]">
            {conteudo}
          </div>
        </Folha>
      </>
    )
  }
  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 pb-10">
      <header className="flex items-start gap-2 py-2">
        <BotaoIcone icone="arrow_back" rotulo="Voltar" onClick={voltar} />
        <div className="min-w-0 flex-1 pt-2">
          <h1 className="disp text-titulo-2">{TITULO}</h1>
          <p className="text-corpo-p text-muted-foreground">{TEXTOS.ajuda.sugestao}</p>
        </div>
      </header>
      {conteudo}
    </div>
  )
}
