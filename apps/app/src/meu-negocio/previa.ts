import type { MinhaFicha, Negocio, ServicoDaFicha } from "@/lib/dados/negocios"
import { formatarTelefone } from "@/lib/dados/negocios"
import type { AtendimentoDoNegocio, ContaDoNegocio } from "@/lib/dados/prestador"
import { erroDaVolta } from "@/src/negocios/atendimento"
import { bairrosDoTexto, centavosDoTexto } from "@/src/negocios/formulario"
import { telefoneE164 } from "./partes"
import { type Rascunhos, rascunhoDaParte } from "./rascunho"
import { textoDosTurnos } from "./semana"

/**
 * F07 — a prévia de "Meu negócio": monta o mesmo `Negocio` que a página
 * pública recebe, já com o que está digitado e ainda não salvo por cima.
 * Nada aqui lê o servidor nem conta visita: a tela só usa o que já carregou.
 */
export type EstadoDoContato = "pronto" | "carregando" | "indisponivel"

export type EntradaDaPrevia = Readonly<{
  ficha: MinhaFicha
  categorias: readonly Readonly<{ id: string; nome: string }>[]
  conta?: ContaDoNegocio | undefined
  /** A leitura da conta ainda não chegou ou falhou: não é "não informou telefone". */
  estadoDoContato?: EstadoDoContato | undefined
  atendimento?: AtendimentoDoNegocio | undefined
  rascunhos?: Rascunhos | undefined
  /** O número digitado no editor aberto (nunca vai para o rascunho nem para armazenamento). */
  telefoneDigitado?: string | null | undefined
}>

export type Previa = Readonly<{
  negocio: Negocio
  aindaNaoSalvo: boolean
  estadoDoContato: EstadoDoContato
}>

const SERVICO_EM_RASCUNHO = "rascunho-servico"
const FOTO_EM_RASCUNHO = "rascunho-foto"

export function montarPrevia(entrada: EntradaDaPrevia): Previa {
  const { ficha, categorias, conta, telefoneDigitado } = entrada
  const rascunhos = entrada.rascunhos ?? {}
  const rFicha = rascunhoDaParte(rascunhos, "ficha")
  const rServicos = rascunhoDaParte(rascunhos, "servicos")
  const rFotos = rascunhoDaParte(rascunhos, "fotos")
  const rHorario = rascunhoDaParte(rascunhos, "horario")
  const rBairros = rascunhoDaParte(rascunhos, "bairros")
  const rAtendimento = rascunhoDaParte(rascunhos, "atendimento")
  const rPagamento = rascunhoDaParte(rascunhos, "pagamento")
  const rFerias = rascunhoDaParte(rascunhos, "ferias")
  const rTelefone = rascunhoDaParte(rascunhos, "telefone")

  const nome = rFicha !== undefined && rFicha.nome.trim() !== "" ? rFicha.nome.trim() : ficha.nome
  const categoria =
    rFicha !== undefined && rFicha.categoria.trim() !== "" ? rFicha.categoria : ficha.categoria
  const categoriaNome =
    categorias.find((item) => item.id === categoria)?.nome ?? ficha.categoriaNome
  const descricao =
    rFicha !== undefined
      ? rFicha.descricao.trim() === ""
        ? null
        : rFicha.descricao
      : ficha.descricao

  let servicos: ServicoDaFicha[] = [...ficha.servicos]
  if (rServicos !== undefined) {
    if (rServicos.precoEditando !== null) {
      const alvo = rServicos.precoEditando
      const preco = centavosDoTexto(alvo.texto)
      if (preco !== "invalido") {
        servicos = servicos.map((servico) =>
          servico.id === alvo.id ? { ...servico, precoCentavos: preco } : servico,
        )
      }
    }
    const titulo = rServicos.novoTitulo.trim()
    if (titulo !== "") {
      const preco = centavosDoTexto(rServicos.novoPreco)
      const descricaoDoServico = rServicos.novaDescricao.trim()
      servicos = [
        ...servicos,
        {
          id: SERVICO_EM_RASCUNHO,
          titulo,
          descricao: descricaoDoServico === "" ? null : rServicos.novaDescricao,
          precoCentavos: preco === "invalido" ? null : preco,
        },
      ]
    }
  }

  type FotoDaPrevia = Readonly<{ id: string; url: string; legenda: string | null }>
  let fotos: FotoDaPrevia[] = ficha.fotos.map((foto) => ({
    id: foto.id,
    url: foto.url,
    legenda: foto.legenda,
  }))
  if (rFotos !== undefined) {
    if (rFotos.legendaEditando !== null) {
      const alvo = rFotos.legendaEditando
      const legenda = alvo.texto.trim() === "" ? null : alvo.texto
      fotos = fotos.map((foto) => (foto.id === alvo.id ? { ...foto, legenda } : foto))
    }
    if (rFotos.nova !== null) {
      const legenda = rFotos.nova.legenda.trim() === "" ? null : rFotos.nova.legenda
      fotos = [...fotos, { id: FOTO_EM_RASCUNHO, url: rFotos.nova.dataUrl, legenda }]
    }
  }

  const horario =
    rHorario !== undefined
      ? rHorario.texto.trim() || textoDosTurnos(rHorario.turnos ?? []) || null
      : ficha.horario
  const bairros = rBairros !== undefined ? bairrosDoTexto(rBairros.texto) : [...ficha.bairros]

  const telefonePublico =
    rTelefone !== undefined ? rTelefone.publico : (conta?.telefonePublico ?? false)
  const telefoneBruto =
    telefoneDigitado !== undefined && telefoneDigitado !== null
      ? telefoneDigitado
      : (conta?.telefone ?? "")
  const telefone = telefonePublico ? telefoneE164(telefoneBruto) : null

  const pausa =
    rFerias !== undefined && erroDaVolta(rFerias.volta) === null
      ? { hoje: ficha.pausa?.hoje ?? false, voltaEm: rFerias.volta }
      : ficha.pausa

  const negocio: Negocio = {
    id: ficha.id,
    nome,
    categoria,
    categoriaNome,
    descricao,
    reivindicado: true,
    indicacoes: 0,
    cidade: "",
    salvo: false,
    instagram: null,
    linkExterno: null,
    telefone,
    telefoneSecundario: null,
    podePedir: false,
    servicos,
    horario,
    bairros,
    modos: rAtendimento?.modos ?? ficha.modos,
    pagamentos: rPagamento?.formas ?? ficha.pagamentos,
    ...(pausa === null ? {} : { pausa }),
    fotos: fotos.map((foto) => ({ url: foto.url, descricao: foto.legenda })),
  }

  const inicioDoCampo = formatarTelefone(conta?.telefone ?? null) ?? conta?.telefone ?? ""
  const digitouTelefone =
    telefoneDigitado !== undefined &&
    telefoneDigitado !== null &&
    telefoneDigitado.trim() !== inicioDoCampo.trim()
  const naoSalvo = Object.keys(rascunhos).length > 0 || digitouTelefone
  return {
    negocio,
    aindaNaoSalvo: naoSalvo,
    estadoDoContato: entrada.estadoDoContato ?? "pronto",
  }
}
