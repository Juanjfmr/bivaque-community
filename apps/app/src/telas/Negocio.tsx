"use client"

import { useParams } from "@tanstack/react-router"
import { HeartPulse, PartyPopper } from "lucide-react"
import type { FormEvent } from "react"
import { useEffect, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { Capa } from "@/components/bivaque/capa"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { Etiqueta } from "@/components/bivaque/etiqueta"
import { Icone } from "@/components/bivaque/icone"
import { Secao } from "@/components/bivaque/secao"
import {
  buscarNegocio,
  type ContatoDoNegocio,
  contatoDoNegocio,
  type Negocio as FichaDoNegocio,
  formatarTelefone,
  mudarSalvo,
  solicitarReivindicacao,
} from "@/lib/dados/negocios"
import { useNavegacao, useRolagemEFoco } from "@/lib/navegacao/react"
import { CARGA_CONCLUIDA } from "@/lib/navegacao/restauracao"
import { validarParametros } from "@/lib/navegacao/rotas"
import { FalhaDaLeitura } from "@/src/negocios/FalhaDaLeitura"
import { precoEmReais } from "@/src/negocios/formulario"
import { NotasDaVizinhanca } from "@/src/negocios/NotasDaVizinhanca"
import { RelatarNegocio } from "@/src/negocios/RelatarNegocio"
import { TelaIndisponivel } from "@/src/telas/TelaIndisponivel"

export function Negocio() {
  const parametros = useParams({ strict: false }) as Record<string, string | undefined>
  const id = parametros["id"] ?? ""
  const navegacao = useNavegacao()
  const [negocio, setNegocio] = useState<FichaDoNegocio | null>(null)
  const [erro, setErro] = useState<unknown>(null)
  const [rodada, setRodada] = useState(0)
  const [salvo, setSalvo] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erroSalvo, setErroSalvo] = useState(false)

  async function alternarSalvo() {
    if (salvando) return
    setSalvando(true)
    setErroSalvo(false)
    try {
      setSalvo(await mudarSalvo(id, !salvo))
    } catch {
      setErroSalvo(true)
    } finally {
      setSalvando(false)
    }
  }
  const [formulario, setFormulario] = useState(false)
  const [tipo, setTipo] = useState<"assumir" | "remover">("assumir")
  const [contato, setContato] = useState("")
  const [mensagem, setMensagem] = useState("")
  const [envio, setEnvio] = useState<"ocioso" | "enviando" | "enviado" | "erro">("ocioso")

  async function enviarSolicitacao(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (envio === "enviando") return
    if (contato.trim().length < 3) {
      setEnvio("erro")
      return
    }
    setEnvio("enviando")
    try {
      await solicitarReivindicacao(id, { tipo, contato: contato.trim(), mensagem: mensagem.trim() })
      setContato("")
      setMensagem("")
      setEnvio("enviado")
    } catch {
      setEnvio("erro")
    }
  }

  useRolagemEFoco(CARGA_CONCLUIDA)
  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada é o pedido de tentar de novo
  useEffect(() => {
    const controle = new AbortController()
    setNegocio(null)
    setErro(null)
    setSalvo(false)
    setFormulario(false)
    setContato("")
    setMensagem("")
    setEnvio("ocioso")
    void buscarNegocio(id, { signal: controle.signal })
      .then((lido) => {
        if (!controle.signal.aborted) {
          setNegocio(lido)
          setSalvo(lido.salvo)
        }
      })
      .catch((falha: unknown) => {
        if (!controle.signal.aborted) setErro(falha)
      })
    return () => controle.abort()
  }, [id, rodada])

  const validacao = validarParametros("negocio", { id })
  if (!validacao.ok) return <TelaIndisponivel motivo={validacao.motivo} />
  const textoCategoria = negocio?.categoriaNome.toLocaleLowerCase("pt-BR") ?? ""
  const IconeCategoria = textoCategoria.includes("saúde")
    ? HeartPulse
    : textoCategoria.includes("fest")
      ? PartyPopper
      : null

  return (
    <section data-tela="negocio" className="grid min-w-0 gap-2">
      {erro !== null ? (
        <FalhaDaLeitura falha={erro} aoTentar={() => setRodada((atual) => atual + 1)} />
      ) : negocio === null ? (
        <EsqueletoDeLista linhas={3} />
      ) : (
        <>
          {negocio.foto === null ? null : (
            <Capa
              fonte={negocio.foto}
              alt={negocio.fotoDescricao ?? negocio.nome}
              className="rounded-2xl"
            />
          )}
          <div className="grid gap-2 px-1">
            <Etiqueta tom="neutro">
              <span className="inline-flex items-center gap-1.5">
                {IconeCategoria === null ? null : (
                  <IconeCategoria
                    aria-hidden="true"
                    className="size-4 text-(--primary)"
                    strokeWidth={1.75}
                  />
                )}
                {negocio.categoriaNome}
              </span>
            </Etiqueta>
            {!negocio.reivindicado ? (
              <Etiqueta tom="neutro">Aguardando o responsável</Etiqueta>
            ) : null}
            <h1
              id="titulo-da-tela"
              data-titulo-da-tela
              tabIndex={-1}
              className="text-[24px] leading-8"
            >
              {negocio.nome}
            </h1>
            <p className="text-sm text-(--on-surface-variant)">
              {negocio.categoriaNome} · {negocio.cidade}
            </p>
            {negocio.indicacoes > 0 ? (
              <p className="text-sm text-(--on-surface-variant)">
                {negocio.indicacoes} indicações na comunidade
              </p>
            ) : null}
          </div>
          <Secao titulo="Como pode ajudar">
            <p className="text-[15px] leading-6">
              {negocio.descricao ?? "O responsável ainda não completou a descrição."}
            </p>
          </Secao>
          {negocio.instagram || negocio.linkExterno ? (
            <Secao titulo="Outros contatos">
              <div className="flex flex-wrap gap-4">
                {negocio.instagram && /^@[a-zA-Z0-9._]+$/.test(negocio.instagram) ? (
                  <a
                    href={`https://www.instagram.com/${negocio.instagram.slice(1)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {negocio.instagram}
                  </a>
                ) : null}
                {negocio.linkExterno && /^https?:\/\//i.test(negocio.linkExterno) ? (
                  <a href={negocio.linkExterno} target="_blank" rel="noopener noreferrer">
                    Site
                  </a>
                ) : null}
              </div>
            </Secao>
          ) : null}
          {negocio.horario === null ? null : (
            <Secao titulo="Horário de atendimento">
              <p
                data-campo="horario"
                className="flex items-start gap-2 text-[15px] leading-6 whitespace-pre-line"
              >
                <Icone nome="schedule" className="mt-0.5 size-5 shrink-0 text-(--primary)" />
                <span className="min-w-0 break-words">{negocio.horario}</span>
              </p>
            </Secao>
          )}
          {negocio.servicos.length === 0 ? null : (
            <Secao titulo="Serviços">
              <ul data-lista="servicos" className="grid gap-2">
                {negocio.servicos.map((item) => (
                  <li
                    key={item.id}
                    data-servico={item.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-2xl bg-(--surface-lowest) px-4 py-3 ring-1 ring-(--outline-variant)"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <b className="break-words text-[15px] font-semibold">{item.titulo}</b>
                      {item.descricao === null ? null : (
                        <small className="break-words text-sm leading-5 text-(--on-surface-variant)">
                          {item.descricao}
                        </small>
                      )}
                    </div>
                    {item.precoCentavos === null ? null : (
                      <span
                        data-preco={item.precoCentavos}
                        className="shrink-0 text-[15px] font-semibold"
                      >
                        {precoEmReais(item.precoCentavos)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {negocio.servicos.some((item) => item.precoCentavos !== null) ? (
                <p className="text-[13px] text-(--on-surface-variant)">
                  Preços de referência. O valor final é combinado entre vocês.
                </p>
              ) : null}
            </Secao>
          )}
          <Secao titulo="Onde atende">
            <ul data-lista="onde-atende" className="flex flex-wrap gap-2">
              <li className="flex min-h-9 items-center gap-1.5 rounded-full bg-(--surface-lowest) px-3 text-sm ring-1 ring-(--outline-variant)">
                <Icone nome="location_on" className="size-4 text-(--primary)" />
                {negocio.cidade}
              </li>
              {negocio.bairros.map((bairro) => (
                <li
                  key={bairro}
                  data-bairro={bairro}
                  className="flex min-h-9 items-center gap-1.5 rounded-full bg-(--surface-lowest) px-3 text-sm ring-1 ring-(--outline-variant)"
                >
                  {bairro}
                </li>
              ))}
            </ul>
          </Secao>
          <NotasDaVizinhanca negocioId={negocio.id} podeEscrever={negocio.podePedir} />
          <Secao titulo={negocio.reivindicado ? "Pedir um serviço" : "Fale com o negócio"}>
            <p className="text-sm text-(--on-surface-variant)">
              {negocio.reivindicado
                ? "Descreva o que precisa. Valores e pagamento são combinados entre vocês."
                : "Esta ficha foi criada pela comunidade e ainda aguarda o responsável."}
            </p>
            <div className="flex flex-wrap gap-2">
              {/* A folha do pedido tem endereço próprio (`/app/pedidos/novo`) e o
                  negócio vai no `?destino=`. O link carrega a busca nativa, como o
                  "Vou me mudar para cá" do Você — sem cópia da folha nesta tela. */}
              {negocio.reivindicado ? (
                <a
                  href={`/app/pedidos/novo?destino=${encodeURIComponent(negocio.id)}`}
                  data-acao="pedir-orcamento"
                  aria-disabled={!negocio.podePedir}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-(--primary) px-4 text-sm font-semibold text-(--primary-foreground) aria-disabled:pointer-events-none aria-disabled:opacity-50"
                >
                  <Icone nome="request_quote" className="size-5" />
                  Pedir orçamento
                </a>
              ) : contatoDoNegocio(negocio.telefone) ? (
                <ContatoAcao
                  contato={contatoDoNegocio(negocio.telefone)}
                  telefone={negocio.telefone}
                />
              ) : (
                <p>Telefone de contato não informado.</p>
              )}
              <Botao
                tom="contornado"
                icone={salvo ? "bookmark" : "bookmark_border"}
                aria-pressed={salvo}
                disabled={salvando}
                onClick={() => void alternarSalvo()}
              >
                {salvo ? "Remover dos salvos" : "Salvar negócio"}
              </Botao>
              {negocio.reivindicado ? (
                <Botao tom="texto" onClick={() => void navegacao.irPara("pedidos")}>
                  Meus pedidos
                </Botao>
              ) : null}
            </div>
            {erroSalvo ? (
              <p role="alert">Não foi possível atualizar seus salvos. Tente novamente.</p>
            ) : null}
            {!negocio.reivindicado || negocio.podePedir ? null : (
              <p className="text-sm text-(--on-surface-variant)">
                Esta é a sua ficha. Os pedidos de serviço são enviados a outros negócios.
              </p>
            )}
          </Secao>
          {/* A ficha do próprio negócio não se relata: o banco recusa e a tela nem oferece. A ficha
              comunitária (sem dono) não tem `podePedir`, mas se relata como qualquer outra. */}
          {negocio.podePedir || !negocio.reivindicado ? (
            <RelatarNegocio negocioId={negocio.id} />
          ) : null}
          <Secao titulo="É seu negócio?">
            {envio === "enviado" ? (
              <p role="status">Recebemos sua solicitação. Nossa equipe vai analisá-la.</p>
            ) : formulario ? (
              <form onSubmit={(evento) => void enviarSolicitacao(evento)} className="grid gap-3">
                <label className="grid gap-1">
                  O que deseja fazer?
                  <select
                    value={tipo}
                    onChange={(evento) => setTipo(evento.target.value as "assumir" | "remover")}
                    className="min-h-11 rounded-xl border border-(--outline-variant) bg-(--surface-lowest) px-3"
                  >
                    <option value="assumir">Assumir a ficha</option>
                    <option value="remover">Pedir remoção</option>
                  </select>
                </label>
                <label className="grid gap-1">
                  Seu contato
                  <input
                    required
                    minLength={3}
                    maxLength={200}
                    value={contato}
                    onChange={(evento) => setContato(evento.target.value)}
                    className="min-h-11 rounded-xl border border-(--outline-variant) bg-(--surface-lowest) px-3"
                  />
                </label>
                <label className="grid gap-1">
                  Mensagem (opcional)
                  <textarea
                    maxLength={1000}
                    value={mensagem}
                    onChange={(evento) => setMensagem(evento.target.value)}
                    className="min-h-24 rounded-xl border border-(--outline-variant) bg-(--surface-lowest) p-3"
                  />
                </label>
                {envio === "erro" ? (
                  <p role="alert">
                    Não foi possível enviar. Informe um contato com pelo menos 3 caracteres e tente
                    novamente.
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Botao type="submit" disabled={envio === "enviando"}>
                    {envio === "enviando" ? "Enviando…" : "Enviar solicitação"}
                  </Botao>
                  <Botao type="button" tom="texto" onClick={() => setFormulario(false)}>
                    Cancelar
                  </Botao>
                </div>
              </form>
            ) : (
              <Botao tom="texto" onClick={() => setFormulario(true)}>
                Assumir ou remover
              </Botao>
            )}
          </Secao>
        </>
      )}
    </section>
  )
}

/** O contato principal já normalizado: WhatsApp para celular, discagem para fixo/0800. */
function ContatoAcao({
  contato,
  telefone,
}: {
  contato: ContatoDoNegocio | null
  telefone: string | null
}) {
  if (contato === null) return null
  const numero = formatarTelefone(telefone)
  return (
    <a
      href={contato.href}
      {...(contato.tipo === "whatsapp" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-(--primary) px-4 text-sm font-semibold text-(--primary-foreground)"
    >
      {contato.rotulo}
      {numero === null ? null : <small data-telefone={numero}>{numero}</small>}
    </a>
  )
}
