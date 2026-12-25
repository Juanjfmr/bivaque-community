import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { CIDADE_ATUAL, lerCidadeConsulta } from "@/lib/dados/cidade"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import {
  Botao,
  BotaoIcone,
  Campo,
  CampoFoto,
  Entrada,
  ErroDoCampo,
  Esqueleto,
  Faixa,
  Icon,
  proximoCampo,
  Selecao,
  TEXTOS,
} from "@/src/ds"
import { mensagemDaFalha } from "@/src/negocios/falha"
import { buscaDoRoteador, lerFiltrosDaLocalizacao } from "@/src/negocios/filtros"
import { veioDaSugestao } from "@/src/negocios/navegacao"
import {
  AVISO_ANTES_DO_ENVIO,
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
import { escopoDaConta } from "@/src/sessao/cache"
import { useSessao } from "@/src/sessao/useSessao"
import { SemConexao } from "./FalhaDeLeitura"
import { MinhasSugestoes } from "./MinhasSugestoes"

/** Sugerir um negócio da cidade atual: a equipe revisa antes de publicar. */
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
  const [telefone, setTelefone] = useState("")
  const [foto, setFoto] = useState<string | undefined>(inicial.foto ?? undefined)
  const [fotoOcupada, setFotoOcupada] = useState(false)
  const [tentou, setTentou] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [recebida, setRecebida] = useState(false)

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
    if (Object.keys(erros).length > 0) return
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
    const telefoneEnviado = telefone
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
    setTelefone((atual) => (atual === telefoneEnviado ? "" : atual))
    setTentou(false)
    setErro("")
    setRecebida(true)
    invalidarSugestoes(cliente, escopo)
  }

  return (
    <div className="-mx-4 min-w-0">
      <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pb-10">
        <header className="flex items-center gap-2">
          <BotaoIcone icone="arrow_back" rotulo="Voltar" onClick={voltar} />
          <h1 className="disp min-w-0 flex-1 text-titulo-1">Sugerir um negócio</h1>
        </header>

        <div className="-mx-4">
          <Faixa icone="info" tom="ceu">
            {AVISO_ANTES_DO_ENVIO}
          </Faixa>
        </div>

        {recebida ? (
          <section aria-label="Sugestão recebida" className="grid gap-3 rounded-folha bg-card p-4">
            <h2 className="disp text-titulo-2">{TITULO_DA_SUGESTAO_RECEBIDA}</h2>
            <p className="text-corpo text-muted-foreground">{DETALHE_DA_SUGESTAO_RECEBIDA}</p>
            <Botao variante="tonal" icone="add" onClick={() => setRecebida(false)}>
              Sugerir outro negócio
            </Botao>
          </section>
        ) : (
          <form
            noValidate
            className="grid gap-4"
            onSubmit={(evento) => {
              evento.preventDefault()
              void enviar()
            }}
            onKeyDown={proximoCampo}
          >
            <div className="grid gap-1">
              <span className="text-corpo-p font-semibold">Cidade</span>
              {cidade.isPending && cidade.fetchStatus !== "paused" && (
                <Esqueleto variante="texto" />
              )}
              {cidade.data === undefined && cidade.fetchStatus === "paused" && (
                <SemConexao
                  tentar={() => void cidade.refetch()}
                  className="rounded-folha bg-card"
                />
              )}
              {cidade.isError && (
                <div className="grid gap-1">
                  <ErroDoCampo>{mensagemDaFalha(cidade.error, "sugestao")}</ErroDoCampo>
                  <Botao variante="texto" tamanho="p" onClick={() => void cidade.refetch()}>
                    {TEXTOS.acoes.tentarDeNovo}
                  </Botao>
                </div>
              )}
              {cidade.data !== undefined && (
                <p className="flex items-center gap-2 text-corpo">
                  <Icon name="location_on" className="text-subtitulo text-primary" />
                  <span className="min-w-0 wrap-break-word">{cidade.data.cidade.nome}</span>
                </p>
              )}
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
                placeholder="Ex.: Padaria Central"
                onChange={(evento) => setNome(evento.target.value)}
              />
            </Campo>

            <Campo id="sugestao-categoria" rotulo="Categoria" erro={mostrar("categoria")}>
              <Selecao
                id="sugestao-categoria"
                value={categoria}
                onChange={(evento) => setCategoria(evento.target.value)}
              >
                <option value="">Escolha uma categoria</option>
                {CATEGORIAS_DA_SUGESTAO.map((valor) => (
                  <option key={valor} value={valor}>
                    {rotuloDaCategoriaDaSugestao(valor)}
                  </option>
                ))}
              </Selecao>
            </Campo>

            <Campo
              id="sugestao-bairro"
              rotulo="Bairro"
              ajuda="O bairro onde o negócio atende."
              erro={mostrar("bairro")}
            >
              <Entrada
                id="sugestao-bairro"
                value={bairro}
                maxLength={60}
                autoComplete="off"
                placeholder="Ex.: Centro"
                onChange={(evento) => setBairro(evento.target.value)}
              />
            </Campo>

            <Campo
              id="sugestao-telefone"
              rotulo="Telefone do negócio"
              ajuda="Celular, fixo ou 0800."
              erro={mostrar("telefone")}
            >
              <Entrada
                id="sugestao-telefone"
                type="tel"
                inputMode="tel"
                value={telefone}
                maxLength={40}
                autoComplete="off"
                placeholder="Ex.: 92 99999-9999"
                onChange={(evento) => setTelefone(evento.target.value)}
              />
            </Campo>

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
          </form>
        )}

        <MinhasSugestoes />
      </div>
    </div>
  )
}
