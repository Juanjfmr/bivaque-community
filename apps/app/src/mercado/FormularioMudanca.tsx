"use client"

import { useEffect, useRef, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { Campo, Selecao } from "@/components/bivaque/campos"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { FalhaDaApi } from "@/lib/api/cliente"
import { publicarDesapego } from "@/lib/dados/criar"
import { cepComMascara, cepEmDigitos } from "@/src/criar/formularios"
import { errosDaMudanca, mesesDaMudanca } from "@/src/mercado/mudanca"

/**
 * Anunciar um desapego de Mudança (V1-005): o mês previsto é `MM/AAAA` (nenhum dia) e o endereço
 * segue a escolha de quem anuncia. "Região aproximada" mostra só o bairro e a cidade; "Endereço
 * exato" publica o endereço escrito. O CEP é obrigatório nos dois casos. O erro preserva o que foi
 * digitado; nenhum anúncio é inventado na tela.
 */

const CATEGORIAS = [
  { valor: "casa_moveis", titulo: "Casa e móveis" },
  { valor: "eletronicos", titulo: "Eletrônicos" },
  { valor: "esporte", titulo: "Esporte" },
  { valor: "infantil", titulo: "Infantil" },
  { valor: "veiculos", titulo: "Veículos" },
  { valor: "outros", titulo: "Outros" },
] as const

const CONDICOES = [
  { valor: "used", titulo: "Usado" },
  { valor: "new", titulo: "Novo" },
] as const

function vazio(mes: string) {
  return {
    titulo: "",
    descricao: "",
    preco: "",
    categoria: "casa_moveis",
    condicao: "used",
    mes,
    cep: "",
    bairro: "",
    localizacao: "aproximada" as "exata" | "aproximada",
    endereco: "",
  }
}

export function FormularioMudanca({
  aberto,
  cidade,
  aoFechar,
  aoSalvar,
}: {
  readonly aberto: boolean
  readonly cidade: string
  readonly aoFechar: () => void
  readonly aoSalvar: (id: string) => void
}) {
  const meses = mesesDaMudanca()
  const [dados, setDados] = useState(() => vazio(meses[0]?.valor ?? ""))
  const [erro, setErro] = useState("")
  const [salvando, setSalvando] = useState(false)
  const [tocou, setTocou] = useState(false)
  // Repetir o envio depois de uma falha não cria outro anúncio: a chave é a mesma até publicar.
  const chave = useRef<string>(crypto.randomUUID())
  const controle = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      controle.current?.abort()
    },
    [],
  )

  const erros = errosDaMudanca(dados)
  const mudar = (pedaco: Partial<typeof dados>): void =>
    setDados((atual) => ({ ...atual, ...pedaco }))

  async function publicar() {
    if (controle.current) return
    setTocou(true)
    const primeiro = Object.values(erros).find((mensagem) => mensagem !== undefined)
    if (primeiro !== undefined) {
      setErro(primeiro)
      return
    }
    const envio = new AbortController()
    controle.current = envio
    setSalvando(true)
    setErro("")
    try {
      const id = await publicarDesapego(
        {
          chave: chave.current,
          titulo: dados.titulo,
          bairro: dados.bairro,
          preco: dados.preco,
          descricao: dados.descricao,
          categoria: dados.categoria,
          condicao: dados.condicao,
          cep: cepEmDigitos(dados.cep) ?? "",
          mesDaMudanca: dados.mes,
          localizacaoPublica: dados.localizacao,
          // O endereço só vai na escolha exata; na aproximada nem sai do aparelho.
          ...(dados.localizacao === "exata" ? { endereco: dados.endereco.trim() } : {}),
          foto: "",
        },
        { signal: envio.signal },
      )
      if (envio.signal.aborted) return
      chave.current = crypto.randomUUID()
      setDados(vazio(meses[0]?.valor ?? ""))
      setTocou(false)
      aoSalvar(id)
    } catch (falha) {
      if (!envio.signal.aborted) {
        setErro(
          falha instanceof FalhaDaApi && falha.codigo === "sem-sessao"
            ? "Sua sessão expirou. Entre de novo para publicar. Os campos foram mantidos."
            : falha instanceof FalhaDaApi && falha.mensagem
              ? falha.mensagem
              : "Não foi possível publicar agora. Os campos foram mantidos. Tente de novo.",
        )
      }
    } finally {
      controle.current = null
      if (!envio.signal.aborted) setSalvando(false)
    }
  }

  const nota = (campo: keyof typeof erros): { nota?: string } =>
    tocou && erros[campo] !== undefined ? { nota: erros[campo] as string } : {}

  return (
    <Dialog
      open={aberto}
      onOpenChange={(novo) => {
        if (!novo && !salvando) aoFechar()
      }}
    >
      <DialogContent
        unstyled
        data-fluxo="rascunho-mudanca"
        data-formulario="sim"
        aria-describedby="rascunho-mudanca-descricao"
        className="fixed inset-x-0 bottom-0 z-50 mx-auto grid min-w-0 max-h-[90svh] w-full max-w-xl gap-3 overflow-y-auto rounded-t-2xl border border-(--outline-variant) bg-(--surface-lowest) p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl sm:inset-x-4 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:rounded-2xl sm:p-6"
      >
        <DialogTitle className="pr-12 text-xl">Anunciar para a mudança</DialogTitle>
        <DialogDescription id="rascunho-mudanca-descricao">
          Para quem vai se mudar de {cidade}: diga o mês e o que você quer passar adiante. Só o mês
          aparece, nunca o dia.
        </DialogDescription>
        <form
          data-formulario="mudanca"
          className="grid gap-3"
          aria-busy={salvando}
          noValidate
          onSubmit={(evento) => {
            evento.preventDefault()
            void publicar()
          }}
        >
          <Campo
            id="mudanca-titulo"
            rotulo="O que você quer anunciar?"
            valor={dados.titulo}
            aoMudar={(titulo) => mudar({ titulo })}
            maxLength={120}
            required
            placeholder="Sofá de três lugares"
            {...nota("titulo")}
          />
          <Selecao
            id="mudanca-mes"
            rotulo="Mês da mudança"
            valor={dados.mes}
            aoMudar={(mes) => mudar({ mes })}
            opcoes={meses.map((mes) => ({ valor: mes.valor, titulo: mes.rotulo }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Campo
              id="mudanca-cep"
              rotulo="CEP de retirada"
              valor={dados.cep}
              aoMudar={(cep) => mudar({ cep: cepComMascara(cep) })}
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={9}
              required
              placeholder="69000-000"
              {...nota("cep")}
            />
            <Campo
              id="mudanca-preco"
              rotulo="Preço pedido (R$)"
              valor={dados.preco}
              aoMudar={(preco) => mudar({ preco })}
              inputMode="decimal"
              required
              placeholder="650"
              {...nota("preco")}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Selecao
              id="mudanca-categoria"
              rotulo="Categoria"
              valor={dados.categoria}
              aoMudar={(categoria) => mudar({ categoria })}
              opcoes={CATEGORIAS}
            />
            <Selecao
              id="mudanca-condicao"
              rotulo="Condição"
              valor={dados.condicao}
              aoMudar={(condicao) => mudar({ condicao })}
              opcoes={CONDICOES}
            />
          </div>
          <fieldset className="grid gap-1" data-campo="localizacao-da-mudanca">
            <legend className="text-sm font-medium">Como mostrar o local de retirada</legend>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="mudanca-localizacao"
                value="aproximada"
                checked={dados.localizacao === "aproximada"}
                onChange={() => mudar({ localizacao: "aproximada" })}
              />
              Região aproximada (bairro e cidade)
            </label>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="mudanca-localizacao"
                value="exata"
                checked={dados.localizacao === "exata"}
                onChange={() => mudar({ localizacao: "exata" })}
              />
              Endereço exato
            </label>
          </fieldset>
          {dados.localizacao === "exata" ? (
            <Campo
              id="mudanca-endereco"
              rotulo="Endereço de retirada"
              valor={dados.endereco}
              aoMudar={(endereco) => mudar({ endereco })}
              maxLength={200}
              autoComplete="street-address"
              nota={
                tocou && erros.endereco !== undefined
                  ? erros.endereco
                  : "Quem abrir o anúncio vai ler este endereço."
              }
            />
          ) : null}
          <Campo
            id="mudanca-descricao"
            rotulo="Estado de conservação e retirada"
            valor={dados.descricao}
            aoMudar={(descricao) => mudar({ descricao })}
            area
            {...nota("descricao")}
          />
          {erro === "" ? null : (
            <p role="alert" data-estado="erro-da-mudanca" className="text-sm text-(--destructive)">
              {erro}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Botao type="button" tom="texto" disabled={salvando} onClick={aoFechar}>
              Cancelar
            </Botao>
            <Botao type="submit" data-acao="publicar-mudanca" disabled={salvando}>
              {salvando ? "Publicando…" : "Publicar"}
            </Botao>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
