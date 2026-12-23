import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { MinhaFicha, ServicoDaFicha } from "@/lib/dados/negocios"
import {
  moverServico,
  mudarPrecoDoServico,
  publicarServico,
  removerServico,
} from "@/lib/dados/negocios"
import { Botao, Campo, Confirmacao, Entrada, ErroDoCampo, Icon, proximoCampo } from "@/src/ds"
import { servicoCriadoNaRecarga } from "@/src/meu-negocio/acoes"
import {
  atualizarFichaNoCache,
  chaveDaMinhaFicha,
  lerFichaDoCache,
} from "@/src/meu-negocio/consulta"
import { errosDoServico, primeiroErro } from "@/src/meu-negocio/partes"
import { lerRascunhos, type RascunhoDeServicos, rascunhoDaParte } from "@/src/meu-negocio/rascunho"
import { precoDoServico } from "@/src/negocios/ficha"
import { centavosDoTexto, precoParaCampo, validarPreco } from "@/src/negocios/formulario"
import { chaveDaParte, useEnvio } from "./useEnvio"

const VAZIO: RascunhoDeServicos = {
  tipo: "servicos",
  novoTitulo: "",
  novaDescricao: "",
  novoPreco: "",
  precoEditando: null,
}

function vazioOuNull(rascunho: RascunhoDeServicos): RascunhoDeServicos | null {
  return rascunho.novoTitulo === "" &&
    rascunho.novaDescricao === "" &&
    rascunho.novoPreco === "" &&
    rascunho.precoEditando === null
    ? null
    : rascunho
}

/** Serviços e preços: cada serviço é um item do catálogo da ficha. */
export function EditorDeServicos({
  escopo,
  ficha,
  rascunho,
  aoMudar,
  aoConcluir,
}: {
  escopo: string
  ficha: MinhaFicha
  rascunho: RascunhoDeServicos | undefined
  aoMudar: (rascunho: RascunhoDeServicos | null) => void
  aoConcluir: (aviso: string) => void
}) {
  const cliente = useQueryClient()
  const envio = useEnvio(chaveDaParte(escopo, "servicos"))
  const atual = rascunho ?? VAZIO
  const novoTitulo = atual.novoTitulo
  const novaDescricao = atual.novaDescricao
  const novoPreco = atual.novoPreco
  const precoEditando = atual.precoEditando
  const [precoAbertoId, setPrecoAbertoId] = useState<string | null>(() => precoEditando?.id ?? null)
  const [removendo, setRemovendo] = useState<ServicoDaFicha | null>(null)
  const erros = errosDoServico({ titulo: novoTitulo, descricao: novaDescricao, preco: novoPreco })
  const tentou = envio.tentou

  // Quando a limpeza do rascunho fecha a edição do preço (inclusive em instância remontada), o campo fecha.
  const precoAnterior = useRef(precoEditando?.id ?? null)
  useEffect(() => {
    const anterior = precoAnterior.current
    const agora = precoEditando?.id ?? null
    precoAnterior.current = agora
    if (anterior !== null && agora === null && precoAbertoId === anterior) setPrecoAbertoId(null)
  }, [precoEditando, precoAbertoId])

  const mudar = (
    parcial: Partial<
      Pick<RascunhoDeServicos, "novoTitulo" | "novaDescricao" | "novoPreco" | "precoEditando">
    >,
  ) => {
    envio.setErro("")
    aoMudar(vazioOuNull({ ...atual, ...parcial }))
  }

  const guardarServicos = (servicos: readonly ServicoDaFicha[]) => {
    atualizarFichaNoCache(cliente, escopo, (atualFicha) => ({ ...atualFicha, servicos }))
  }

  const adicionar = async () => {
    envio.setTentou(true)
    if (Object.keys(erros).length > 0) {
      envio.setErro(primeiroErro(erros))
      return
    }
    const tituloEnviado = novoTitulo.trim()
    const descricaoEnviada = novaDescricao.trim()
    const preco = centavosDoTexto(novoPreco)
    const precoEnviado = typeof preco === "number" ? preco : null
    const antes = lerFichaDoCache(cliente, escopo)?.servicos ?? ficha.servicos
    const resultado = await envio.executar("servico", async () => {
      try {
        return {
          tipo: "criado" as const,
          servicos: await publicarServico({
            titulo: tituloEnviado,
            descricao: descricaoEnviada,
            ...(typeof preco === "number" ? { precoCentavos: preco } : {}),
          }),
        }
      } catch (falha) {
        if (falha instanceof FalhaDaApi && falha.codigo === "rede") {
          // Falha de rede não diz se o servidor gravou: relê antes de oferecer nova tentativa.
          await cliente.refetchQueries({ queryKey: chaveDaMinhaFicha(escopo) })
          const depois = lerFichaDoCache(cliente, escopo)?.servicos ?? []
          if (
            servicoCriadoNaRecarga(antes, depois, {
              titulo: tituloEnviado,
              descricao: descricaoEnviada,
              precoCentavos: precoEnviado,
            }) !== undefined
          ) {
            return { tipo: "recuperado" as const, servicos: depois }
          }
        }
        throw falha
      }
    })
    if (resultado.tipo !== "enviado") return
    guardarServicos(resultado.valor.servicos)
    envio.setTentou(false)
    const agora = rascunhoDaParte(lerRascunhos(escopo), "servicos")
    let limpou = false
    if (
      agora === undefined ||
      (agora.novoTitulo === novoTitulo &&
        agora.novaDescricao === novaDescricao &&
        agora.novoPreco === novoPreco)
    ) {
      aoMudar(
        agora === undefined
          ? null
          : vazioOuNull({ ...agora, novoTitulo: "", novaDescricao: "", novoPreco: "" }),
      )
      limpou = true
    }
    if (limpou) aoConcluir("Serviço adicionado.")
  }

  const mover = async (servico: ServicoDaFicha, direcao: "cima" | "baixo") => {
    const resultado = await envio.executar(
      "ordem",
      () => moverServico(servico.id, direcao),
      servico.id,
    )
    if (resultado.tipo === "enviado") guardarServicos(resultado.valor)
  }

  const remover = async (servico: ServicoDaFicha) => {
    const resultado = await envio.executar("remover", () => removerServico(servico.id), servico.id)
    if (resultado.tipo !== "enviado") return
    guardarServicos(resultado.valor)
    const agora = rascunhoDaParte(lerRascunhos(escopo), "servicos")
    if (agora?.precoEditando?.id === servico.id) {
      aoMudar(vazioOuNull({ ...agora, precoEditando: null }))
    }
    aoConcluir("Serviço removido.")
  }

  const salvarPreco = async (servico: ServicoDaFicha) => {
    const alvo = precoEditando
    if (alvo === null || alvo.id !== servico.id) return
    const problema = validarPreco(alvo.texto)
    if (problema !== null) {
      envio.setErroNoItem({ id: servico.id, mensagem: problema })
      return
    }
    const preco = centavosDoTexto(alvo.texto)
    const centavos = preco === "invalido" ? null : preco
    const enviado = { ...alvo }
    const resultado = await envio.executar(
      "preco",
      () => mudarPrecoDoServico(servico.id, centavos),
      servico.id,
    )
    if (resultado.tipo !== "enviado") return
    guardarServicos(resultado.valor)
    const agora = rascunhoDaParte(lerRascunhos(escopo), "servicos")
    if (
      agora !== undefined &&
      agora.precoEditando?.id === enviado.id &&
      agora.precoEditando.texto === enviado.texto
    ) {
      aoMudar(vazioOuNull({ ...agora, precoEditando: null }))
      aoConcluir("Preço atualizado.")
    }
  }

  return (
    <div className="grid gap-6">
      {ficha.servicos.length === 0 ? (
        <p className="text-corpo text-muted-foreground">
          Nenhum serviço ainda. Comece pelo que você mais faz.
        </p>
      ) : (
        <ul className="grid gap-3">
          {ficha.servicos.map((servico, indice) => {
            const editandoPreco = precoAbertoId === servico.id
            const textoPreco =
              precoEditando?.id === servico.id
                ? precoEditando.texto
                : precoParaCampo(servico.precoCentavos)
            return (
              <li
                key={servico.id}
                className="grid gap-2 rounded-folha bg-card p-4 shadow-[inset_0_0_0_1px_var(--bv-linha)]"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <b className="min-w-0 text-corpo font-semibold wrap-break-word">
                    {servico.titulo}
                  </b>
                  <span className="num flex-none text-corpo-p text-muted-foreground">
                    {precoDoServico(servico.precoCentavos)}
                  </span>
                </div>
                {servico.descricao !== null && servico.descricao.trim() !== "" && (
                  <p className="text-corpo-p text-muted-foreground wrap-break-word">
                    {servico.descricao}
                  </p>
                )}
                {editandoPreco ? (
                  <form
                    noValidate
                    className="grid gap-2 pt-1"
                    onSubmit={(evento) => {
                      evento.preventDefault()
                      void salvarPreco(servico)
                    }}
                  >
                    <Campo
                      id={`negocio-preco-${servico.id}`}
                      rotulo="Preço em reais"
                      ajuda="Deixe em branco para ficar “Sob consulta”."
                    >
                      <Entrada
                        id={`negocio-preco-${servico.id}`}
                        inputMode="decimal"
                        value={textoPreco}
                        maxLength={16}
                        placeholder="Ex.: 25,90"
                        onChange={(evento) => {
                          const texto = evento.target.value
                          const salvo = precoParaCampo(servico.precoCentavos)
                          mudar({
                            precoEditando: texto === salvo ? null : { id: servico.id, texto },
                          })
                        }}
                      />
                    </Campo>
                    <div className="flex flex-wrap gap-2">
                      <Botao
                        type="submit"
                        tamanho="p"
                        carregando={envio.enviando}
                        textoCarregando="Salvando"
                      >
                        Salvar preço
                      </Botao>
                      <Botao
                        variante="texto"
                        tamanho="p"
                        onClick={() => {
                          setPrecoAbertoId(null)
                          const agora = rascunhoDaParte(lerRascunhos(escopo), "servicos")
                          if (agora?.precoEditando?.id === servico.id) {
                            aoMudar(vazioOuNull({ ...agora, precoEditando: null }))
                          }
                        }}
                      >
                        Cancelar
                      </Botao>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap gap-1 pt-1">
                    <Botao
                      variante="texto"
                      tamanho="p"
                      icone="edit"
                      disabled={envio.enviando}
                      onClick={() => {
                        envio.setErro("")
                        setPrecoAbertoId(servico.id)
                      }}
                    >
                      Mudar preço
                    </Botao>
                    <Botao
                      variante="texto"
                      tamanho="p"
                      disabled={indice === 0 || envio.enviando}
                      aria-label={`Subir ${servico.titulo}`}
                      onClick={() => void mover(servico, "cima")}
                    >
                      Subir
                    </Botao>
                    <Botao
                      variante="texto"
                      tamanho="p"
                      disabled={indice === ficha.servicos.length - 1 || envio.enviando}
                      aria-label={`Descer ${servico.titulo}`}
                      onClick={() => void mover(servico, "baixo")}
                    >
                      Descer
                    </Botao>
                    <Botao
                      variante="texto"
                      tamanho="p"
                      disabled={envio.enviando}
                      aria-label={`Remover ${servico.titulo}`}
                      onClick={() => setRemovendo(servico)}
                    >
                      Remover
                    </Botao>
                  </div>
                )}
                {envio.erroNoItem?.id === servico.id && (
                  <ErroDoCampo>{envio.erroNoItem.mensagem}</ErroDoCampo>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <form
        noValidate
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          void adicionar()
        }}
        onKeyDown={proximoCampo}
      >
        <h3 className="flex items-center gap-2 text-corpo font-semibold">
          <Icon name="add_circle" className="text-primary" />
          Adicionar serviço
        </h3>
        <Campo
          id="negocio-servico-titulo"
          rotulo="Título"
          erro={tentou ? erros.titulo : undefined}
          contador={`${novoTitulo.length}/120`}
        >
          <Entrada
            id="negocio-servico-titulo"
            value={novoTitulo}
            maxLength={120}
            autoComplete="off"
            placeholder="Ex.: Troca de tela"
            onChange={(evento) => mudar({ novoTitulo: evento.target.value })}
          />
        </Campo>
        <Campo
          id="negocio-servico-descricao"
          rotulo="Descrição"
          opcional
          erro={tentou ? erros.descricao : undefined}
          contador={`${novaDescricao.length}/600`}
        >
          <Entrada
            id="negocio-servico-descricao"
            value={novaDescricao}
            maxLength={600}
            autoComplete="off"
            placeholder="O que está incluído"
            onChange={(evento) => mudar({ novaDescricao: evento.target.value })}
          />
        </Campo>
        <Campo
          id="negocio-servico-preco"
          rotulo="Preço em reais"
          opcional
          ajuda="Deixe em branco para ficar “Sob consulta”."
          erro={tentou ? erros.preco : undefined}
        >
          <Entrada
            id="negocio-servico-preco"
            inputMode="decimal"
            value={novoPreco}
            maxLength={16}
            autoComplete="off"
            placeholder="Ex.: 25,90"
            onChange={(evento) => mudar({ novoPreco: evento.target.value })}
          />
        </Campo>

        {envio.erro !== "" && <ErroDoCampo>{envio.erro}</ErroDoCampo>}

        <Botao
          type="submit"
          cheio
          arredondado="bloco"
          icone="add"
          carregando={envio.enviando}
          textoCarregando="Adicionando"
        >
          Adicionar serviço
        </Botao>
      </form>

      <Confirmacao
        aberta={removendo !== null}
        alterar={(aberta) => {
          if (!aberta) setRemovendo(null)
        }}
        titulo="Remover este serviço?"
        detalhe={
          removendo === null
            ? ""
            : `“${removendo.titulo}” sai da sua página. Você pode adicionar de novo depois.`
        }
        aceitar="Remover"
        executar={() => {
          if (removendo !== null) void remover(removendo)
        }}
      />
    </div>
  )
}
