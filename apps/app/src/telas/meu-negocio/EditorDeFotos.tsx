import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { FotoDaFicha, MinhaFicha } from "@/lib/dados/negocios"
import { legendarFoto, moverFoto, publicarFoto, removerFoto } from "@/lib/dados/negocios"
import { Botao, Campo, CampoFoto, Confirmacao, Entrada, ErroDoCampo, Miniatura } from "@/src/ds"
import { fotoCriadaNaRecarga } from "@/src/meu-negocio/acoes"
import {
  atualizarFichaNoCache,
  chaveDaMinhaFicha,
  lerFichaDoCache,
} from "@/src/meu-negocio/consulta"
import { lerRascunhos, type RascunhoDeFotos, rascunhoDaParte } from "@/src/meu-negocio/rascunho"
import { arquivoDaFotoDaSugestao } from "@/src/negocios/sugestao"
import { chaveDaParte, useEnvio } from "./useEnvio"

const VAZIO: RascunhoDeFotos = { tipo: "fotos", nova: null, legendaEditando: null }

function vazioOuNull(rascunho: RascunhoDeFotos): RascunhoDeFotos | null {
  return rascunho.nova === null && rascunho.legendaEditando === null ? null : rascunho
}

/** Fotos do trabalho: legenda, ordem, legenda editada e nova foto pelo mesmo preparo do desapego. */
export function EditorDeFotos({
  escopo,
  ficha,
  rascunho,
  aoMudar,
  aoConcluir,
  aoFalharImagem,
}: {
  escopo: string
  ficha: MinhaFicha
  rascunho: RascunhoDeFotos | undefined
  aoMudar: (rascunho: RascunhoDeFotos | null) => void
  aoConcluir: (aviso: string) => void
  aoFalharImagem?: () => void
}) {
  const cliente = useQueryClient()
  const envio = useEnvio(chaveDaParte(escopo, "fotos"))
  const atual = rascunho ?? VAZIO
  const nova = atual.nova
  const legendaEditando = atual.legendaEditando
  const [legendaAbertaId, setLegendaAbertaId] = useState<string | null>(
    () => legendaEditando?.id ?? null,
  )
  const [fotoOcupada, setFotoOcupada] = useState(false)
  const [removendo, setRemovendo] = useState<FotoDaFicha | null>(null)

  const legendaAnterior = useRef(legendaEditando?.id ?? null)
  useEffect(() => {
    const anterior = legendaAnterior.current
    const agora = legendaEditando?.id ?? null
    legendaAnterior.current = agora
    if (anterior !== null && agora === null && legendaAbertaId === anterior) {
      setLegendaAbertaId(null)
    }
  }, [legendaEditando, legendaAbertaId])

  const mudar = (parcial: Partial<Pick<RascunhoDeFotos, "nova" | "legendaEditando">>) => {
    envio.setErro("")
    aoMudar(vazioOuNull({ ...atual, ...parcial }))
  }

  const guardarFotos = (fotos: readonly FotoDaFicha[]) => {
    atualizarFichaNoCache(cliente, escopo, (atualFicha) => ({ ...atualFicha, fotos }))
  }

  const mudarLegendaNova = (legenda: string) => {
    if (nova === null) return
    mudar({ nova: { dataUrl: nova.dataUrl, legenda } })
  }

  const publicar = async () => {
    if (nova === null) return
    const arquivo = arquivoDaFotoDaSugestao(nova.dataUrl)
    if (arquivo === undefined) {
      envio.setErro("Não foi possível usar a foto. Escolha outra imagem.")
      return
    }
    const legendaEnviada = nova.legenda
    const dataUrlEnviada = nova.dataUrl
    const antes = lerFichaDoCache(cliente, escopo)?.fotos ?? ficha.fotos
    const resultado = await envio.executar("foto", async () => {
      try {
        return { tipo: "criado" as const, fotos: await publicarFoto(arquivo, legendaEnviada) }
      } catch (falha) {
        if (falha instanceof FalhaDaApi && falha.codigo === "rede") {
          // Falha de rede não diz se o servidor gravou: relê antes de oferecer nova tentativa.
          await cliente.refetchQueries({ queryKey: chaveDaMinhaFicha(escopo) })
          const depois = lerFichaDoCache(cliente, escopo)?.fotos ?? []
          if (fotoCriadaNaRecarga(antes, depois, legendaEnviada) !== undefined) {
            return { tipo: "recuperado" as const, fotos: depois }
          }
        }
        throw falha
      }
    })
    if (resultado.tipo !== "enviado") return
    guardarFotos(resultado.valor.fotos)
    const agora = rascunhoDaParte(lerRascunhos(escopo), "fotos")
    if (agora === undefined) {
      aoConcluir("Foto publicada.")
      return
    }
    if (agora.nova?.dataUrl === dataUrlEnviada && agora.nova.legenda === legendaEnviada) {
      aoMudar(vazioOuNull({ ...agora, nova: null }))
      aoConcluir("Foto publicada.")
    }
  }

  const mover = async (foto: FotoDaFicha, direcao: "cima" | "baixo") => {
    const resultado = await envio.executar("ordem", () => moverFoto(foto.id, direcao), foto.id)
    if (resultado.tipo === "enviado") guardarFotos(resultado.valor)
  }

  const remover = async (foto: FotoDaFicha) => {
    const resultado = await envio.executar("remover", () => removerFoto(foto.id), foto.id)
    if (resultado.tipo !== "enviado") return
    guardarFotos(resultado.valor)
    const agora = rascunhoDaParte(lerRascunhos(escopo), "fotos")
    if (agora?.legendaEditando?.id === foto.id) {
      aoMudar(vazioOuNull({ ...agora, legendaEditando: null }))
    }
    if (legendaAbertaId === foto.id) setLegendaAbertaId(null)
    aoConcluir("Foto removida.")
  }

  const salvarLegenda = async (foto: FotoDaFicha) => {
    const alvo = legendaEditando
    if (alvo === null || alvo.id !== foto.id) return
    const enviado = { ...alvo }
    const resultado = await envio.executar(
      "legenda",
      () => legendarFoto(foto.id, alvo.texto),
      foto.id,
    )
    if (resultado.tipo !== "enviado") return
    guardarFotos(resultado.valor)
    const agora = rascunhoDaParte(lerRascunhos(escopo), "fotos")
    if (
      agora?.legendaEditando?.id === enviado.id &&
      agora.legendaEditando.texto === enviado.texto
    ) {
      aoMudar(vazioOuNull({ ...agora, legendaEditando: null }))
      aoConcluir("Legenda salva.")
    }
  }

  return (
    <div className="grid gap-6">
      {ficha.fotos.length > 0 && (
        <ul className="grid gap-3">
          {ficha.fotos.map((foto, indice) => {
            const editando = legendaAbertaId === foto.id
            const textoLegenda =
              legendaEditando?.id === foto.id ? legendaEditando.texto : (foto.legenda ?? "")
            return (
              <li
                key={foto.id}
                className="grid gap-3 rounded-folha bg-card p-4 shadow-[inset_0_0_0_1px_var(--bv-linha)]"
              >
                <div className="flex items-center gap-3">
                  <Miniatura
                    key={foto.url}
                    negocio={{
                      nome: foto.legenda ?? "Foto do trabalho",
                      tipo: "",
                      fotos: [{ tipo: "foto", src: foto.url, largura: 4, altura: 3 }],
                    }}
                    tamanho={88}
                    {...(aoFalharImagem === undefined ? {} : { aoFalharImagem })}
                  />
                  <div className="min-w-0 flex-1">
                    <b className="block text-corpo font-semibold">Foto {indice + 1}</b>
                    <span className="block text-corpo-p text-muted-foreground wrap-break-word">
                      {foto.legenda ?? "Sem legenda"}
                    </span>
                  </div>
                </div>
                {editando ? (
                  <form
                    noValidate
                    className="grid gap-3"
                    onSubmit={(evento) => {
                      evento.preventDefault()
                      void salvarLegenda(foto)
                    }}
                  >
                    <Campo
                      id={`negocio-legenda-${foto.id}`}
                      rotulo="Legenda"
                      opcional
                      contador={`${textoLegenda.length}/120`}
                    >
                      <Entrada
                        id={`negocio-legenda-${foto.id}`}
                        value={textoLegenda}
                        maxLength={120}
                        autoComplete="off"
                        placeholder="O que aparece nesta foto"
                        onChange={(evento) => {
                          const texto = evento.target.value
                          const salvo = foto.legenda ?? ""
                          mudar({
                            legendaEditando: texto === salvo ? null : { id: foto.id, texto },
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
                        Salvar legenda
                      </Botao>
                      <Botao
                        variante="texto"
                        tamanho="p"
                        onClick={() => {
                          setLegendaAbertaId(null)
                          const agora = rascunhoDaParte(lerRascunhos(escopo), "fotos")
                          if (agora?.legendaEditando?.id === foto.id) {
                            aoMudar(vazioOuNull({ ...agora, legendaEditando: null }))
                          }
                        }}
                      >
                        Cancelar
                      </Botao>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    <Botao
                      variante="texto"
                      tamanho="p"
                      icone="edit"
                      disabled={envio.enviando}
                      onClick={() => {
                        envio.setErro("")
                        if (legendaEditando !== null && legendaEditando.id !== foto.id) {
                          mudar({ legendaEditando: null })
                        }
                        setLegendaAbertaId(foto.id)
                      }}
                    >
                      Mudar legenda
                    </Botao>
                    <Botao
                      variante="texto"
                      tamanho="p"
                      disabled={indice === 0 || envio.enviando}
                      aria-label={`Subir foto ${indice + 1}`}
                      onClick={() => void mover(foto, "cima")}
                    >
                      Subir
                    </Botao>
                    <Botao
                      variante="texto"
                      tamanho="p"
                      disabled={indice === ficha.fotos.length - 1 || envio.enviando}
                      aria-label={`Descer foto ${indice + 1}`}
                      onClick={() => void mover(foto, "baixo")}
                    >
                      Descer
                    </Botao>
                    <Botao
                      variante="texto"
                      tamanho="p"
                      disabled={envio.enviando}
                      aria-label={`Remover foto ${indice + 1}`}
                      onClick={() => setRemovendo(foto)}
                    >
                      Remover
                    </Botao>
                  </div>
                )}
                {envio.erroNoItem?.id === foto.id && (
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
          void publicar()
        }}
      >
        <h3 className="text-corpo font-semibold">Adicionar foto</h3>
        <p className="text-corpo-p text-muted-foreground">
          A imagem é preparada aqui e o servidor limpa o que não precisa antes de guardar.
        </p>
        <CampoFoto
          {...(nova === null ? {} : { foto: nova.dataUrl })}
          onChange={(dataUrl) =>
            mudar({
              nova: dataUrl === undefined ? null : { dataUrl, legenda: nova?.legenda ?? "" },
            })
          }
          ocupado={fotoOcupada}
          setOcupado={setFotoOcupada}
          rotuloAdicionar="Escolher foto"
        />
        {nova !== null && (
          <Campo
            id="negocio-foto-legenda"
            rotulo="Legenda"
            opcional
            contador={`${nova.legenda.length}/120`}
          >
            <Entrada
              id="negocio-foto-legenda"
              value={nova.legenda}
              maxLength={120}
              autoComplete="off"
              placeholder="O que aparece nesta foto"
              onChange={(evento) => mudarLegendaNova(evento.target.value)}
            />
          </Campo>
        )}

        {envio.erro !== "" && <ErroDoCampo>{envio.erro}</ErroDoCampo>}

        <Botao
          type="submit"
          cheio
          arredondado="bloco"
          icone="add_a_photo"
          disabled={nova === null || fotoOcupada}
          carregando={envio.enviando}
          textoCarregando="Publicando"
        >
          Publicar foto
        </Botao>
      </form>

      <Confirmacao
        aberta={removendo !== null}
        alterar={(aberta) => {
          if (!aberta) setRemovendo(null)
        }}
        titulo="Remover esta foto?"
        detalhe="A foto sai da sua página e do portfólio. Não dá para recuperar depois."
        aceitar="Remover"
        executar={() => {
          if (removendo !== null) void remover(removendo)
        }}
      />
    </div>
  )
}
