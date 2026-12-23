import { useEffect, useState } from "react"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  denunciarNotaDaIndicacao,
  editarIndicacao,
  type Indicacao,
  indicarNegocio,
  type MinhaIndicacao,
} from "@/lib/dados/indicacoes"
import {
  AreaDeTexto,
  Botao,
  Campo,
  ErroDoCampo,
  Folha,
  FolhaCabecalho,
  Interruptor,
  SeloB,
} from "@/src/ds"
import { mensagemDaFalha } from "@/src/negocios/falha"
import {
  acaoDoEnvioDaIndicacao,
  formularioInicialDaIndicacao,
  notaDaIndicacao,
  TEXTO_DA_INDICACAO_SEM_NOTA,
  TEXTO_DA_INDICACAO_SUMIU,
} from "@/src/negocios/indicacoes"

const MAX_NOTA = 280
const MAX_MOTIVO = 500

function ehConflito(falha: unknown): boolean {
  return falha instanceof FalhaDaApi && falha.codigo === "conflito"
}

/** Indicar, editar e retirar: nota opcional com contador, bairro desligado por padrão. */
export function FolhaDaIndicacao({
  aberta,
  onFechar,
  negocioId,
  negocioNome,
  editando,
  minha,
  podeEscreverNota,
  aoConcluir,
  aoPedirRetirada,
  aoAtualizar,
}: {
  aberta: boolean
  onFechar: () => void
  negocioId: string
  negocioNome: string
  /** O modo é fixo desde que a folha abriu: editar nunca vira um POST novo. */
  editando: boolean
  minha: MinhaIndicacao | null
  podeEscreverNota: boolean
  aoConcluir: (mensagem: string) => void
  aoPedirRetirada: () => void
  aoAtualizar: () => void
}) {
  const [nota, setNota] = useState("")
  const [mostrarBairro, setMostrarBairro] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState("")

  // Reinicia só ao abrir; uma releitura da ficha não apaga o que a pessoa está digitando.
  // biome-ignore lint/correctness/useExhaustiveDependencies: o estado nasce do que existia ao abrir
  useEffect(() => {
    if (!aberta) return
    const inicial = formularioInicialDaIndicacao(editando ? minha : null)
    setNota(inicial.nota)
    setMostrarBairro(inicial.mostrarBairro)
    setErro("")
    setOcupado(false)
  }, [aberta])

  const enviar = async () => {
    if (ocupado) return
    const acao = acaoDoEnvioDaIndicacao(editando, minha)
    if (acao === "sumiu") {
      setErro(TEXTO_DA_INDICACAO_SUMIU)
      return
    }
    const texto = podeEscreverNota ? notaDaIndicacao(nota) : null
    const bairro = podeEscreverNota && mostrarBairro
    setOcupado(true)
    setErro("")
    try {
      if (acao === "editar") {
        await editarIndicacao(negocioId, { nota: texto, mostrarBairro: bairro })
      } else if (podeEscreverNota) {
        await indicarNegocio(negocioId, { nota: texto, mostrarBairro: bairro })
      } else {
        await indicarNegocio(negocioId, {})
      }
      aoConcluir(acao === "editar" ? "Indicação atualizada." : "Indicação registrada.")
    } catch (falha) {
      setErro(mensagemDaFalha(falha, "indicacao"))
      if (ehConflito(falha)) aoAtualizar()
    } finally {
      setOcupado(false)
    }
  }

  const nome = negocioNome.trim() === "" ? "este negócio" : negocioNome
  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho
          titulo={editando ? "Editar indicação" : `Indicar ${nome}`}
          descricao="Seu nome nunca aparece no negócio. A indicação conta para a sua família."
        />
        <div className="grid gap-4 px-6 pt-2">
          {podeEscreverNota ? (
            <>
              <Campo
                id="indicacao-nota"
                rotulo="Conte como foi"
                opcional
                contador={`${nota.length}/${MAX_NOTA}`}
              >
                <AreaDeTexto
                  id="indicacao-nota"
                  value={nota}
                  maxLength={MAX_NOTA}
                  onChange={(ev) => setNota(ev.target.value.slice(0, MAX_NOTA))}
                  placeholder="O que fizeram, se cumpriram o combinado, se voltaria a chamar"
                  className="min-h-32 p-3"
                />
              </Campo>
              {/* biome-ignore lint/a11y/noLabelWithoutControl: o interruptor está dentro do rótulo */}
              <label className="flex min-h-14 cursor-pointer items-center gap-3">
                <span className="min-w-0 flex-1">
                  <b className="block text-corpo font-semibold">Mostrar meu bairro na nota</b>
                  <span className="block text-corpo-p text-muted-foreground">
                    Aparece “Família de” com o seu bairro. Seu nome nunca aparece.
                  </span>
                </span>
                <Interruptor
                  checked={mostrarBairro}
                  onCheckedChange={(valor) => setMostrarBairro(valor === true)}
                  aria-label="Mostrar meu bairro na nota"
                />
              </label>
            </>
          ) : (
            <p className="text-corpo text-muted-foreground">{TEXTO_DA_INDICACAO_SEM_NOTA}</p>
          )}
          <ErroDoCampo>{erro}</ErroDoCampo>
          <Botao
            cheio
            arredondado="bloco"
            carregando={ocupado}
            textoCarregando="Enviando"
            onClick={() => void enviar()}
          >
            <SeloB forma="sol" className="size-6" />
            {editando ? "Salvar alterações" : "Indicar"}
          </Botao>
          {editando && minha !== null && (
            <Botao variante="texto" cheio onClick={aoPedirRetirada}>
              Retirar indicação
            </Botao>
          )}
        </div>
      </div>
    </Folha>
  )
}

/** Denunciar uma nota: o motivo é obrigatório e vai para a moderação. */
export function FolhaDaDenuncia({
  negocioId,
  alvo,
  onFechar,
  aoConcluir,
}: {
  negocioId: string
  alvo: Indicacao | null
  onFechar: () => void
  aoConcluir: (mensagem: string) => void
}) {
  const [motivo, setMotivo] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState("")

  // biome-ignore lint/correctness/useExhaustiveDependencies: cada nota denunciada começa um motivo novo
  useEffect(() => {
    if (alvo === null) return
    setMotivo("")
    setErro("")
    setOcupado(false)
  }, [alvo?.id])

  const enviar = async () => {
    const limpo = motivo.trim()
    if (alvo === null || limpo === "" || ocupado) return
    setOcupado(true)
    setErro("")
    try {
      await denunciarNotaDaIndicacao(negocioId, alvo.id, limpo)
      aoConcluir("Denúncia enviada para análise.")
    } catch (falha) {
      setErro(mensagemDaFalha(falha, "denuncia"))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Folha aberta={alvo !== null} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho
          titulo="Denunciar nota"
          descricao="Conte o motivo. A equipe confere antes de tomar qualquer atitude."
        />
        <div className="grid gap-4 px-6 pt-2">
          <Campo id="denuncia-motivo" rotulo="Motivo" contador={`${motivo.length}/${MAX_MOTIVO}`}>
            <AreaDeTexto
              id="denuncia-motivo"
              value={motivo}
              maxLength={MAX_MOTIVO}
              onChange={(ev) => setMotivo(ev.target.value.slice(0, MAX_MOTIVO))}
              placeholder="Ex.: o texto ofende ou parece combinar outro serviço."
              className="min-h-32 p-3"
            />
          </Campo>
          <ErroDoCampo>{erro}</ErroDoCampo>
          <Botao
            cheio
            arredondado="bloco"
            icone="send"
            disabled={motivo.trim() === ""}
            carregando={ocupado}
            textoCarregando="Enviando"
            onClick={() => void enviar()}
          >
            Enviar denúncia
          </Botao>
        </div>
      </div>
    </Folha>
  )
}
