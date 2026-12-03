import { type FormEvent, useEffect, useRef, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { Campo, Formulario } from "@/components/bivaque/campos"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { Sobreposicao } from "@/components/bivaque/sobreposicao"
import {
  type IndicacaoCriada,
  indicarProfissional,
  lerMinhasIndicacoes,
  type MinhasIndicacoes,
  retirarIndicacao,
} from "@/lib/dados/indicacoes"
import {
  type ErrosDaIndicacao,
  errosDaIndicacao,
  linkAbsoluto,
  mensagemDaIndicacao,
} from "./formularioDeIndicacao"

/**
 * Indicar um profissional da cidade (V1-004).
 *
 * O profissional só aparece para a cidade depois que ele mesmo aceita: quem indica manda o link a
 * ele. A tela nunca mostra de volta o nome nem o telefone de uma indicação pendente, nem para quem
 * indicou: a lista diz só "aguardando confirmação". O link aparece uma única vez, na criação.
 */
export function IndicarProfissional({ aoFechar }: { readonly aoFechar: () => void }) {
  const [lido, setLido] = useState<MinhasIndicacoes | null>(null)
  const [falhaDaLeitura, setFalhaDaLeitura] = useState(false)
  const [nome, setNome] = useState("")
  const [telefone, setTelefone] = useState("")
  const [categoria, setCategoria] = useState("")
  const [erros, setErros] = useState<ErrosDaIndicacao>({})
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [criada, setCriada] = useState<(IndicacaoCriada & { nome: string }) | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [rodada, setRodada] = useState(0)
  const controle = useRef<AbortController | null>(null)
  useEffect(() => () => controle.current?.abort(), [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada recarrega a lista depois de criar ou retirar
  useEffect(() => {
    const leitura = new AbortController()
    setFalhaDaLeitura(false)
    void lerMinhasIndicacoes({ signal: leitura.signal })
      .then((dados) => {
        if (!leitura.signal.aborted) setLido(dados)
      })
      .catch(() => {
        if (!leitura.signal.aborted) setFalhaDaLeitura(true)
      })
    return () => leitura.abort()
  }, [rodada])

  async function indicar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (controle.current !== null) return
    const problemas = errosDaIndicacao(nome, telefone, categoria)
    setErros(problemas)
    if (Object.keys(problemas).length > 0) return
    const envio = new AbortController()
    controle.current = envio
    setEnviando(true)
    setErro(null)
    try {
      const feita = await indicarProfissional(
        { nome: nome.trim(), telefone: telefone.trim(), categoria },
        { signal: envio.signal },
      )
      if (envio.signal.aborted) return
      setCriada({ ...feita, nome: nome.trim() })
      setNome("")
      setTelefone("")
      setCategoria("")
      setRodada((atual) => atual + 1)
    } catch (falha: unknown) {
      if (!envio.signal.aborted) setErro(mensagemDaIndicacao(falha))
    } finally {
      controle.current = null
      if (!envio.signal.aborted) setEnviando(false)
    }
  }

  async function retirar(id: string) {
    setAviso(null)
    try {
      await retirarIndicacao(id)
      setRodada((atual) => atual + 1)
    } catch {
      setAviso("Não foi possível retirar agora. Tente de novo.")
    }
  }

  async function copiar(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      setAviso("Link copiado.")
    } catch {
      setAviso("Não foi possível copiar. Selecione o link e copie à mão.")
    }
  }

  async function compartilhar(link: string, quem: string) {
    try {
      await navigator.share({
        title: "Bivaque",
        text: `${quem}, você foi indicado no Bivaque. Confirme se aceita aparecer para a cidade:`,
        url: link,
      })
    } catch {
      // A pessoa fechou o compartilhamento: nada a fazer, o link segue na tela.
    }
  }

  const link = criada === null ? null : linkAbsoluto(criada.caminho)
  const podeCompartilhar = typeof navigator !== "undefined" && typeof navigator.share === "function"

  return (
    <Sobreposicao
      id="folha"
      formulario
      titulo="Indicar um profissional"
      descricao="Ele só aparece para a cidade depois de aceitar."
      aoFechar={aoFechar}
    >
      <div data-fluxo="indicar-profissional" className="grid gap-4 px-1 pb-2">
        {criada !== null && link !== null ? (
          <div
            data-etapa="link"
            className="grid gap-3 rounded-2xl bg-(--surface-lowest) p-4 ring-1 ring-(--outline-variant)"
          >
            <b className="text-base">Indicação pronta</b>
            <p className="text-sm">
              Envie este link para {criada.nome}. Para aceitar, ele entra com o e-mail dele numa
              conta que não seja a sua. Só depois disso o nome e o telefone aparecem para os membros
              da cidade. Se ele recusar, nada fica guardado.
            </p>
            <p className="text-[13px] text-(--on-surface-variant)">
              O link aparece só agora e vale por 14 dias. Copie antes de fechar.
            </p>
            <input
              readOnly
              aria-label="Link para o profissional"
              data-campo="link-da-indicacao"
              value={link}
              onFocus={(evento) => evento.currentTarget.select()}
              className="min-h-11 w-full rounded-xl border border-(--border) bg-(--card) px-3 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <Botao icone="content_copy" onClick={() => void copiar(link)}>
                Copiar link
              </Botao>
              {podeCompartilhar ? (
                <Botao
                  tom="tonal"
                  icone="share"
                  onClick={() => void compartilhar(link, criada.nome)}
                >
                  Compartilhar
                </Botao>
              ) : null}
              <Botao tom="texto" onClick={() => setCriada(null)}>
                Indicar outro
              </Botao>
            </div>
          </div>
        ) : (
          <form onSubmit={(evento) => void indicar(evento)} aria-busy={enviando} noValidate>
            <Formulario>
              <Campo
                id="indicacao-nome"
                rotulo="Nome do profissional ou do negócio"
                valor={nome}
                aoMudar={setNome}
                maxLength={80}
                autoComplete="off"
                aria-invalid={erros.nome !== undefined}
                {...(erros.nome === undefined ? {} : { nota: erros.nome })}
              />
              <Campo
                id="indicacao-telefone"
                rotulo="Telefone com DDD"
                valor={telefone}
                aoMudar={setTelefone}
                type="tel"
                inputMode="tel"
                autoComplete="off"
                maxLength={24}
                placeholder="(92) 99999-0000"
                aria-invalid={erros.telefone !== undefined}
                nota={
                  erros.telefone ??
                  "O profissional vê o telefone mascarado no link, e confirma o número inteiro ao aceitar."
                }
              />
              <div className="grid gap-1.5">
                <label htmlFor="indicacao-categoria" className="text-sm font-medium">
                  Área de atuação
                </label>
                <select
                  id="indicacao-categoria"
                  value={categoria}
                  aria-invalid={erros.categoria !== undefined}
                  onChange={(evento) => setCategoria(evento.target.value)}
                  className="min-h-11 w-full rounded-xl border border-(--border) bg-(--card) px-3 text-sm"
                >
                  <option value="" disabled>
                    Escolha uma área
                  </option>
                  {(lido?.categorias ?? []).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nome}
                    </option>
                  ))}
                </select>
                {erros.categoria === undefined ? null : (
                  <p className="text-xs text-(--destructive)">{erros.categoria}</p>
                )}
              </div>
              {erro === null ? null : (
                <p role="alert" className="text-sm text-(--destructive)">
                  {erro}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Botao tom="texto" onClick={aoFechar} disabled={enviando}>
                  Cancelar
                </Botao>
                <Botao type="submit" disabled={enviando || lido === null}>
                  {enviando ? "Criando…" : "Criar link de confirmação"}
                </Botao>
              </div>
            </Formulario>
          </form>
        )}

        {aviso === null ? null : (
          <p role="status" className="text-sm text-(--on-surface-variant)">
            {aviso}
          </p>
        )}

        <section data-lista="indicacoes-pendentes" className="grid gap-2">
          <h3 className="text-sm font-semibold">Aguardando confirmação</h3>
          {falhaDaLeitura ? (
            <p role="alert" className="text-sm text-(--destructive)">
              Não foi possível carregar suas indicações.{" "}
              <button type="button" className="underline" onClick={() => setRodada((a) => a + 1)}>
                Tentar de novo
              </button>
            </p>
          ) : lido === null ? (
            <EsqueletoDeLista linhas={1} />
          ) : lido.pendentes.length === 0 ? (
            <p className="text-sm text-(--on-surface-variant)">
              Nenhuma indicação esperando resposta.
            </p>
          ) : (
            <ul className="grid gap-2">
              {lido.pendentes.map((item) => (
                <li
                  key={item.id}
                  data-indicacao={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-(--surface-lowest) px-4 py-3 ring-1 ring-(--outline-variant)"
                >
                  <span className="grid min-w-0">
                    <b className="text-[15px]">Aguardando confirmação</b>
                    <small className="text-[13px] text-(--on-surface-variant)">
                      {item.categoriaNome}
                    </small>
                  </span>
                  <Botao tom="texto" onClick={() => void retirar(item.id)}>
                    Retirar
                  </Botao>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Sobreposicao>
  )
}
