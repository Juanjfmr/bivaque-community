import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import type { ChamadoDeAjuda } from "@/lib/dados/ajuda"
import { chaveDosChamados, juntarChamados, useMeusChamados } from "@/src/ajuda/consulta"
import { PERGUNTAS_DE_AJUDA, rotuloDoAssuntoDeAjuda } from "@/src/ajuda/conteudo"
import {
  armazenamentoDeAjuda,
  lerRascunhoDeAjuda,
  limparMemoriaDeAjuda,
  limparRascunhosDeAjudaOrfaos,
} from "@/src/ajuda/rascunho"
import { Acordeao, Botao, Esqueleto, Etiqueta, type ItemDoAcordeao, useDisposicao } from "@/src/ds"
import { estaDigitando, estaOcupado } from "@/src/navegacao/atalhos"
import { escopoDaConta } from "@/src/sessao/cache"
import { useSessao } from "@/src/sessao/useSessao"
import { telaDaLeitura } from "@/src/voce/falha"
import { dataPorExtenso } from "@/src/voce/formato"
import { FolhaFalar } from "../ajuda/FolhaFalar"
import {
  AvisoDeReleitura,
  FalhaDaSecao,
  SemConexaoDaSecao,
  SemPermissaoDaSecao,
} from "../voce/Estados"
import { TituloDaOpcao } from "./TituloDaOpcao"

function VerMais({
  temMais,
  carregando,
  erro,
  buscar,
}: {
  temMais: boolean
  carregando: boolean
  erro: boolean
  buscar: () => void
}) {
  if (erro) {
    return (
      <div role="alert" className="grid gap-1">
        <p className="text-corpo-p text-fechado">Não foi possível carregar mais. Tente de novo.</p>
        <Botao
          variante="texto"
          cheio
          carregando={carregando}
          textoCarregando="Carregando"
          onClick={buscar}
        >
          Tentar de novo
        </Botao>
      </div>
    )
  }
  if (!temMais) return null
  return (
    <Botao
      variante="texto"
      cheio
      carregando={carregando}
      textoCarregando="Carregando"
      onClick={buscar}
    >
      Ver mais
    </Botao>
  )
}

function Chamado({ chamado }: { chamado: ChamadoDeAjuda }) {
  const enviadoEm = dataPorExtenso(chamado.criadoEm)
  const respondidoEm = chamado.respondidoEm === null ? null : dataPorExtenso(chamado.respondidoEm)
  const respondido = chamado.situacao === "respondido"
  return (
    <li className="grid gap-2 rounded-folha bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <b className="min-w-0 text-corpo font-semibold wrap-break-word">
          {rotuloDoAssuntoDeAjuda(chamado.assunto)}
        </b>
        <Etiqueta tom={respondido ? "sucesso" : "primaria"}>
          {respondido ? "Respondido" : "Em andamento"}
        </Etiqueta>
      </div>
      {enviadoEm !== null && (
        <p className="text-corpo-p text-muted-foreground">Enviado em {enviadoEm}</p>
      )}
      <p className="text-corpo whitespace-pre-wrap wrap-break-word">{chamado.texto}</p>
      {respondido && chamado.resposta !== null && chamado.resposta !== "" && (
        <div className="mt-1 grid gap-1 rounded-medio bg-muted p-3">
          <p className="text-corpo-p font-semibold">
            Resposta{respondidoEm === null ? "" : ` em ${respondidoEm}`}
          </p>
          <p className="text-corpo whitespace-pre-wrap wrap-break-word">{chamado.resposta}</p>
        </div>
      )}
    </li>
  )
}

/** "Suas mensagens": só com conta; carrega, pagina, mostra vazio e erro com tentativa. */
function SuasMensagens() {
  const consulta = useMeusChamados()
  const tela = telaDaLeitura(consulta)
  const itens = consulta.data === undefined ? [] : juntarChamados(consulta.data.pages)
  return (
    <section aria-labelledby="titulo-suas-mensagens" className="grid gap-2">
      <h2 id="titulo-suas-mensagens" className="disp text-titulo-3">
        Suas mensagens
      </h2>
      {tela === "carregando" && (
        <div className="grid gap-2" role="status" aria-label="Carregando suas mensagens">
          <Esqueleto variante="cartao" />
          <Esqueleto variante="cartao" />
        </div>
      )}
      {tela === "sem-permissao" && (
        <SemPermissaoDaSecao
          titulo="Não foi possível carregar suas mensagens"
          erro={consulta.error}
          acao="ajuda"
        />
      )}
      {tela === "sem-conexao" && <SemConexaoDaSecao tentar={() => void consulta.refetch()} />}
      {(tela === "erro" || tela === "indisponivel") && (
        <FalhaDaSecao
          titulo="Suas mensagens não carregaram"
          erro={consulta.error}
          acao="ajuda"
          tentar={() => void consulta.refetch()}
        />
      )}
      {tela === "dados" && (
        <>
          {consulta.isError && (
            <AvisoDeReleitura
              texto="Não foi possível reler suas mensagens."
              tentar={() => void consulta.refetch()}
            />
          )}
          {itens.length === 0 ? (
            <div className="rounded-folha bg-card px-4 py-6 text-center">
              <p className="text-corpo text-muted-foreground">
                Você ainda não pediu ajuda pelo app. Quando precisar, use Falar com a gente.
              </p>
            </div>
          ) : (
            <ul className="grid gap-3">
              {itens.map((chamado) => (
                <Chamado key={chamado.id} chamado={chamado} />
              ))}
            </ul>
          )}
          <VerMais
            temMais={consulta.hasNextPage}
            carregando={consulta.isFetchingNextPage}
            erro={consulta.isFetchNextPageError}
            buscar={() => void consulta.fetchNextPage()}
          />
        </>
      )}
    </section>
  )
}

const PERGUNTAS: readonly ItemDoAcordeao[] = PERGUNTAS_DE_AJUDA.map((item, indice) => ({
  id: `ajuda-pergunta-${indice}`,
  titulo: item.pergunta,
  conteudo: item.resposta,
}))

/** Ajuda (`/voce?opcao=ajuda`): perguntas prontas, falar com a gente e as próprias mensagens. */
export function Ajuda() {
  const escopo = escopoDaConta()
  const sessao = useSessao()
  const cliente = useQueryClient()
  const navegar = useNavigate()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const [folhaAberta, setFolhaAberta] = useState(false)
  const [, setRevisaoDoRascunho] = useState(0)
  const folhaAbertaRef = useRef(false)
  folhaAbertaRef.current = folhaAberta
  const comConta =
    sessao.data !== undefined &&
    (sessao.data.estado === "conta" || sessao.data.estado === "entrada")
  const contaCompleta = sessao.data?.estado === "conta"
  const armazenamento = armazenamentoDeAjuda(comConta)
  const continuar = lerRascunhoDeAjuda(escopo, armazenamento).texto.trim() !== ""

  useEffect(() => {
    if (sessao.data === undefined) return
    if (comConta) {
      limparMemoriaDeAjuda()
      limparRascunhosDeAjudaOrfaos(escopo)
    } else {
      limparRascunhosDeAjudaOrfaos(null)
    }
  }, [sessao.data, comConta, escopo])

  // Em coluna única o Esc volta ao Você; em colunas quem fecha é a casca do
  // Você, e com a folha aberta o Esc é da folha. Visitante e entrada incompleta
  // não saem da Ajuda por atalho.
  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape" || evento.defaultPrevented) return
      if (!contaCompleta || emColuna || folhaAbertaRef.current) return
      if (estaOcupado(document) || estaDigitando(evento.target)) return
      void navegar({ href: "/voce" })
    }
    window.addEventListener("keydown", aoTeclar)
    return () => window.removeEventListener("keydown", aoTeclar)
  }, [navegar, contaCompleta, emColuna])

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pt-2 pb-4">
      <header className="grid gap-1">
        <TituloDaOpcao>Ajuda</TituloDaOpcao>
        <p className="text-corpo text-muted-foreground">
          Toque na sua dúvida, ou fale com a gente.
        </p>
      </header>

      <Acordeao itens={PERGUNTAS} />

      <section
        aria-label="Falar com a gente"
        className="grid gap-2 rounded-folha bg-secondary p-4 text-secondary-foreground"
      >
        <h2 className="text-subtitulo font-semibold">Não achou sua resposta?</h2>
        <p className="text-corpo-p">Conte o que aconteceu com as suas palavras.</p>
        <Botao
          icone="chat"
          className="mt-1 justify-self-start"
          onClick={() => setFolhaAberta(true)}
        >
          {continuar ? "Continuar a mensagem" : "Falar com a gente"}
        </Botao>
      </section>

      {comConta && <SuasMensagens />}

      {sessao.data?.estado === "visitante" && (
        <Botao
          variante="texto"
          className="justify-self-center"
          onClick={() => void navegar({ href: "/entrar" })}
        >
          Entrar
        </Botao>
      )}

      <FolhaFalar
        aberta={folhaAberta}
        onFechar={() => setFolhaAberta(false)}
        onEnviado={(resultado) => {
          setRevisaoDoRascunho((atual) => atual + 1)
          if (resultado.tipo === "conta") {
            void cliente.invalidateQueries({ queryKey: chaveDosChamados(escopo) })
          }
        }}
      />
    </div>
  )
}
