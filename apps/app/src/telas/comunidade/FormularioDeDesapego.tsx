import { useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { CATEGORIAS_DOS_DESAPEGOS, CONDICOES_DOS_DESAPEGOS } from "@/src/desapegos/catalogo"
import { hojeEmDataLocal } from "@/src/desapegos/datas"
import {
  type EnvioPublicado,
  editarDesapegoComGuarda,
  publicarDesapegoComGuarda,
  repeticaoConfere,
} from "@/src/desapegos/envio"
import { mensagemDaFalha } from "@/src/desapegos/estado"
import {
  bloqueioDaFoto,
  CAMPOS_DO_DESAPEGO_VAZIOS,
  type CamposDoDesapego,
  camposIguais,
  camposVazios,
  normalizarRetirada,
  precoParaEnvio,
  primeiroProblema,
  validarFormulario,
} from "@/src/desapegos/formulario"
import {
  aposEditarDesapego,
  aposPublicarDesapego,
  caminhoDoAnuncio,
  destinoDeVolta,
  estadoComOrigem,
  LISTA_DE_DESAPEGOS,
  voltarDaTela,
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
  AreaDeTexto,
  Botao,
  BotaoIcone,
  Campo,
  CampoFoto,
  Entrada,
  Formulario,
  FotoDesapego,
  RodapeFormulario,
  Segmentado,
  Selecao,
  TEXTOS,
  useAvisos,
} from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"

function novaChave(): string {
  const cripto = typeof globalThis.crypto === "undefined" ? undefined : globalThis.crypto
  if (cripto !== undefined && typeof cripto.randomUUID === "function") return cripto.randomUUID()
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (letra) => {
    const numero = Math.floor(Math.random() * 16)
    const valor = letra === "x" ? numero : (numero & 0x3) | 0x8
    return valor.toString(16)
  })
}

export function FormularioDeDesapego({
  modo,
  id,
  inicial,
  originais,
  chaveInicial = null,
  fotoOriginal = null,
}: {
  modo: "novo" | "edicao"
  id?: string | undefined
  inicial: CamposDoDesapego
  /** Na edição: os campos do anúncio atual do servidor. */
  originais?: CamposDoDesapego | undefined
  chaveInicial?: string | null | undefined
  fotoOriginal?: string | null | undefined
}) {
  const edicao = modo === "edicao" && id !== undefined
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const navegar = useNavigate()
  const router = useRouter()
  const localizacao = useLocation()
  const avisar = useAvisos()
  const origem = (localizacao.state as { origem?: unknown }).origem
  const chaveRef = useRef<string | null>(chaveInicial ?? novaChave())
  const guarda = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "desapego", edicao && id !== undefined ? id : "novo")),
  ).current
  const montado = useRef(true)
  const [campos, setCampos] = useState<CamposDoDesapego>(inicial)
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

  const erros = validarFormulario(campos, { novo: !edicao, hoje })
  const motivo = primeiroProblema(erros)
  const bloqueado = motivo !== ""
  const alterar = (mudanca: Partial<CamposDoDesapego>) => {
    setCampos((atual) => ({ ...atual, ...mudanca }))
  }
  const voltar = () => {
    const destino =
      edicao && id !== undefined ? (caminhoDoAnuncio(id) ?? LISTA_DE_DESAPEGOS) : LISTA_DE_DESAPEGOS
    void voltarDaTela(router, origem, destino, false)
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
      titulo: campos.titulo.trim(),
      bairro: campos.bairro.trim(),
      preco: precoParaEnvio(campos),
      descricao: campos.descricao.trim(),
      categoria: campos.categoria,
      condicao: campos.condicao,
      retirada: normalizarRetirada(campos.retirada),
      disponivelAte: campos.disponivelAte.trim(),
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
  const temFotoOriginal = fotoAtual !== null
  const titulo = edicao ? "Editar desapego" : "Anunciar um desapego"
  const rotuloFoto = temFotoOriginal ? "Trocar foto (opcional)" : "Adicionar foto (opcional)"
  const motivoDoRodape = bloqueioDaFoto(fotoOcupada, edicao) || motivo
  const rotuloDoEnvio = fotoOcupada
    ? "Preparando foto…"
    : edicao
      ? TEXTOS.acoes.salvarAlteracoes
      : "Publicar anúncio"
  const temRascunho =
    edicao && originais !== undefined ? !camposIguais(campos, originais) : !camposVazios(campos)

  return (
    <div className="-mx-4 min-w-0">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-2 px-2 py-2">
        <BotaoIcone icone="arrow_back" rotulo="Voltar" onClick={voltar} />
        <h1 className="disp min-w-0 flex-1 text-titulo-2">{titulo}</h1>
      </header>
      <Formulario
        onSubmit={enviar}
        className="min-h-0 flex-1"
        rodape={
          <RodapeFormulario
            rotulo={rotuloDoEnvio}
            motivo={motivoDoRodape}
            bloqueado={bloqueado || fotoOcupada}
            enviando={enviando}
          />
        }
      >
        <div className="mx-auto grid w-full max-w-2xl gap-4 px-4 pt-2 pb-4">
          {temFotoOriginal && (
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
            rotuloAdicionar={rotuloFoto}
          />

          <Campo
            id="desapego-titulo"
            rotulo="O que é"
            erro={campos.titulo.trim() === "" ? undefined : erros.titulo}
            contador={campos.titulo !== "" ? `${campos.titulo.length}/120` : undefined}
          >
            <Entrada
              id="desapego-titulo"
              value={campos.titulo}
              maxLength={120}
              autoComplete="off"
              placeholder="Ex.: sofá de 3 lugares"
              onChange={(evento) => alterar({ titulo: evento.target.value })}
            />
          </Campo>

          <div className="grid gap-3">
            <Campo
              id="desapego-categoria"
              rotulo="Categoria"
              erro={campos.categoria === "" ? undefined : erros.categoria}
            >
              <Selecao
                id="desapego-categoria"
                value={campos.categoria}
                onChange={(evento) => alterar({ categoria: evento.target.value })}
              >
                <option value="">Selecione</option>
                {CATEGORIAS_DOS_DESAPEGOS.map((categoria) => (
                  <option key={categoria.valor} value={categoria.valor}>
                    {categoria.rotulo}
                  </option>
                ))}
              </Selecao>
            </Campo>
            <Campo
              id="desapego-condicao"
              rotulo="Condição"
              erro={campos.condicao === "" ? undefined : erros.condicao}
            >
              <Selecao
                id="desapego-condicao"
                value={campos.condicao}
                onChange={(evento) => alterar({ condicao: evento.target.value })}
              >
                <option value="">Selecione</option>
                {CONDICOES_DOS_DESAPEGOS.map((condicao) => (
                  <option key={condicao.valor} value={condicao.valor}>
                    {condicao.rotulo}
                  </option>
                ))}
              </Selecao>
            </Campo>
          </div>

          <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-2 text-corpo-p font-semibold">Vender ou doar</legend>
            <Segmentado
              rotulo="Vender ou doar"
              ops={[
                ["vender", "Vender"],
                ["doar", "Doar"],
              ]}
              valor={campos.modo}
              onChange={(valor) => alterar({ modo: valor === "doar" ? "doar" : "vender" })}
            />
          </fieldset>

          {campos.modo === "vender" ? (
            <Campo
              id="desapego-preco"
              rotulo="Preço (R$)"
              erro={campos.preco.trim() === "" ? undefined : erros.preco}
            >
              <Entrada
                id="desapego-preco"
                inputMode="decimal"
                value={campos.preco}
                autoComplete="off"
                placeholder="Ex.: 650 ou 650,00"
                onChange={(evento) => alterar({ preco: evento.target.value })}
              />
            </Campo>
          ) : (
            <p className="text-corpo-p text-muted-foreground">
              O anúncio aparece como Doação, com preço zero.
            </p>
          )}

          <Campo
            id="desapego-descricao"
            rotulo="Descrição"
            erro={campos.descricao.trim() === "" ? undefined : erros.descricao}
            contador={campos.descricao !== "" ? `${campos.descricao.length}/2000` : undefined}
          >
            <AreaDeTexto
              id="desapego-descricao"
              value={campos.descricao}
              maxLength={2000}
              placeholder="Medidas, tempo de uso e detalhes"
              className="min-h-24"
              onChange={(evento) => alterar({ descricao: evento.target.value })}
            />
          </Campo>

          <Campo
            id="desapego-bairro"
            rotulo="Bairro"
            opcional
            ajuda="Só o bairro; o endereço você combina na conversa."
            erro={campos.bairro.trim() === "" ? undefined : erros.bairro}
          >
            <Entrada
              id="desapego-bairro"
              value={campos.bairro}
              maxLength={80}
              autoComplete="off"
              placeholder="Ex.: Centro"
              onChange={(evento) => alterar({ bairro: evento.target.value })}
            />
          </Campo>

          <Campo
            id="desapego-retirada"
            rotulo="Retirada"
            opcional
            ajuda="Ex.: na portaria, em casa ou a combinar."
            erro={campos.retirada.trim() === "" ? undefined : erros.retirada}
          >
            <Entrada
              id="desapego-retirada"
              value={campos.retirada}
              maxLength={120}
              autoComplete="off"
              placeholder="A combinar"
              onChange={(evento) => alterar({ retirada: evento.target.value })}
            />
          </Campo>

          <Campo
            id="desapego-disponivel-ate"
            rotulo="Disponível até"
            opcional
            ajuda={
              edicao
                ? "Uma data passada continua gravada; o anúncio só mostra que venceu."
                : "Escolha uma data de hoje em diante."
            }
            erro={campos.disponivelAte.trim() === "" ? undefined : erros.disponivelAte}
          >
            <Entrada
              id="desapego-disponivel-ate"
              type="date"
              value={campos.disponivelAte}
              {...(edicao ? {} : { min: hoje })}
              onChange={(evento) => alterar({ disponivelAte: evento.target.value })}
            />
          </Campo>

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
            <p className="text-legenda text-muted-foreground">Rascunho salvo neste aparelho.</p>
          )}
        </div>
      </Formulario>
    </div>
  )
}
