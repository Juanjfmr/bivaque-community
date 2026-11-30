import { type FormEvent, useCallback, useEffect, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { Campo } from "@/components/bivaque/campos"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { Secao } from "@/components/bivaque/secao"
import { apagarNota, lerNotas, type NotaDaVizinhanca, publicarNota } from "@/lib/dados/negocios"
import { dataDaNota, mensagemDaNota, validarNota } from "@/src/negocios/formulario"

/**
 * Notas datadas da vizinhança sobre um negócio (V1-003).
 *
 * Quem lê são membros da cidade do negócio, e a nota não mostra quem a escreveu: só o
 * texto e a data. A pessoa vê "Apagar" apenas nas próprias notas (`minha`). A leitura tem
 * os cinco estados: carregando, vazio de verdade, falha com "Tentar de novo", lista e
 * "Ver mais". Uma falha de leitura nunca vira "nenhuma nota".
 *
 * `podeEscrever` é falso na ficha do próprio negócio: o responsável lê, mas não comenta.
 */
export function NotasDaVizinhanca({
  negocioId,
  podeEscrever,
}: {
  readonly negocioId: string
  readonly podeEscrever: boolean
}) {
  const [notas, setNotas] = useState<readonly NotaDaVizinhanca[] | null>(null)
  const [proximo, setProximo] = useState<string | null>(null)
  const [erro, setErro] = useState<unknown>(null)
  const [rodada, setRodada] = useState(0)
  const [texto, setTexto] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [mensagem, setMensagem] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [apagando, setApagando] = useState<string | null>(null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada é o pedido de tentar de novo
  useEffect(() => {
    const controle = new AbortController()
    setNotas(null)
    setErro(null)
    void lerNotas(negocioId, { signal: controle.signal })
      .then((lida) => {
        if (controle.signal.aborted) return
        setNotas(lida.notas)
        setProximo(lida.proximo)
      })
      .catch((falha: unknown) => {
        if (!controle.signal.aborted) setErro(falha)
      })
    return () => controle.abort()
  }, [negocioId, rodada])

  const verMais = useCallback(async () => {
    if (proximo === null || ocupado) return
    setOcupado(true)
    setMensagem(null)
    try {
      const lida = await lerNotas(negocioId, { depois: proximo })
      setNotas((atual) => [...(atual ?? []), ...lida.notas])
      setProximo(lida.proximo)
    } catch (falha: unknown) {
      setMensagem(mensagemDaNota(falha))
    } finally {
      setOcupado(false)
    }
  }, [negocioId, ocupado, proximo])

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (ocupado) return
    const problema = validarNota(texto)
    if (problema !== null) {
      setMensagem(problema)
      return
    }
    setOcupado(true)
    setMensagem(null)
    setAviso(null)
    try {
      const nova = await publicarNota(negocioId, texto)
      setNotas((atual) => [nova, ...(atual ?? [])])
      setTexto("")
      setAviso("Sua nota foi publicada.")
    } catch (falha: unknown) {
      setMensagem(mensagemDaNota(falha))
    } finally {
      setOcupado(false)
    }
  }

  async function apagar(nota: NotaDaVizinhanca) {
    if (ocupado) return
    setOcupado(true)
    setMensagem(null)
    setAviso(null)
    try {
      await apagarNota(negocioId, nota.id)
      setNotas((atual) => (atual ?? []).filter((item) => item.id !== nota.id))
      setAviso("Sua nota foi apagada.")
    } catch (falha: unknown) {
      setMensagem(mensagemDaNota(falha))
    } finally {
      setApagando(null)
      setOcupado(false)
    }
  }

  return (
    <Secao titulo="Notas da vizinhança" className="max-w-2xl">
      <div data-bloco="notas" className="grid gap-3">
        <p className="text-sm text-(--on-surface-variant)">
          Recados de quem mora na cidade deste negócio. Ninguém aparece pelo nome.
        </p>
        {erro !== null ? (
          // Bloco embutido na ficha: a falha é só dele (sem tela de erro inteira nem
          // segundo h1) e sempre oferece nova tentativa — nunca vira "nenhuma nota".
          <div data-estado="falha-das-notas" className="grid justify-items-start gap-2">
            <p role="alert" className="text-sm text-(--destructive)">
              Não foi possível carregar as notas agora.
            </p>
            <Botao tom="contornado" icone="refresh" onClick={() => setRodada((atual) => atual + 1)}>
              Tentar de novo
            </Botao>
          </div>
        ) : notas === null ? (
          <EsqueletoDeLista linhas={2} />
        ) : notas.length === 0 ? (
          <p data-estado="sem-notas" className="text-sm text-(--on-surface-variant)">
            Ainda não há notas. {podeEscrever ? "Seja a primeira pessoa a deixar uma." : ""}
          </p>
        ) : (
          <ul data-lista="notas" className="grid gap-2">
            {notas.map((nota) => (
              <li
                key={nota.id}
                data-nota={nota.id}
                className="grid gap-1 rounded-2xl bg-(--surface-lowest) px-4 py-3 ring-1 ring-(--outline-variant)"
              >
                <p className="break-words text-[15px] leading-6 whitespace-pre-line">
                  {nota.texto}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <time
                    dateTime={nota.criadaEm}
                    className="text-[13px] text-(--on-surface-variant)"
                  >
                    {dataDaNota(nota.criadaEm)}
                  </time>
                  {nota.minha ? (
                    apagando === nota.id ? (
                      <span className="flex items-center gap-1">
                        <Botao tom="perigo" disabled={ocupado} onClick={() => void apagar(nota)}>
                          Apagar mesmo
                        </Botao>
                        <Botao tom="texto" onClick={() => setApagando(null)}>
                          Manter
                        </Botao>
                      </span>
                    ) : (
                      <Botao
                        tom="texto"
                        icone="delete"
                        disabled={ocupado}
                        aria-label={`Apagar minha nota de ${dataDaNota(nota.criadaEm)}`}
                        onClick={() => setApagando(nota.id)}
                      >
                        Apagar
                      </Botao>
                    )
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
        {proximo === null || notas === null ? null : (
          <div className="flex justify-start">
            <Botao tom="contornado" disabled={ocupado} onClick={() => void verMais()}>
              Ver mais notas
            </Botao>
          </div>
        )}
        {mensagem === null ? null : (
          <p role="alert" className="text-sm text-(--destructive)">
            {mensagem}
          </p>
        )}
        {aviso === null ? null : (
          <p role="status" className="text-sm text-(--primary)">
            {aviso}
          </p>
        )}
        {podeEscrever ? (
          <form onSubmit={(evento) => void enviar(evento)} aria-busy={ocupado} noValidate>
            <div className="grid gap-3">
              <Campo
                id="nota-texto"
                rotulo="Deixe uma nota para a vizinhança"
                area
                valor={texto}
                aoMudar={setTexto}
                nota={`${texto.length}/500 caracteres.`}
              />
              <div className="flex justify-end">
                <Botao type="submit" tom="contornado" icone="forum" disabled={ocupado}>
                  {ocupado ? "Enviando…" : "Publicar nota"}
                </Botao>
              </div>
            </div>
          </form>
        ) : (
          <p className="text-sm text-(--on-surface-variant)">
            Esta é a sua ficha: você lê as notas da vizinhança, mas quem comenta são os outros
            moradores.
          </p>
        )}
      </div>
    </Secao>
  )
}
