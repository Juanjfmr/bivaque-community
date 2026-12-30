import { type ReactNode, useEffect, useState } from "react"
import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import {
  CampoBusca,
  CartoesDeEscolha,
  Checkbox,
  Chip,
  contar,
  Folha,
  FolhaCabecalho,
  Formulario,
  LinhaAjuste,
  Radio,
  RadioGrupo,
  RodapeFormulario,
} from "@/src/ds"
import { iconeDaCategoria } from "@/src/inicio/categorias"
import {
  comCategoria,
  escolhidos,
  type FiltrosDeNegocios,
  filtrarNegocios,
} from "@/src/negocios/filtros"
import { ehOrdemDosNegocios, type OrdemDosNegocios, ordensDisponiveis } from "@/src/negocios/opcoes"
import {
  alternar,
  type Opcao,
  opcoesDeAtendimento,
  opcoesDeBairro,
  opcoesDeTipo,
  oQueTirar,
} from "@/src/negocios/recorte"

export type FolhaDaLista = "filtros" | "tipo" | "bairro" | "ordem"
type Categorias = readonly Readonly<{ id: string; nome: string }>[]

const TODAS = "todas"

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="grid gap-3">
      <h3 className="text-corpo-p font-semibold">{titulo}</h3>
      {children}
    </section>
  )
}

function Chips({
  opcoes,
  aoTocar,
}: {
  opcoes: readonly Opcao[]
  aoTocar: (valor: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {opcoes.map((opcao) => (
        <Chip
          key={opcao.valor}
          on={opcao.ligada}
          contaNaOpcao={opcao.conta}
          onClick={() => aoTocar(opcao.valor)}
        >
          {opcao.rotulo}
        </Chip>
      ))}
    </div>
  )
}

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

function Bairros({
  opcoes,
  aoTocar,
}: {
  opcoes: readonly Opcao[]
  aoTocar: (valor: string) => void
}) {
  const [termo, setTermo] = useState("")
  const visiveis = opcoes.filter((opcao) => semAcento(opcao.rotulo).includes(semAcento(termo)))
  return (
    <div className="grid gap-2">
      <CampoBusca
        id="filtro-negocio-bairro"
        valor={termo}
        onChange={setTermo}
        onLimpar={() => setTermo("")}
        rotulo="Buscar bairro"
        placeholder="Buscar bairro"
      />
      {visiveis.map((opcao) => (
        // biome-ignore lint/a11y/noLabelWithoutControl: o Checkbox é o controle dentro do rótulo
        <label key={opcao.valor} className="flex min-h-12 cursor-pointer items-center gap-3">
          <Checkbox checked={opcao.ligada} onCheckedChange={() => aoTocar(opcao.valor)} />
          <span className="min-w-0 flex-1 text-corpo wrap-break-word">{opcao.rotulo}</span>
          <span className="num text-corpo-p text-muted-foreground">{opcao.conta}</span>
        </label>
      ))}
      {visiveis.length === 0 && (
        <p className="py-3 text-corpo-p text-muted-foreground">
          Nenhum bairro com esse nome por aqui.
        </p>
      )}
    </div>
  )
}

function Ordens({
  negocios,
  valor,
  aoEscolher,
}: {
  negocios: readonly ResumoDoNegocio[]
  valor: OrdemDosNegocios
  aoEscolher: (ordem: OrdemDosNegocios) => void
}) {
  return (
    <RadioGrupo
      aria-label="Ordenar por"
      value={valor}
      onValueChange={(novo) => {
        if (ehOrdemDosNegocios(novo)) aoEscolher(novo)
      }}
    >
      {ordensDisponiveis(negocios).map((ordem) => (
        // biome-ignore lint/a11y/noLabelWithoutControl: o Radio é o controle dentro do rótulo
        <label
          key={ordem.id}
          className="toque flex min-h-14 cursor-pointer items-center gap-3 rounded-grande py-2"
        >
          <Radio value={ordem.id} />
          <span className="min-w-0 flex-1 wrap-break-word">
            <b className="block text-corpo font-medium">{ordem.rotulo}</b>
            <span className="block text-corpo-p text-muted-foreground">{ordem.descricao}</span>
          </span>
        </label>
      ))}
    </RadioGrupo>
  )
}

const TITULOS: Readonly<Record<Exclude<FolhaDaLista, "ordem">, string>> = {
  filtros: "Filtros",
  tipo: "Tipo de serviço",
  bairro: "Bairro",
}

/** O rascunho só vai para a lista no botão, que já diz quantos negócios sobram. */
function Filtros({
  inicial,
  negocios,
  categorias,
  filtros,
  aoAplicar,
  onFechar,
}: {
  inicial: Exclude<FolhaDaLista, "ordem">
  negocios: readonly ResumoDoNegocio[]
  categorias: Categorias
  filtros: FiltrosDeNegocios
  aoAplicar: (novos: FiltrosDeNegocios) => void
  onFechar: () => void
}) {
  const [parte, setParte] = useState(inicial)
  const [rascunho, setRascunho] = useState(filtros)
  const mudar = (novos: Partial<FiltrosDeNegocios>) =>
    setRascunho((atual) => ({ ...atual, ...novos }))
  const total = filtrarNegocios(negocios, rascunho).length
  const saida = total === 0 ? oQueTirar(negocios, rascunho)[0] : undefined
  const tipos = opcoesDeTipo(negocios, rascunho)
  const atendimento = opcoesDeAtendimento(negocios, rascunho)
  const bairros = opcoesDeBairro(negocios, rascunho)
  const doRecorte = filtrarNegocios(negocios, { ...rascunho, bairros: [] })
  const comBairro = doRecorte.filter((negocio) => (negocio.bairros?.length ?? 0) > 0).length
  const semFiltro: FiltrosDeNegocios = {
    ...rascunho,
    categoria: null,
    grupo: null,
    tipos: [],
    atendimento: [],
    bairros: [],
  }
  const contagem = (categoria: string | null) =>
    filtrarNegocios(negocios, { ...semFiltro, categoria }).length

  const enviar = () => {
    if (saida !== undefined) {
      setRascunho(saida.filtros)
      return
    }
    aoAplicar(rascunho)
    onFechar()
  }

  return (
    <Formulario
      onSubmit={enviar}
      className="min-h-0 flex-1"
      rodape={
        <RodapeFormulario
          icone="check"
          rotulo={
            saida === undefined
              ? `Mostrar ${contar(total, "negócio", "negócios")}`
              : `Ver ${contar(saida.conta, "negócio", "negócios")} sem ${saida.rotulo}`
          }
        />
      }
    >
      <FolhaCabecalho
        titulo={TITULOS[parte]}
        limpar={escolhidos(rascunho) > 0 || rascunho.categoria !== null || rascunho.grupo !== null}
        onLimpar={() => setRascunho(semFiltro)}
      />
      <div className="grid gap-6 px-4 pt-2 pb-4">
        {parte === "filtros" && (
          <CartoesDeEscolha
            rotulo="Categoria"
            colunas={3}
            valor={rascunho.categoria ?? TODAS}
            trocar={(id) => setRascunho(comCategoria(rascunho, id === TODAS ? null : id))}
            ops={[
              { v: TODAS, t: "Todas", d: String(contagem(null)), icone: "storefront" as const },
              ...categorias.flatMap(({ id, nome }) => {
                const conta = contagem(id)
                return conta === 0 && rascunho.categoria !== id
                  ? []
                  : [{ v: id, t: nome, d: String(conta), icone: iconeDaCategoria(id) }]
              }),
            ]}
          />
        )}
        {parte !== "bairro" && tipos.length > 0 && (
          <Secao titulo="Tipo de serviço">
            <Chips
              opcoes={tipos}
              aoTocar={(tipo) => mudar({ tipos: alternar(rascunho.tipos, tipo) })}
            />
          </Secao>
        )}
        {parte === "filtros" && atendimento.length > 0 && (
          <Secao titulo="Atendimento">
            <Chips
              opcoes={atendimento}
              aoTocar={(codigo) => mudar({ atendimento: alternar(rascunho.atendimento, codigo) })}
            />
          </Secao>
        )}
        {parte === "filtros" && bairros.length > 0 && (
          <LinhaAjuste
            titulo="Bairro"
            rotulo={rascunho.bairros.length === 0 ? "Todos" : rascunho.bairros.join(", ")}
            onClick={() => setParte("bairro")}
            className="rounded-grande"
          />
        )}
        {parte === "bairro" && (
          <>
            <Bairros
              opcoes={bairros}
              aoTocar={(bairro) => mudar({ bairros: alternar(rascunho.bairros, bairro) })}
            />
            <p className="num text-corpo-p text-muted-foreground">
              {comBairro} de {contar(doRecorte.length, "negócio", "negócios")} dizem onde atendem.
            </p>
          </>
        )}
        {parte === "filtros" && (
          <Secao titulo="Ordenar por">
            <Ordens
              negocios={negocios}
              valor={rascunho.ordem}
              aoEscolher={(ordem) => mudar({ ordem })}
            />
          </Secao>
        )}
      </div>
    </Formulario>
  )
}

/** As folhas da lista de Negócios: filtros, tipo, bairro e ordem. Aplicam na URL. */
export function FolhasDaLista({
  folha,
  onFechar,
  ...dados
}: {
  folha: FolhaDaLista | null
  onFechar: () => void
  negocios: readonly ResumoDoNegocio[]
  categorias: Categorias
  filtros: FiltrosDeNegocios
  aoAplicar: (novos: FiltrosDeNegocios) => void
}) {
  /* o conteúdo fica enquanto a folha desce */
  const [ultima, setUltima] = useState(folha)
  useEffect(() => {
    if (folha !== null) setUltima(folha)
  }, [folha])
  const atual = folha ?? ultima
  return (
    <Folha
      aberta={folha !== null}
      onFechar={onFechar}
      alta={atual === "filtros" || atual === "bairro"}
      noComputador={atual === "ordem" ? "centro" : "lado"}
    >
      {atual === "ordem" ? (
        <>
          <FolhaCabecalho titulo="Ordenar por" />
          <div className="px-4 pb-6">
            <Ordens
              negocios={dados.negocios}
              valor={dados.filtros.ordem}
              aoEscolher={(ordem) => {
                dados.aoAplicar({ ...dados.filtros, ordem })
                onFechar()
              }}
            />
          </div>
        </>
      ) : (
        atual !== null && <Filtros key={atual} inicial={atual} onFechar={onFechar} {...dados} />
      )}
    </Folha>
  )
}
