import { useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { buscarConversa, type DetalheDaConversa, type Mensagem } from "@/lib/dados/conversas"
import { enviarDenuncia } from "@/lib/dados/denuncias"
import { bloquear, desbloquear } from "@/lib/dados/voce"
import { iniciais } from "@/lib/texto"
import { concluirBloqueio } from "@/src/conversas/bloqueio"
import { useMeusBloqueios } from "@/src/conversas/consulta"
import { contexto } from "@/src/conversas/contexto"
import {
  ehAFolhaAberta,
  type FolhaDaDenuncia,
  falhaDaDenuncia,
  motivoDaDenuncia,
  NOTA_MAXIMA,
  ROTULO_DENUNCIAR_ULTIMA_MENSAGEM,
  TEXTO_DA_DENUNCIA_ENVIADA,
} from "@/src/conversas/denuncia"
import { historicoInicial, receberAnteriores, receberJanela } from "@/src/conversas/envio"
import { mensagemDaFalha } from "@/src/conversas/estado"
import { caminhoDoItem, itemDoAssunto } from "@/src/conversas/item"
import {
  Avatar,
  Botao,
  BotaoIcone,
  FotoDesapego,
  Icon,
  type ItemMenu,
  LinhaAjuste,
  Menu,
  type NomeIcone,
  useAvisos,
  useDisposicao,
  useRolagemGuardada,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { consumirLinhaPorSeta } from "@/src/navegacao/teclado"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { FolhaDenunciar } from "@/src/telas/FolhaDeDenuncia"
import { Compositor } from "./Compositor"
import { Mensagens } from "./Mensagens"

const ICONE_DO_ASSUNTO: Readonly<Record<string, NomeIcone>> = {
  listing: "sell",
  provider: "storefront",
  shared_group: "forum",
  event_question: "event",
}

type DenunciaAberta = Readonly<{
  folha: FolhaDaDenuncia
  mensagem: Mensagem
  enviando: boolean
  enviada: boolean
  erro: string | null
}>

/**
 * O assunto da conversa: o anúncio ou o negócio têm tela no app e viram link;
 * grupo e encontro ainda não têm rota e ficam só no texto. Sem a leitura (item
 * apagado, sem permissão ou sem conexão), mostra o rótulo do tipo, sem link.
 */
function AssuntoDaConversa({
  tipo,
  contextoId,
  assunto,
  aoAbrir,
}: {
  tipo: string
  contextoId: string
  assunto: DetalheDaConversa["assunto"]
  aoAbrir: (href: string) => void
}) {
  const item = itemDoAssunto(assunto)
  const origem = contexto(tipo)
  const href = caminhoDoItem(tipo, contextoId)
  const icone = ICONE_DO_ASSUNTO[tipo] ?? "chat"
  if (item === null) {
    return origem === null ? null : (
      <p className="px-4 text-corpo-p text-muted-foreground">{origem.titulo}</p>
    )
  }
  const descricao = item.preco ?? origem?.titulo ?? "Assunto da conversa"
  const capa =
    tipo === "listing" || tipo === "provider" || item.foto !== null ? (
      <span className="block size-16 flex-none overflow-hidden rounded-medio bg-muted">
        <FotoDesapego fotos={item.foto === null ? [] : [item.foto]} titulo={item.titulo} />
      </span>
    ) : undefined
  if (href === null) {
    return (
      <div className="mx-4 flex min-h-14 items-center gap-3 rounded-folha bg-card px-4 py-3">
        <Icon name={icone} className="text-primary" />
        <div className="min-w-0 flex-1">
          <b className="block text-corpo font-semibold wrap-break-word">{item.titulo}</b>
          <span className="block text-corpo-p text-muted-foreground">{descricao}</span>
        </div>
      </div>
    )
  }
  return (
    <div className="mx-4 overflow-hidden rounded-folha bg-card">
      <LinhaAjuste
        icone={icone}
        titulo={item.titulo}
        desc={descricao}
        onClick={() => aoAbrir(href)}
        direita={capa}
        className="min-w-0 flex-1"
      />
    </div>
  )
}

/**
 * A conversa aberta: nome público, assunto, mensagens, marcar como lida,
 * denúncia de mensagem ou pessoa e bloqueio. Bloqueio e envio recusado trocam o
 * compositor por um estado próprio com saída — o histórico continua legível.
 */
export function ConversaPainel({
  dados,
  voltar,
}: {
  dados: DetalheDaConversa
  voltar: () => void
}) {
  const conversa = dados.conversa
  const id = conversa.id
  const nome = conversa.nome
  const outroId = conversa.outroId
  const localizacao = useLocation()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const rolagem = useRolagemGuardada(`conversa:${id}`, localizacao.pathname, false)
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const navegar = useNavigate()
  const avisar = useAvisos()
  const titulo = useRef<HTMLHeadingElement>(null)
  const montado = useRef(true)
  const bloqueios = useMeusBloqueios()
  const guardaBloqueio = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "bloqueio", outroId)),
  ).current
  const guardaAnteriores = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "anteriores", id)),
  ).current
  const [bloqueadoLocal, setBloqueadoLocal] = useState<boolean | null>(null)
  const [agindoBloqueio, setAgindoBloqueio] = useState(false)
  const [historico, setHistorico] = useState(() => historicoInicial(dados))
  const [carregandoAnteriores, setCarregandoAnteriores] = useState(false)
  const [erroAnteriores, setErroAnteriores] = useState("")
  const [denuncia, setDenuncia] = useState<DenunciaAberta | null>(null)
  const [avisadas, setAvisadas] = useState<ReadonlySet<string>>(new Set())
  const folhaAberta = useRef<FolhaDaDenuncia | null>(null)
  const aberturaSeguinte = useRef(0)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  useEffect(() => {
    if (consumirLinhaPorSeta(id)) return
    titulo.current?.focus({ preventScroll: true })
  }, [id])

  // A janela nova do servidor entra sem apagar o que já foi carregado: quando a
  // janela de 50 desliza, nenhuma mensagem some e a leitura das antigas não salta.
  useEffect(() => {
    setHistorico((atual) => receberJanela(atual, dados))
  }, [dados])

  // A lista de bloqueios é a única fonte de "eu bloqueei": ela é minha, sob a
  // RLS, e o servidor continua sendo quem recusa a escrita. A escolha feita
  // nesta tela vale na hora; a lista confirma no próximo carregamento.
  const bloqueadoNaLista = bloqueios.data?.some((pessoa) => pessoa.id === outroId) ?? false
  const bloqueadoPorMim = bloqueadoLocal ?? bloqueadoNaLista

  const mensagens = historico.mensagens
  const temAnteriores = historico.anterior !== null

  const carregarAnteriores = () => {
    const cursor = historico.anterior
    if (cursor === null || guardaAnteriores.ocupado()) return
    setCarregandoAnteriores(true)
    setErroAnteriores("")
    void guardaAnteriores
      .executar(() => buscarConversa(id, { antes: cursor }))
      .then((resultado) => {
        if (!montado.current) return
        setCarregandoAnteriores(false)
        if (resultado.tipo === "enviado") {
          setHistorico((atual) => receberAnteriores(atual, resultado.valor))
        } else if (resultado.tipo === "falha") {
          setErroAnteriores(mensagemDaFalha(resultado.falha, "anteriores"))
        }
      })
  }

  const bloquearPessoa = () => {
    if (outroId === "" || guardaBloqueio.ocupado()) return
    setAgindoBloqueio(true)
    void guardaBloqueio
      .executar(() => bloquear(outroId))
      .then((resultado) => {
        concluirBloqueio({ resultado, acao: "bloquear", nome, cliente, escopo, avisar })
        if (!montado.current) return
        setAgindoBloqueio(false)
        if (resultado.tipo === "enviado") setBloqueadoLocal(true)
      })
  }

  const desbloquearPessoa = () => {
    if (outroId === "" || guardaBloqueio.ocupado()) return
    setAgindoBloqueio(true)
    void guardaBloqueio
      .executar(() => desbloquear(outroId))
      .then((resultado) => {
        concluirBloqueio({ resultado, acao: "desbloquear", nome, cliente, escopo, avisar })
        if (!montado.current) return
        setAgindoBloqueio(false)
        if (resultado.tipo === "enviado") setBloqueadoLocal(false)
      })
  }

  const abrirDenuncia = (mensagem: Mensagem) => {
    aberturaSeguinte.current += 1
    const folha: FolhaDaDenuncia = {
      mensagemId: mensagem.id,
      abertura: aberturaSeguinte.current,
    }
    folhaAberta.current = folha
    setDenuncia({ folha, mensagem, enviando: false, enviada: false, erro: null })
  }

  const fecharDenuncia = () => {
    folhaAberta.current = null
    setDenuncia(null)
  }

  const mudarDenuncia = (
    folha: FolhaDaDenuncia,
    mudanca: Partial<Pick<DenunciaAberta, "enviando" | "enviada" | "erro">>,
  ) => {
    setDenuncia((atual) =>
      atual !== null &&
      atual.folha.abertura === folha.abertura &&
      atual.folha.mensagemId === folha.mensagemId
        ? { ...atual, ...mudanca }
        : atual,
    )
  }

  const denunciar = (relato: { motivo: string; nota: string }) => {
    if (denuncia === null) return
    const alvo = denuncia.mensagem
    const folha = denuncia.folha
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(escopo, "denuncia-mensagem", id, alvo.id))
    if (guarda.ocupado()) return
    mudarDenuncia(folha, { enviando: true, erro: null })
    void guarda
      .executar(() =>
        enviarDenuncia({
          tipo: "message",
          alvo: alvo.id,
          motivo: motivoDaDenuncia(relato.motivo),
          explicacao: relato.nota,
        }),
      )
      .then((resultado) => {
        // O resultado só vale para a folha e a mensagem que ainda estão abertas;
        // se a pessoa fechou ou trocou de mensagem, o desfecho vira aviso.
        const naFolha = montado.current && ehAFolhaAberta(folhaAberta.current, folha)
        if (resultado.tipo === "enviado") {
          if (montado.current) setAvisadas((atuais) => new Set([...atuais, alvo.id]))
          if (naFolha) mudarDenuncia(folha, { enviando: false, enviada: true, erro: null })
          else avisar({ texto: TEXTO_DA_DENUNCIA_ENVIADA })
        } else if (resultado.tipo === "falha") {
          const falha = falhaDaDenuncia(resultado.falha)
          if (falha.tipo === "repetida" && montado.current) {
            setAvisadas((atuais) => new Set([...atuais, alvo.id]))
          }
          if (naFolha) {
            mudarDenuncia(folha, { enviando: false, enviada: false, erro: falha.texto })
          } else {
            avisar({ texto: falha.texto, tipo: "erro" })
          }
        }
      })
  }

  const ultimaRecebida = [...mensagens].reverse().find((mensagem) => !mensagem.minha) ?? null
  const itensDoMenu: ItemMenu[] = []
  if (ultimaRecebida !== null) {
    itensDoMenu.push({
      icone: "flag",
      rotulo: ROTULO_DENUNCIAR_ULTIMA_MENSAGEM,
      aoEscolher: () => abrirDenuncia(ultimaRecebida),
    })
  }
  if (!bloqueadoPorMim && outroId !== "") {
    itensDoMenu.push({
      icone: "block",
      rotulo: `Bloquear ${nome}`,
      aoEscolher: bloquearPessoa,
    })
  }

  const assunto = (
    <AssuntoDaConversa
      tipo={conversa.tipo}
      contextoId={conversa.contextoId}
      assunto={dados.assunto}
      aoAbrir={(href) => void navegar({ href })}
    />
  )

  const mensagensBloco = (
    <Mensagens
      mensagens={mensagens}
      temAnteriores={temAnteriores}
      carregandoAnteriores={carregandoAnteriores}
      erroAnteriores={erroAnteriores}
      aoCarregarAnteriores={carregarAnteriores}
      aoDenunciar={abrirDenuncia}
      avisadas={avisadas}
    />
  )

  const rodape = bloqueadoPorMim ? (
    <section
      aria-label="Conversa bloqueada"
      role="status"
      className="mx-4 grid gap-2 rounded-folha bg-card px-4 py-3"
    >
      <p className="text-corpo font-semibold">Você bloqueou {nome}</p>
      <p className="text-corpo-p text-muted-foreground">
        A conversa fica fechada nos dois sentidos e a pessoa não é avisada. O histórico continua
        visível para leitura.
      </p>
      <div className="flex flex-wrap gap-2">
        <Botao
          variante="tonal"
          icone="lock"
          carregando={agindoBloqueio}
          onClick={desbloquearPessoa}
        >
          Desbloquear
        </Botao>
        <Botao variante="texto" onClick={voltar}>
          Ver conversas
        </Botao>
      </div>
    </section>
  ) : (
    <Compositor conversaId={id} mensagens={mensagens} aoSair={voltar} />
  )

  return (
    <div
      className={cn(
        "min-w-0",
        emColuna ? "flex h-full min-h-0 flex-col overflow-y-auto pb-4" : "pb-6",
      )}
    >
      <header
        className={cn(
          "vidro sticky top-0 z-20 flex min-h-16 min-w-0 items-center gap-2 px-2 py-2",
          emColuna && "flex-none",
        )}
      >
        <BotaoIcone
          icone={emColuna ? "close" : "arrow_back"}
          rotulo={emColuna ? "Fechar a conversa" : "Voltar para as conversas"}
          onClick={voltar}
        />
        <Avatar iniciais={iniciais(nome)} nome={nome} />
        <h1
          ref={titulo}
          tabIndex={-1}
          className="disp min-w-0 flex-1 text-titulo-2 leading-7 wrap-break-word outline-hidden"
        >
          {nome}
        </h1>
        {itensDoMenu.length > 0 && (
          <Menu
            rotulo="Opções da conversa"
            avisado={ultimaRecebida !== null && avisadas.has(ultimaRecebida.id)}
            itens={itensDoMenu}
          />
        )}
      </header>

      <div className={cn("min-w-0", emColuna ? "flex min-h-0 flex-1 flex-col" : "grid gap-3")}>
        <div
          ref={rolagem.ref}
          {...(emColuna ? { "data-rolagem-conversa": "" } : {})}
          onScroll={rolagem.onScroll}
          className={cn(
            "grid min-w-0 content-start gap-3",
            emColuna && "min-h-24 flex-1 overflow-y-auto",
          )}
        >
          {assunto}
          {mensagensBloco}
        </div>
        <div className={cn(emColuna && "flex-none")}>{rodape}</div>
      </div>

      <FolhaDenunciar
        aberta={denuncia !== null}
        onFechar={fecharDenuncia}
        enviando={denuncia?.enviando ?? false}
        aoEnviar={denunciar}
        erro={denuncia?.erro ?? null}
        limiteDaNota={NOTA_MAXIMA}
        enviado={denuncia?.enviada ?? false}
      />
    </div>
  )
}
