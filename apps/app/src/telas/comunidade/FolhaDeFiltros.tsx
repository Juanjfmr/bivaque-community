import { useEffect, useState } from "react"
import {
  CATEGORIAS_DOS_DESAPEGOS,
  type CategoriaDeDesapego,
  CONDICOES_DOS_DESAPEGOS,
  type CondicaoDeDesapego,
  ehCategoriaDeDesapego,
  ehOrdemDosDesapegos,
  ORDENS_DOS_DESAPEGOS,
  type OrdemDosDesapegos,
} from "@/src/desapegos/catalogo"
import type { FiltrosDosDesapegos } from "@/src/desapegos/filtros-url"
import { centavosDoPreco } from "@/src/desapegos/formulario"
import {
  Campo,
  Checkbox,
  Entrada,
  Folha,
  FolhaCabecalho,
  Formulario,
  Interruptor,
  RodapeFormulario,
  Selecao,
} from "@/src/ds"

type RascunhoDeFiltros = Readonly<{
  categoria: CategoriaDeDesapego | ""
  condicoes: readonly CondicaoDeDesapego[]
  somenteDoacao: boolean
  bairro: string
  precoMin: string
  precoMax: string
  ordem: OrdemDosDesapegos
}>

function centavosEmCampo(centavos: number | null): string {
  if (centavos === null) return ""
  if (centavos % 100 === 0) return String(centavos / 100)
  return `${Math.floor(centavos / 100)},${String(centavos % 100).padStart(2, "0")}`
}

function rascunhoDe(filtros: FiltrosDosDesapegos): RascunhoDeFiltros {
  return {
    categoria: filtros.categoria ?? "",
    condicoes: [...filtros.condicoes],
    somenteDoacao: filtros.somenteDoacao,
    bairro: filtros.bairro,
    precoMin: centavosEmCampo(filtros.precoMinCents),
    precoMax: centavosEmCampo(filtros.precoMaxCents),
    ordem: filtros.ordem,
  }
}

function centavosDoCampo(texto: string): number | null | "invalido" {
  if (texto.trim() === "") return null
  const centavos = centavosDoPreco(texto)
  return centavos === null ? "invalido" : centavos
}

/** Painel de filtros da aba Desapegos: aplica na URL de uma vez, com contagem. */
export function FolhaDeFiltros({
  aberta,
  onFechar,
  filtros,
  aoAplicar,
}: {
  aberta: boolean
  onFechar: () => void
  filtros: FiltrosDosDesapegos
  aoAplicar: (novos: FiltrosDosDesapegos) => void
}) {
  const [rascunho, setRascunho] = useState<RascunhoDeFiltros>(() => rascunhoDe(filtros))
  const [erroMin, setErroMin] = useState("")
  const [erroMax, setErroMax] = useState("")

  // biome-ignore lint/correctness/useExhaustiveDependencies: recarrega o rascunho só quando a folha abre
  useEffect(() => {
    if (!aberta) return
    setRascunho(rascunhoDe(filtros))
    setErroMin("")
    setErroMax("")
  }, [aberta])

  const alterar = (mudanca: Partial<RascunhoDeFiltros>) => {
    setRascunho((atual) => ({ ...atual, ...mudanca }))
  }

  const marcarCondicao = (condicao: CondicaoDeDesapego, marcada: boolean) => {
    setRascunho((atual) => ({
      ...atual,
      condicoes: marcada
        ? CONDICOES_DOS_DESAPEGOS.map((item) => item.valor).filter(
            (valor) => valor === condicao || atual.condicoes.includes(valor),
          )
        : atual.condicoes.filter((valor) => valor !== condicao),
    }))
  }

  const temLimpeza =
    rascunho.categoria !== "" ||
    rascunho.condicoes.length > 0 ||
    rascunho.somenteDoacao ||
    rascunho.bairro.trim() !== "" ||
    rascunho.precoMin.trim() !== "" ||
    rascunho.precoMax.trim() !== "" ||
    rascunho.ordem !== "recent"

  const limpar = () => {
    setRascunho({
      categoria: "",
      condicoes: [],
      somenteDoacao: false,
      bairro: "",
      precoMin: "",
      precoMax: "",
      ordem: "recent",
    })
    setErroMin("")
    setErroMax("")
  }

  const aplicar = () => {
    const min = rascunho.somenteDoacao ? null : centavosDoCampo(rascunho.precoMin)
    const max = rascunho.somenteDoacao ? null : centavosDoCampo(rascunho.precoMax)
    const proximoMin = min === "invalido" ? null : min
    const proximoMax = max === "invalido" ? null : max
    setErroMin(min === "invalido" ? "Informe um valor em reais, como 50 ou 50,00." : "")
    setErroMax(max === "invalido" ? "Informe um valor em reais, como 50 ou 50,00." : "")
    if (min === "invalido" || max === "invalido") return
    aoAplicar({
      ...filtros,
      categoria: rascunho.categoria === "" ? null : rascunho.categoria,
      condicoes: rascunho.condicoes,
      somenteDoacao: rascunho.somenteDoacao,
      bairro: rascunho.bairro.trim(),
      precoMinCents: proximoMin,
      precoMaxCents: proximoMax,
      ordem: rascunho.ordem,
    })
    onFechar()
  }

  const erroPrecos = erroMin !== "" ? erroMin : erroMax

  return (
    <Folha aberta={aberta} onFechar={onFechar} noComputador="lado">
      <Formulario
        onSubmit={aplicar}
        className="min-h-0 flex-1"
        rodape={
          <RodapeFormulario
            rotulo="Aplicar filtros"
            icone="check"
            motivo={erroPrecos}
            bloqueado={erroPrecos !== ""}
          />
        }
      >
        <FolhaCabecalho titulo="Filtros" limpar={temLimpeza} onLimpar={limpar} />
        <div className="grid gap-4 px-4 pt-2 pb-2">
          <Campo id="filtro-desapego-categoria" rotulo="Categoria">
            <Selecao
              id="filtro-desapego-categoria"
              value={rascunho.categoria}
              onChange={(evento) => {
                const valor = evento.target.value
                alterar({ categoria: ehCategoriaDeDesapego(valor) ? valor : "" })
              }}
            >
              <option value="">Todas</option>
              {CATEGORIAS_DOS_DESAPEGOS.map((categoria) => (
                <option key={categoria.valor} value={categoria.valor}>
                  {categoria.rotulo}
                </option>
              ))}
            </Selecao>
          </Campo>

          <fieldset className="min-w-0">
            <legend className="mb-2 text-corpo-p font-semibold">Condição do item</legend>
            <div className="grid gap-1">
              {CONDICOES_DOS_DESAPEGOS.map((condicao) => (
                // biome-ignore lint/a11y/noLabelWithoutControl: o Checkbox é o controle dentro do rótulo
                <label key={condicao.valor} className="flex min-h-12 items-center gap-3 text-corpo">
                  <Checkbox
                    checked={rascunho.condicoes.includes(condicao.valor)}
                    onCheckedChange={(valor) => marcarCondicao(condicao.valor, valor === true)}
                  />
                  {condicao.rotulo}
                </label>
              ))}
            </div>
          </fieldset>

          {/* biome-ignore lint/a11y/noLabelWithoutControl: o Interruptor é o controle dentro do rótulo */}
          <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 text-corpo font-semibold">
            <span>Só o que é doação</span>
            <Interruptor
              aria-label="Só o que é doação"
              checked={rascunho.somenteDoacao}
              onCheckedChange={(valor) => {
                const doacao = valor === true
                alterar({
                  somenteDoacao: doacao,
                  ...(doacao ? { precoMin: "", precoMax: "" } : {}),
                })
                if (doacao) {
                  setErroMin("")
                  setErroMax("")
                }
              }}
            />
          </label>

          <Campo
            id="filtro-desapego-bairro"
            rotulo="Bairro"
            ajuda="Busca pelo bairro escrito no anúncio."
          >
            <Entrada
              id="filtro-desapego-bairro"
              value={rascunho.bairro}
              maxLength={80}
              autoComplete="off"
              placeholder="Ex.: Centro"
              onChange={(evento) => alterar({ bairro: evento.target.value })}
            />
          </Campo>

          {!rascunho.somenteDoacao && (
            <div className="grid grid-cols-2 gap-3">
              <Campo id="filtro-desapego-preco-min" rotulo="Preço de (R$)" erro={erroMin}>
                <Entrada
                  id="filtro-desapego-preco-min"
                  inputMode="decimal"
                  value={rascunho.precoMin}
                  autoComplete="off"
                  placeholder="0"
                  onChange={(evento) => alterar({ precoMin: evento.target.value })}
                />
              </Campo>
              <Campo id="filtro-desapego-preco-max" rotulo="Preço até (R$)" erro={erroMax}>
                <Entrada
                  id="filtro-desapego-preco-max"
                  inputMode="decimal"
                  value={rascunho.precoMax}
                  autoComplete="off"
                  placeholder="0"
                  onChange={(evento) => alterar({ precoMax: evento.target.value })}
                />
              </Campo>
            </div>
          )}

          <Campo id="filtro-desapego-ordem" rotulo="Ordem">
            <Selecao
              id="filtro-desapego-ordem"
              value={rascunho.ordem}
              onChange={(evento) => {
                const valor = evento.target.value
                alterar({ ordem: ehOrdemDosDesapegos(valor) ? valor : "recent" })
              }}
            >
              {ORDENS_DOS_DESAPEGOS.map((ordem) => (
                <option key={ordem.valor} value={ordem.valor}>
                  {ordem.rotulo}
                </option>
              ))}
            </Selecao>
          </Campo>
        </div>
      </Formulario>
    </Folha>
  )
}
