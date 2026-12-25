import { useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { rotuloDeData } from "@/lib/formato"
import { useBusca } from "@/src/busca/consulta"
import { termoAceito } from "@/src/busca/termo-url"
import { rotuloDaRetirada, rotuloDoPreco } from "@/src/desapegos/anuncio"
import {
  CATEGORIAS_DOS_DESAPEGOS,
  CONDICOES_DOS_DESAPEGOS,
  rotuloDaCategoria,
} from "@/src/desapegos/catalogo"
import { hojeEmDataLocal } from "@/src/desapegos/datas"
import {
  type EnvioPublicado,
  editarDesapegoComGuarda,
  publicarDesapegoComGuarda,
  repeticaoConfere,
} from "@/src/desapegos/envio"
import { mensagemDaFalha } from "@/src/desapegos/estado"
import {
  bairroValido,
  bloqueioDaFoto,
  CAMPOS_DO_DESAPEGO_VAZIOS,
  type CamposDoDesapego,
  camposIguais,
  camposVazios,
  normalizarRetirada,
  precoParaEnvio,
  validarFormulario,
} from "@/src/desapegos/formulario"
import {
  aposEditarDesapego,
  aposPublicarDesapego,
  caminhoDoAnuncio,
  destinoDeVolta,
  estadoComOrigem,
  LISTA_DE_DESAPEGOS,
} from "@/src/desapegos/navegacao"
import {
  apagarRascunhoDoDesapego,
  guardarRascunhoDoDesapego,
  lerRascunhoDoDesapego,
  type RascunhoDoDesapego,
  rascunhoIgual,
  salvarRascunhoDaEdicao,
} from "@/src/desapegos/rascunho"
import {
  camposComPadroes,
  dataDaqui,
  faltaNoDesapego,
  PRAZOS,
  RETIRADAS,
} from "@/src/desapegos/sugestoes"
import {
  AreaDeTexto,
  AreaToque,
  Botao,
  Campo,
  CampoFoto,
  Chip,
  Entrada,
  Formulario,
  FotoDesapego,
  Icon,
  PrecoGrande,
  RodapeFormulario,
  Segmentado,
  TEXTOS,
  useAvisos,
} from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { coisaDoTexto, falaDe } from "@/src/perguntas/sugestoes"
import { useTextoParado } from "@/src/perguntas/useTextoParado"
import { escopoDaConta } from "@/src/sessao/cache"
import { useBairroDaConta } from "@/src/voce/consulta"
import { bairroParaPublicar } from "@/src/voce/vila-militar"

function novaChave(): string {
  const cripto = typeof globalThis.crypto === "undefined" ? undefined : globalThis.crypto
  if (cripto !== undefined && typeof cripto.randomUUID === "function") return cripto.randomUUID()
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (letra) => {
    const numero = Math.floor(Math.random() * 16)
    const valor = letra === "x" ? numero : (numero & 0x3) | 0x8
    return valor.toString(16)
  })
}

/** Escolha rápida em pílulas que quebram a linha. */
function Opcoes({
  rotulo,
  ops,
  valor,
  onChange,
}: {
  rotulo: string
  ops: readonly (readonly [valor: string, rotulo: string])[]
  valor: string
  onChange: (valor: string) => void
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-corpo-p font-semibold">{rotulo}</legend>
      <div className="flex flex-wrap gap-x-2 gap-y-1">
        {ops.map(([opcao, texto]) => (
          <Chip key={opcao} on={valor === opcao} onClick={() => onChange(opcao)}>
            {texto}
          </Chip>
        ))}
      </div>
    </fieldset>
  )
}

/** Um preço de referência: o anúncio parecido que já está na cidade. */
function ParecidoNaCidade({ titulo }: { titulo: string }) {
  const coisa = coisaDoTexto(useTextoParado(titulo))
  const busca = useBusca(termoAceito(coisa) ?? "")
  const parecido = busca.data?.anuncios.find(
    (anuncio) =>
      anuncio.tipo === "item" && (anuncio.precoCentavos ?? 0) > 0 && falaDe(anuncio.title, coisa),
  )
  if (parecido === undefined) return null
  return (
    <p className="num px-1 text-corpo-p text-muted-foreground">
      Parecido na cidade: {parecido.title}, {rotuloDoPreco(parecido.precoCentavos)}.
    </p>
  )
}

export function FormularioDeDesapego({
  modo,
  id,
  inicial,
  originais,
  chaveInicial = null,
  fotoOriginal = null,
  cabecalho,
}: {
  modo: "novo" | "edicao"
  id?: string | undefined
  inicial: CamposDoDesapego
  /** Na edição: os campos do anúncio atual do servidor. */
  originais?: CamposDoDesapego | undefined
  chaveInicial?: string | null | undefined
  fotoOriginal?: string | null | undefined
  /** o topo da folha (celular) ou da página (computador) */
  cabecalho: (titulo: string) => ReactNode
}) {
  const edicao = modo === "edicao" && id !== undefined
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const navegar = useNavigate()
  const router = useRouter()
  const conta = useBairroDaConta()
  const localizacao = useLocation()
  const avisar = useAvisos()
  const origem = (localizacao.state as { origem?: unknown }).origem
  const chaveRef = useRef<string | null>(chaveInicial ?? novaChave())
  const guarda = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "desapego", edicao && id !== undefined ? id : "novo")),
  ).current
  const montado = useRef(true)
  const [campos, setCampos] = useState<CamposDoDesapego>(() => ({
    ...inicial,
    // Rascunho antigo podia guardar os centavos com ponto; aqui ponto é milhar.
    preco: inicial.preco.trim().replace(/\.(\d{1,2})$/, ",$1"),
  }))
  const [mais, setMais] = useState(edicao)
  const [mexeuNoBairro, setMexeuNoBairro] = useState(false)
  const [fotoNova, setFotoNova] = useState<string | undefined>(undefined)
  const [fotoOcupada, setFotoOcupada] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [anteriorId, setAnteriorId] = useState("")
  const camposRef = useRef(campos)
  camposRef.current = campos
  const fotoRef = useRef(fotoNova)
  fotoRef.current = fotoNova
  const enviadoRef = useRef<EnvioPublicado | null>(null)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const hoje = hojeEmDataLocal()
  useEffect(() => {
    if (edicao && id !== undefined) {
      if (originais === undefined) {
        apagarRascunhoDoDesapego(escopo, id)
        return
      }
      salvarRascunhoDaEdicao(escopo, id, campos, originais)
      return
    }
    if (camposVazios(campos)) {
      apagarRascunhoDoDesapego(escopo)
      return
    }
    guardarRascunhoDoDesapego(escopo, { campos, chave: chaveRef.current })
  }, [campos, edicao, escopo, id, originais])

  const bairroDaConta = bairroParaPublicar(conta.data?.bairro ?? null) ?? ""
  // O anúncio novo já vem com o que quase todo mundo escolheria; a edição mostra só o gravado.
  const prontos: CamposDoDesapego = {
    ...(edicao
      ? campos
      : camposComPadroes(campos, {
          hoje,
          bairro: !mexeuNoBairro && bairroValido(bairroDaConta) ? bairroDaConta : "",
        })),
    preco: campos.preco.replace(/,$/, ""),
  }
  const erros = validarFormulario(prontos, { novo: !edicao, hoje })
  const motivo = faltaNoDesapego(prontos, erros)
  const bloqueado = motivo !== ""
  const alterar = (mudanca: Partial<CamposDoDesapego>) => {
    setCampos((atual) => ({ ...atual, ...mudanca }))
  }
  const abrirAnterior = (idAnterior: string) => {
    const caminho = caminhoDoAnuncio(idAnterior)
    if (caminho === null) return
    void navegar({
      href: caminho,
      state: (anterior) => estadoComOrigem(anterior, destinoDeVolta(origem, LISTA_DE_DESAPEGOS)),
    })
  }

  const tratarPublicado = (
    idPublicado: string,
    chaveEnviada: string | null,
    camposEnviados: CamposDoDesapego,
    fotoEnviada: string | undefined,
  ) => {
    const editando = edicao && id !== undefined
    const idDoRascunho = editando ? id : undefined
    const rascunhoEnviado: RascunhoDoDesapego = editando
      ? {
          campos: camposEnviados,
          chave: null,
          ...(originais === undefined ? {} : { base: originais }),
        }
      : { campos: camposEnviados, chave: chaveEnviada }
    const atual = lerRascunhoDoDesapego(escopo, idDoRascunho)
    if (atual !== null && rascunhoIgual(atual, rascunhoEnviado)) {
      apagarRascunhoDoDesapego(escopo, idDoRascunho)
    } else if (!editando && atual !== null) {
      // Texto novo digitado durante o envio: fica, mas a chave já foi usada.
      guardarRascunhoDoDesapego(escopo, { campos: atual.campos, chave: null }, idDoRascunho)
    }
    chaveRef.current = null
    enviadoRef.current = null
    void cliente.invalidateQueries({ queryKey: ["desapegos", escopo] })
    if (!montado.current) return
    setEnviando(false)
    if (camposIguais(camposRef.current, camposEnviados)) setCampos(CAMPOS_DO_DESAPEGO_VAZIOS)
    if ((fotoRef.current ?? undefined) === (fotoEnviada ?? undefined)) setFotoNova(undefined)
    avisar({ texto: editando ? "Anúncio atualizado." : "Desapego publicado." })
    if (editando && id !== undefined) {
      void aposEditarDesapego({ router, navegar, id, origem, aindaNaTela: montado.current })
    } else {
      void aposPublicarDesapego({
        navegar,
        id: idPublicado,
        origem,
        aindaNaTela: montado.current,
      })
    }
  }

  const enviar = () => {
    if (bloqueado || fotoOcupada || guarda.ocupado()) return
    setErro("")
    setAnteriorId("")
    setEnviando(true)
    const camposEnviados = campos
    const fotoEnviada = fotoNova
    const comuns = {
      titulo: prontos.titulo.trim(),
      bairro: prontos.bairro.trim(),
      preco: precoParaEnvio(prontos),
      descricao: prontos.descricao.trim(),
      categoria: prontos.categoria,
      condicao: prontos.condicao,
      retirada: normalizarRetirada(prontos.retirada),
      disponivelAte: prontos.disponivelAte.trim(),
    }
    const mensagem = (falha: unknown) => mensagemDaFalha(falha, edicao ? "editar" : "publicar")
    if (edicao && id !== undefined) {
      void editarDesapegoComGuarda({
        guarda,
        id,
        dados: comuns,
        foto: fotoNova,
        mensagem,
      }).then((resultado) => {
        if (resultado.tipo === "ignorado") return
        if (resultado.tipo === "publicado") {
          tratarPublicado(resultado.id, null, camposEnviados, fotoEnviada)
        } else if (montado.current) {
          setEnviando(false)
          setErro(resultado.mensagem)
        }
      })
      return
    }
    const chaveEnvio = chaveRef.current ?? novaChave()
    chaveRef.current = chaveEnvio
    if (enviadoRef.current?.chave !== chaveEnvio) {
      enviadoRef.current = { chave: chaveEnvio, campos: camposEnviados }
    }
    void publicarDesapegoComGuarda({
      guarda,
      dados: comuns,
      chave: chaveEnvio,
      foto: fotoNova ?? "",
      mensagem,
    }).then((resultado) => {
      if (resultado.tipo === "ignorado") return
      if (resultado.tipo === "publicado") {
        if (
          resultado.jaExistia === true &&
          !repeticaoConfere(enviadoRef.current, chaveEnvio, camposRef.current)
        ) {
          // O anúncio com esta chave já existe com outros dados: mantém o que
          // está escrito, troca a chave e mostra o caminho do anúncio anterior.
          const nova = novaChave()
          chaveRef.current = nova
          enviadoRef.current = null
          guardarRascunhoDoDesapego(escopo, { campos: camposRef.current, chave: nova })
          if (montado.current) {
            setEnviando(false)
            setAnteriorId(resultado.id)
          }
          return
        }
        tratarPublicado(resultado.id, chaveEnvio, camposEnviados, fotoEnviada)
      } else if (montado.current) {
        setEnviando(false)
        setErro(resultado.mensagem)
      }
    })
  }

  const fotoAtual = fotoOriginal !== undefined && fotoOriginal !== null ? fotoOriginal : null
  const titulo = edicao ? "Editar desapego" : "Anunciar um desapego"
  const temRascunho =
    edicao && originais !== undefined ? !camposIguais(campos, originais) : !camposVazios(campos)
  const mexeu = edicao || temRascunho || fotoNova !== undefined
  const motivoDoRodape = bloqueioDaFoto(fotoOcupada, edicao) || (mexeu ? motivo : "")
  const doar = campos.modo === "doar"
  const rotuloDoEnvio = edicao
    ? TEXTOS.acoes.salvarAlteracoes
    : doar
      ? "Publicar doação"
      : "Publicar"

  const retirada = rotuloDaRetirada(prontos.retirada)
  const retiradas = (RETIRADAS as readonly string[]).includes(retirada)
    ? RETIRADAS
    : [retirada, ...RETIRADAS]
  const prazos: (readonly [string, string])[] = PRAZOS.map(([rotulo, dias]) => [
    dataDaqui(hoje, dias),
    rotulo,
  ])
  if (!prazos.some(([data]) => data === prontos.disponivelAte)) {
    prazos.unshift([
      prontos.disponivelAte,
      prontos.disponivelAte === "" ? "A combinar" : `Até ${rotuloDeData(prontos.disponivelAte)}`,
    ])
  }
  const aberto =
    mais ||
    erros.bairro !== undefined ||
    erros.retirada !== undefined ||
    erros.disponivelAte !== undefined

  return (
    <Formulario
      onSubmit={enviar}
      rodape={
        <RodapeFormulario
          rotulo={rotuloDoEnvio}
          motivo={motivoDoRodape}
          bloqueado={bloqueado || fotoOcupada}
          enviando={enviando}
        />
      }
    >
      {cabecalho(titulo)}
      <div className="flex flex-col gap-4 px-6 pt-1">
        {fotoAtual !== null && fotoNova === undefined && (
          <div className="grid gap-2">
            <span className="text-corpo-p font-semibold">Foto atual</span>
            <span className="block aspect-4/3 w-full overflow-hidden rounded-folha bg-card">
              <FotoDesapego fotos={[fotoAtual]} titulo={campos.titulo} />
            </span>
          </div>
        )}
        <CampoFoto
          {...(fotoNova === undefined ? {} : { foto: fotoNova })}
          onChange={setFotoNova}
          ocupado={fotoOcupada}
          setOcupado={setFotoOcupada}
          rotuloAdicionar={fotoAtual === null ? "Colocar foto" : "Trocar foto"}
          grande
        />

        <Campo
          id="desapego-titulo"
          rotulo="O que é"
          contador={campos.titulo.length > 90 ? `${campos.titulo.length} de 120` : undefined}
        >
          <Entrada
            value={campos.titulo}
            maxLength={120}
            autoComplete="off"
            enterKeyHint="next"
            placeholder="Ex.: sofá de 3 lugares"
            onChange={(evento) => alterar({ titulo: evento.target.value })}
          />
        </Campo>

        <div className="flex min-w-0 flex-col gap-3">
          <Segmentado
            rotulo="Vender ou doar"
            ops={[
              ["vender", "Vender"],
              ["doar", "Doar"],
            ]}
            valor={campos.modo}
            onChange={(valor) => alterar({ modo: valor === "doar" ? "doar" : "vender" })}
          />
          {!doar && (
            <>
              <PrecoGrande
                id="desapego-preco"
                valor={campos.preco}
                onChange={(preco) => alterar({ preco })}
                erro={prontos.preco.trim() === "" ? undefined : erros.preco}
              />
              <ParecidoNaCidade titulo={campos.titulo} />
            </>
          )}
        </div>

        <Opcoes
          rotulo="Condição"
          ops={CONDICOES_DOS_DESAPEGOS.map((condicao) => [condicao.valor, condicao.rotulo])}
          valor={prontos.condicao}
          onChange={(condicao) => alterar({ condicao })}
        />

        <Campo
          id="desapego-descricao"
          rotulo="Descrição"
          contador={
            campos.descricao.length > 1800 ? `${campos.descricao.length} de 2000` : undefined
          }
        >
          <AreaDeTexto
            value={campos.descricao}
            maxLength={2000}
            placeholder="Medidas, tempo de uso e detalhes"
            className="min-h-20 resize-none"
            onChange={(evento) => alterar({ descricao: evento.target.value })}
          />
        </Campo>

        {!aberto ? (
          <AreaToque
            onClick={() => setMais(true)}
            className="flex items-center gap-3 rounded-folha bg-card px-4 py-3"
          >
            <Icon name="location_on" className="text-primary" />
            <span className="min-w-0 flex-1">
              <b className="block text-corpo font-semibold">
                {prontos.bairro === "" ? "Retirada e categoria" : `Retirada: ${prontos.bairro}`}
              </b>
              <span className="block text-corpo-p text-muted-foreground">
                {[
                  retirada,
                  prontos.disponivelAte === ""
                    ? ""
                    : `disponível até ${rotuloDeData(prontos.disponivelAte)}`,
                  rotuloDaCategoria(prontos.categoria),
                ]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </span>
            <span className="text-corpo-p font-semibold text-primary">Mudar</span>
          </AreaToque>
        ) : (
          <>
            <Campo
              id="desapego-bairro"
              rotulo="Bairro da retirada"
              opcional
              ajuda="O endereço exato você combina na conversa."
              erro={erros.bairro}
            >
              <Entrada
                value={prontos.bairro}
                maxLength={80}
                autoComplete="off"
                placeholder="Ex.: Centro"
                onChange={(evento) => {
                  // Abriu para mudar: apagar tudo não pode trazer o padrão de volta.
                  setMais(true)
                  setMexeuNoBairro(true)
                  alterar({ bairro: evento.target.value })
                }}
              />
            </Campo>
            <Opcoes
              rotulo="Retirada"
              ops={retiradas.map((opcao) => [opcao, opcao])}
              valor={retirada}
              onChange={(opcao) => alterar({ retirada: opcao })}
            />
            <Opcoes
              rotulo="Disponível por"
              ops={prazos}
              valor={prontos.disponivelAte}
              onChange={(disponivelAte) => alterar({ disponivelAte })}
            />
            <Opcoes
              rotulo="Categoria"
              ops={CATEGORIAS_DOS_DESAPEGOS.map((categoria) => [categoria.valor, categoria.rotulo])}
              valor={prontos.categoria}
              onChange={(categoria) => alterar({ categoria })}
            />
          </>
        )}

        {erro !== "" && (
          <p role="alert" className="text-corpo-p text-fechado">
            {erro}
          </p>
        )}
        {anteriorId !== "" && (
          <div role="alert" className="grid gap-1 rounded-folha bg-card p-3">
            <p className="text-corpo-p">
              O anúncio anterior já tinha sido publicado. Seus dados continuam aqui: envie de novo
              para publicar como outro anúncio.
            </p>
            <Botao variante="texto" tamanho="p" onClick={() => abrirAnterior(anteriorId)}>
              Ver o anúncio já publicado
            </Botao>
          </div>
        )}
        {temRascunho && (
          <p className="text-center text-legenda text-muted-foreground">
            Rascunho salvo neste aparelho
          </p>
        )}
      </div>
    </Formulario>
  )
}
