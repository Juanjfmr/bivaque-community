import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import type { Negocio } from "@/lib/dados/negocios"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import {
  ArteNegocio,
  Botao,
  BotaoIcone,
  BotaoSalvar,
  CapaNegocio,
  Esqueleto,
  Estado,
  Etiqueta,
  Icon,
  Lado,
  type MidiaComDescricao,
  TEXTOS,
  useDisposicao,
  useRolagemGuardada,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { consumirLinhaPorSeta } from "@/src/navegacao/teclado"
import { descricao, segmento } from "@/src/negocios/busca"
import { useNegocio } from "@/src/negocios/consulta"
import { contatoSelecionado, contatosDaFicha, type SelecaoDeContato } from "@/src/negocios/contato"
import { descricaoDaFalha } from "@/src/negocios/falha"
import { ilustracaoDaCategoria, precoDoServico, telaDaFicha } from "@/src/negocios/ficha"
import { buscaDoRoteador, lerFiltrosDaLocalizacao } from "@/src/negocios/filtros"
import { ehIdDeNegocio } from "@/src/negocios/id"
import { veioDaLista } from "@/src/negocios/origem"
import { useAlternarSalvo } from "@/src/negocios/useSalvar"
import { useSessao } from "@/src/sessao/useSessao"
import { FalhaDeLeitura, SemConexao } from "./FalhaDeLeitura"
import { FolhaDeReivindicacao, FolhaDoRelato, FolhaDoWhatsApp, type TipoDePedido } from "./Folhas"
import { SecaoDeIndicacao } from "./Indicacao"
import { ListaDeNegocios } from "./Lista"

type FolhaAberta = "relato" | TipoDePedido | null

/** As seções de leitura da ficha: iguais na página comum e na prévia do dono. */
function BlocosDaFicha({ negocio }: { negocio: Negocio }) {
  const texto = descricao(negocio)
  const horario = negocio.horario === null ? "" : negocio.horario.trim()
  return (
    <>
      {texto !== null && texto.trim() !== "" && (
        <p className="text-corpo-g break-words whitespace-pre-line">{texto}</p>
      )}

      {negocio.servicos.length > 0 && (
        <section aria-label="O que faz">
          <h2 className="disp text-titulo-2">O que faz</h2>
          <ul className="mt-2 divide-y divide-linha rounded-folha bg-card">
            {negocio.servicos.map((servico) => (
              <li key={servico.id} className="px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <b className="min-w-0 text-corpo font-semibold wrap-break-word">
                    {servico.titulo}
                  </b>
                  <span className="num flex-none text-corpo-p text-muted-foreground">
                    {precoDoServico(servico.precoCentavos)}
                  </span>
                </div>
                {servico.descricao !== null && servico.descricao.trim() !== "" && (
                  <p className="mt-1 text-corpo-p text-muted-foreground wrap-break-word">
                    {servico.descricao}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(horario !== "" || negocio.bairros.length > 0) && (
        <section aria-label="Onde e quando" className="grid gap-3">
          <h2 className="disp text-titulo-2">Onde e quando</h2>
          {negocio.bairros.length > 0 && (
            <section
              aria-label="Bairros atendidos"
              className="flex items-start gap-3 rounded-folha bg-card p-4"
            >
              <Icon name="location_on" className="mt-0.5 text-titulo-3 text-primary" />
              <div className="min-w-0">
                <h3 className="text-corpo font-semibold">Bairros atendidos</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {negocio.bairros.map((bairro) => (
                    <Etiqueta key={bairro} tom="primaria">
                      {bairro}
                    </Etiqueta>
                  ))}
                </div>
              </div>
            </section>
          )}
          {horario !== "" && (
            <section
              aria-label="Horário de atendimento"
              className="flex items-start gap-3 rounded-folha bg-card p-4"
            >
              <Icon name="schedule" className="mt-0.5 text-titulo-3 text-primary" />
              <div className="min-w-0">
                <h3 className="text-corpo font-semibold">Horário de atendimento</h3>
                <p className="mt-1 text-corpo break-words whitespace-pre-line">{horario}</p>
              </div>
            </section>
          )}
        </section>
      )}
    </>
  )
}

export function PreviaDaFicha({
  negocio,
  estadoDoContato = "pronto",
  aoFalharImagem,
}: {
  negocio: Negocio
  /** A conta ainda não foi lida ou falhou: não vira "não informou telefone". */
  estadoDoContato?: "pronto" | "carregando" | "indisponivel"
  aoFalharImagem?: () => void
}) {
  const contatos = contatosDaFicha(negocio)
  const fotos: MidiaComDescricao[] =
    negocio.foto === null
      ? []
      : [
          {
            tipo: "foto",
            src: negocio.foto,
            largura: 4,
            altura: 3,
            descricao: negocio.fotoDescricao,
          },
        ]
  return (
    <div className="min-w-0">
      <div className="relative">
        <CapaNegocio
          nome={negocio.nome}
          fotos={fotos}
          altura={320}
          semFoto={<ArteNegocio ilustracao={ilustracaoDaCategoria(negocio.categoria)} />}
          {...(aoFalharImagem === undefined ? {} : { aoFalharImagem })}
        >
          <p className="mt-1 text-corpo opacity-90">
            {segmento(negocio)}
            {negocio.cidade === "" ? "" : ` · ${negocio.cidade}`}
          </p>
        </CapaNegocio>
      </div>

      <div className="mx-auto grid max-w-2xl gap-6 px-4 pt-6 pb-10">
        <BlocosDaFicha negocio={negocio} />

        <section aria-label="Falar com o negócio" className="grid gap-3">
          <h2 className="disp text-titulo-2">Falar com o negócio</h2>
          {contatos.length === 0 ? (
            <p className="text-corpo text-muted-foreground">
              {estadoDoContato === "carregando"
                ? "Carregando o contato..."
                : estadoDoContato === "indisponivel"
                  ? "Não foi possível mostrar o contato agora."
                  : "Este negócio ainda não informou telefone."}
            </p>
          ) : (
            contatos.map((contato) => (
              <div key={contato.telefone} className="grid gap-2 rounded-folha bg-card p-4">
                <span className="flex min-w-0 items-center gap-2 text-corpo font-semibold">
                  <Icon
                    name={contato.tipo === "whatsapp" ? "chat" : "smartphone"}
                    className="text-titulo-3 text-primary"
                  />
                  <span className="num min-w-0 wrap-break-word">{contato.visivel}</span>
                </span>
                <p className="text-corpo-p text-muted-foreground">
                  {contato.tipo === "whatsapp"
                    ? "As famílias podem chamar neste número pelo WhatsApp."
                    : "As famílias podem ligar para este número."}
                </p>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  )
}

function FichaDoNegocio({ negocio, voltar }: { negocio: Negocio; voltar: () => void }) {
  const alternarSalvo = useAlternarSalvo()
  const sessao = useSessao()
  const visitante = sessao.data?.estado === "visitante"
  const [folha, setFolha] = useState<FolhaAberta>(null)
  const [whatsapp, setWhatsapp] = useState<SelecaoDeContato | null>(null)
  const [aviso, setAviso] = useState("")
  const caixa = useRef<HTMLDivElement>(null)
  // Visitante sem conta nunca vê nem disca o contato: a ficha fica só com os dados públicos.
  const contatos = visitante ? [] : contatosDaFicha(negocio)
  const contatoWhatsapp = contatoSelecionado(negocio, whatsapp)
  const telefoneWhatsapp = contatoWhatsapp?.telefone ?? null
  const fotos: MidiaComDescricao[] =
    negocio.foto === null
      ? []
      : [
          {
            tipo: "foto",
            src: negocio.foto,
            largura: 4,
            altura: 3,
            descricao: negocio.fotoDescricao,
          },
        ]
  const podeRelatar = !(negocio.reivindicado && !negocio.podePedir)

  // O foco entra no título da ficha ao abrir; trocando pela seta, fica na linha da lista.
  useEffect(() => {
    if (typeof document === "undefined") return
    if (consumirLinhaPorSeta(negocio.id)) return
    const titulo = caixa.current?.querySelector<HTMLElement>("h1")
    if (titulo === null || titulo === undefined) return
    titulo.tabIndex = -1
    titulo.focus({ preventScroll: true })
  }, [negocio.id])

  // Se a ficha relida não trouxer mais o contato escolhido, a folha fecha.
  useEffect(() => {
    if (whatsapp !== null && telefoneWhatsapp === null) setWhatsapp(null)
  }, [whatsapp, telefoneWhatsapp])

  const copiarTelefone = async (valor: string) => {
    try {
      await navigator.clipboard.writeText(valor)
      setAviso("Telefone copiado.")
    } catch {
      setAviso(`Não foi possível copiar. O telefone é ${valor}.`)
    }
  }

  return (
    <div ref={caixa} className="min-w-0 [&_h1:focus-visible]:outline-none">
      <div className="relative">
        <CapaNegocio
          nome={negocio.nome}
          fotos={fotos}
          altura={320}
          semFoto={<ArteNegocio ilustracao={ilustracaoDaCategoria(negocio.categoria)} />}
        >
          <p className="mt-1 text-corpo opacity-90">
            {segmento(negocio)}
            {negocio.cidade === "" ? "" : ` · ${negocio.cidade}`}
          </p>
        </CapaNegocio>
        <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 p-2">
          <BotaoIcone
            variante="sobreFoto"
            icone="arrow_back"
            rotulo="Voltar para os negócios"
            onClick={voltar}
          />
          <BotaoSalvar
            salvo={negocio.salvo}
            aoAlternar={() => alternarSalvo(negocio.id, negocio.salvo)}
            className="bg-noite/65 text-noite-foreground"
          />
        </div>
      </div>

      <div className="mx-auto grid max-w-2xl gap-6 px-4 pt-6 pb-10">
        {aviso !== "" && (
          <p role="status" className="text-corpo text-foreground">
            {aviso}
          </p>
        )}

        <BlocosDaFicha negocio={negocio} />

        <SecaoDeIndicacao negocioId={negocio.id} negocioNome={negocio.nome} />

        <section aria-label="Falar com o negócio" className="grid gap-3">
          <h2 className="disp text-titulo-2">Falar com o negócio</h2>
          {contatos.length === 0 ? (
            <p className="text-corpo text-muted-foreground">
              {visitante
                ? "Entre na sua conta para ver o contato deste negócio."
                : "Este negócio ainda não informou telefone."}
            </p>
          ) : (
            contatos.map((contato) => (
              <div key={contato.telefone} className="grid gap-2 rounded-folha bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2 text-corpo font-semibold">
                    <Icon
                      name={contato.tipo === "whatsapp" ? "chat" : "smartphone"}
                      className="text-titulo-3 text-primary"
                    />
                    <span className="num min-w-0 wrap-break-word">{contato.visivel}</span>
                  </span>
                  <Botao
                    variante="texto"
                    tamanho="p"
                    icone="content_copy"
                    onClick={() => void copiarTelefone(contato.visivel)}
                  >
                    Copiar telefone
                  </Botao>
                </div>
                {contato.tipo === "whatsapp" ? (
                  <Botao
                    cheio
                    icone="chat"
                    onClick={() =>
                      setWhatsapp(
                        contato.telefone === negocio.telefone ? "principal" : "secundario",
                      )
                    }
                  >
                    {contato.rotulo}
                  </Botao>
                ) : (
                  <Botao
                    variante="tonal"
                    cheio
                    icone="smartphone"
                    onClick={() => window.location.assign(contato.href)}
                  >
                    {contato.rotulo}
                  </Botao>
                )}
              </div>
            ))
          )}
        </section>

        <section aria-label="Sobre este negócio" className="grid gap-2 border-t border-linha pt-4">
          {podeRelatar && (
            <Botao variante="tonal" cheio icone="edit" onClick={() => setFolha("relato")}>
              Corrigir informação
            </Botao>
          )}
          <Botao variante="tonal" cheio icone="storefront" onClick={() => setFolha("assumir")}>
            É meu negócio
          </Botao>
          <Botao variante="texto" cheio onClick={() => setFolha("remover")}>
            Pedir remoção
          </Botao>
          <p className="text-corpo-p text-muted-foreground">
            Assumir ou pedir remoção é um pedido para análise. A equipe confere antes de mudar
            qualquer coisa.
          </p>
        </section>
      </div>

      <FolhaDoWhatsApp
        aberta={telefoneWhatsapp !== null}
        onFechar={() => setWhatsapp(null)}
        nome={negocio.nome}
        telefone={telefoneWhatsapp}
      />
      {podeRelatar && (
        <FolhaDoRelato
          aberta={folha === "relato"}
          onFechar={() => setFolha(null)}
          negocioId={negocio.id}
          aoEnviar={() => {
            setFolha(null)
            setAviso("Correção enviada para análise.")
          }}
        />
      )}
      <FolhaDeReivindicacao
        aberta={folha === "assumir" || folha === "remover"}
        onFechar={() => setFolha(null)}
        negocioId={negocio.id}
        tipo={folha === "remover" ? "remover" : "assumir"}
        aoEnviar={() => {
          setFolha(null)
          setAviso("Pedido enviado para análise. A equipe fala com você pelo contato informado.")
        }}
      />
    </div>
  )
}

/** Ficha do negócio: no computador a lista fica ao lado; no celular é tela cheia com Voltar. */
export function Ficha() {
  const parametros = useParams({ strict: false }) as { id?: string }
  const id = typeof parametros.id === "string" ? parametros.id : ""
  const localizacao = useLocation()
  const navegar = useNavigate()
  const router = useRouter()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const filtros = lerFiltrosDaLocalizacao(localizacao)
  const rolagem = useRolagemGuardada(`negocio:${id}`, localizacao.pathname)
  const valido = ehIdDeNegocio(id)
  const consulta = useNegocio(id)
  const voltarDireto = () => {
    const caminho = caminhoComParametros("negocios")
    if (caminho !== null) {
      void navegar({ to: caminho, search: buscaDoRoteador(filtros), replace: true })
    }
  }
  const origemAtualizada =
    (localizacao.state as { origemAtualizada?: unknown } | undefined)?.origemAtualizada === true
  const voltar = () => {
    // Fechar/Esc voltam pelo histórico quando a ficha veio da lista e o filtro
    // não mudou (sem repetir a entrada); com filtro mudado ao lado, de Explorar,
    // da Busca ou link direto vão à lista de Negócios com os filtros atuais.
    if (!origemAtualizada && veioDaLista(localizacao.state)) {
      router.history.back()
      return
    }
    voltarDireto()
  }

  const tela = telaDaFicha({
    idValido: valido,
    data: consulta.data,
    isError: consulta.isError,
    error: consulta.error,
    fetchStatus: consulta.fetchStatus,
  })

  let conteudo = (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6">
      <Esqueleto variante="foto" className="mb-4" />
      <Esqueleto variante="titulo" className="mb-2" />
      <Esqueleto variante="texto" />
    </div>
  )

  if (tela.tipo === "id-invalido") {
    conteudo = (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Negócio indisponível"
        descricao="Este negócio não existe ou não está mais disponível."
        acao="Ver negócios"
        onAcao={voltar}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela.tipo === "indisponivel") {
    conteudo = (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Negócio indisponível"
        descricao="Este negócio não está disponível ou saiu do ar."
        acao="Ver negócios"
        onAcao={voltar}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela.tipo === "falha") {
    conteudo = (
      <FalhaDeLeitura
        erro={tela.erro}
        tentar={() => void consulta.refetch()}
        acao="ficha"
        tituloSemPermissao="Não foi possível abrir este negócio"
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela.tipo === "sem-conexao") {
    conteudo = <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
  } else if (tela.tipo === "ficha") {
    conteudo = <FichaDoNegocio key={tela.negocio.id} negocio={tela.negocio} voltar={voltar} />
  }

  return (
    <div className={cn(emColuna ? "flex h-full min-h-0 gap-6 px-6 pt-4 pb-6" : "-mx-4 min-w-0")}>
      {emColuna && (
        <aside aria-label="Lista de negócios" className="flex min-h-0 min-w-0 flex-none flex-col">
          <ListaDeNegocios aoLado aoFechar={voltar} />
        </aside>
      )}
      <Lado aberto className={cn("min-w-0", emColuna && "flex min-h-0 flex-1 flex-col")}>
        <div
          ref={rolagem.ref}
          onScroll={rolagem.onScroll}
          className={cn("min-w-0", emColuna && "min-h-0 flex-1 overflow-y-auto")}
        >
          {tela.tipo === "ficha" && tela.aviso !== null && (
            <div role="alert" className="mx-auto max-w-2xl px-4 pt-4">
              <p className="text-corpo-p text-fechado">
                Não foi possível atualizar o negócio. {descricaoDaFalha(tela.aviso)}
              </p>
              <Botao
                variante="texto"
                tamanho="p"
                icone="refresh"
                onClick={() => void consulta.refetch()}
              >
                {TEXTOS.acoes.tentarDeNovo}
              </Botao>
            </div>
          )}
          {conteudo}
        </div>
      </Lado>
    </div>
  )
}
