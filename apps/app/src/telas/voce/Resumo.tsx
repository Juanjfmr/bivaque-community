import { useNavigate } from "@tanstack/react-router"
import { type ReactNode, useEffect, useRef, useState } from "react"
import {
  Avatar,
  Botao,
  CartaoChave,
  Esqueleto,
  LinhaAjuste,
  Lista,
  useAvisos,
  useDisposicao,
} from "@/src/ds"
import {
  useAvatarDaConta,
  useBairroDaConta,
  usePerfilDaConta,
  useVerificacaoDaConta,
} from "@/src/voce/consulta"
import { mensagemDaFalha, telaDaLeitura } from "@/src/voce/falha"
import { dataPorExtenso, iniciaisDoNome } from "@/src/voce/formato"
import { ITEM_CONVERSAS, OPCOES_DE_VOCE } from "@/src/voce/opcoes"
import { useSairDaConta } from "@/src/voce/useSairDaConta"
import { type SituacaoDaVerificacao, situacaoDaVerificacao } from "@/src/voce/verificacao"
import { PerguntasSeguidas, Publicado, SalvosDoResumo } from "./BlocosDoResumo"
import { Capa } from "./Capa"
import { FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"
import { ParaVoceAgora } from "./ParaVoceAgora"

function Carregando() {
  return (
    <div
      className="mx-auto grid w-full max-w-2xl gap-4 px-4 pt-2"
      role="status"
      aria-label="Carregando"
    >
      <div className="flex items-center gap-4">
        <Esqueleto variante="titulo" className="size-18 rounded-pilula" />
        <div className="grid flex-1 gap-2">
          <Esqueleto variante="titulo" className="w-2/3" />
          <Esqueleto variante="texto" className="w-1/2" />
        </div>
      </div>
      <Esqueleto variante="cartao" />
    </div>
  )
}

/** O estado da conta em uma linha, ao lado do bairro. */
function resumoDaSituacao(situacao: SituacaoDaVerificacao): string {
  if (situacao.nivel === 2) return "Conta confirmada"
  if (situacao.nivel === 0) return situacao.titulo
  return situacao.acao === "aguardar" ? "Documento em análise" : "Primeiro acesso, com CPF"
}

function Secao({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="min-w-0 px-4 pt-6">
      <h2 id={id} className="disp text-titulo-3">
        {titulo}
      </h2>
      <div className="mt-3 min-w-0">{children}</div>
    </section>
  )
}

/* as opções do meio da lista da conta, na ordem em que aparecem */
const OPCOES_DA_CONTA = ["privacidade", "avisos", "conversas", "bloqueados", "forca-om", "ajuda"]
  .map((id) => [ITEM_CONVERSAS, ...OPCOES_DE_VOCE].find((opcao) => opcao.id === id))
  .filter((opcao) => opcao !== undefined)

/** O Você do celular: capa, quem é, o próximo passo e as listas da conta. */
function ResumoNoCelular({
  nome,
  foto,
  cidade,
  local,
  saida,
}: {
  nome: string
  foto: string | undefined
  cidade: string
  local: string
  saida: string | null
}) {
  const navegar = useNavigate()
  const avisar = useAvisos()
  const { sair, saindo } = useSairDaConta((texto) => avisar({ texto, tipo: "erro" }))
  const verificacao = useVerificacaoDaConta()
  const nivel = verificacao.data?.nivel
  const raiz = useRef<HTMLDivElement>(null)
  const [rolou, setRolou] = useState(false)

  /* o nome sobe para a barra quando a capa sai da tela */
  useEffect(() => {
    const caixa = raiz.current?.closest("main")
    if (caixa === null || caixa === undefined) return
    const aoRolar = () => setRolou(caixa.scrollTop > 220)
    aoRolar()
    caixa.addEventListener("scroll", aoRolar, { passive: true })
    return () => caixa.removeEventListener("scroll", aoRolar)
  }, [])

  const situacao =
    verificacao.data !== undefined && nivel !== undefined
      ? situacaoDaVerificacao(nivel, verificacao.data.documento)
      : null
  const semNivel = verificacao.isError || (verificacao.data !== undefined && nivel === undefined)
  const recusado = verificacao.data?.documento === "needs_replacement"
  const linha = [
    ...(local === "" ? [] : [local]),
    ...(situacao === null ? [] : [resumoDaSituacao(situacao)]),
  ].join(". ")
  const ir = (href: string) => () => void navegar({ href })

  return (
    <div ref={raiz} className="-mt-6 min-w-0 pb-6">
      <div
        aria-hidden="true"
        className="sticky top-0 z-20 flex min-h-16 items-center gap-2 bg-background px-4 [@media(max-height:40rem)]:static"
      >
        {rolou && nome !== "" && (
          <Avatar
            {...(foto === undefined ? {} : { foto })}
            iniciais={iniciaisDoNome(nome)}
            tamanho="p"
          />
        )}
        <p className="disp min-w-0 text-titulo-3 wrap-break-word">
          {rolou && nome !== "" ? nome : "Você"}
        </p>
      </div>
      <Capa
        nome={nome}
        semNome="Você"
        foto={foto}
        confirmada={situacao?.nivel === 2}
        linha={linha}
      />
      <div className="px-4">
        {saida !== null && (
          <p className="mt-1 text-corpo-p text-muted-foreground wrap-break-word">{saida}</p>
        )}
        {semNivel ? (
          <div role="alert" className="mt-3 grid justify-items-start gap-1">
            <p className="text-corpo-p text-fechado">
              {verificacao.isError
                ? mensagemDaFalha(verificacao.error, "verificacao")
                : "Não foi possível conferir sua verificação. Tente de novo."}
            </p>
            <Botao variante="texto" tamanho="p" onClick={() => void verificacao.refetch()}>
              Tentar de novo
            </Botao>
          </div>
        ) : (
          situacao !== null &&
          situacao.acao !== "nenhuma" && (
            <div className="mt-4 grid justify-items-start gap-3">
              {recusado && <p className="text-corpo wrap-break-word">{situacao.texto}</p>}
              <Botao
                {...(situacao.acao === "aguardar" ? {} : { icone: "verified" as const })}
                variante={situacao.acao === "aguardar" ? "tonal" : "principal"}
                onClick={ir("/voce?opcao=verificacao")}
              >
                {situacao.acao === "aguardar"
                  ? "Ver como está"
                  : recusado
                    ? "Enviar outro documento"
                    : "Confirmar que sou militar"}
              </Botao>
            </div>
          )
        )}
      </div>

      <ParaVoceAgora className="px-4 pt-6" />
      <Publicado className="px-4 pt-6" />
      <SalvosDoResumo className="px-4 pt-6" />
      <PerguntasSeguidas className="px-4 pt-6" />

      <Secao id="titulo-familia" titulo="Sua família e seu trabalho">
        <CartaoChave
          titulo="Chave Familiar"
          texto="Convide alguém da sua família para entrar com a sua verificação."
          acao="Convidar familiar"
          onAcao={ir("/voce?opcao=familia")}
        />
        <Lista variante="linhas" className="mx-0 mt-3">
          <LinhaAjuste
            icone="storefront"
            titulo="Alguém em casa tem um negócio?"
            desc="Cuide da página dele e receba clientes da comunidade."
            onClick={ir("/meu-negocio")}
          />
          <LinhaAjuste
            icone="local_shipping"
            titulo="Vai mudar de cidade?"
            desc="Informe o mês e o app organiza a chegada semana a semana."
            onClick={ir("/mudanca")}
          />
        </Lista>
      </Secao>

      <Secao id="titulo-conta" titulo="Conta e privacidade">
        <Lista variante="linhas" className="mx-0">
          <LinhaAjuste
            icone="manage_accounts"
            titulo="Editar perfil"
            {...(nome === "" ? {} : { desc: [nome, local].filter((p) => p !== "").join(", ") })}
            onClick={ir("/voce?opcao=editar")}
          />
          {OPCOES_DA_CONTA.map((opcao) => (
            <LinhaAjuste
              key={opcao.id}
              icone={opcao.icone}
              titulo={opcao.titulo}
              onClick={ir(opcao.href)}
            />
          ))}
          <LinhaAjuste
            icone="docs"
            titulo="Documentos"
            desc="Privacidade, termos de uso e código de conduta"
            onClick={ir("/voce?opcao=conta")}
          />
          <LinhaAjuste icone="logout" titulo={saindo ? "Saindo" : "Sair da conta"} onClick={sair} />
          <LinhaAjuste
            icone="delete_forever"
            titulo="Excluir conta"
            variante="perigo"
            onClick={ir("/apagar-conta")}
          />
        </Lista>
      </Secao>

      <Secao id="titulo-ajustes" titulo="Ajustes">
        <Lista variante="linhas" className="mx-0">
          <LinhaAjuste
            icone="location_on"
            titulo="Cidade"
            {...(cidade === "" ? {} : { desc: cidade })}
            onClick={ir("/voce?opcao=cidade")}
          />
        </Lista>
      </Secao>
    </div>
  )
}

/** O estado da verificação e o próximo passo real; sem número ou selo inventado. */
function BlocoDeVerificacao() {
  const verificacao = useVerificacaoDaConta()
  const navegar = useNavigate()
  const nivel = verificacao.data?.nivel
  const situacao =
    verificacao.data !== undefined && nivel !== undefined
      ? situacaoDaVerificacao(nivel, verificacao.data.documento)
      : null
  const semNivel = verificacao.data !== undefined && nivel === undefined

  return (
    <section aria-labelledby="titulo-verificacao" className="grid gap-2 rounded-folha bg-card p-4">
      <h2 id="titulo-verificacao" className="disp text-titulo-3">
        Verificação
      </h2>
      {verificacao.isError ? (
        <div role="alert" className="grid gap-2">
          <p className="text-corpo-p text-fechado">
            {mensagemDaFalha(verificacao.error, "verificacao")}
          </p>
          <Botao
            variante="texto"
            tamanho="p"
            className="self-start"
            onClick={() => void verificacao.refetch()}
          >
            Tentar de novo
          </Botao>
        </div>
      ) : semNivel ? (
        <div role="alert" className="grid gap-2">
          <p className="text-corpo-p text-fechado">
            Não foi possível conferir sua verificação. Tente de novo.
          </p>
          <Botao
            variante="texto"
            tamanho="p"
            className="self-start"
            onClick={() => void verificacao.refetch()}
          >
            Tentar de novo
          </Botao>
        </div>
      ) : situacao === null ? (
        <Esqueleto variante="texto" />
      ) : (
        <>
          <p className="text-corpo font-semibold wrap-break-word">{situacao.titulo}</p>
          <p className="text-corpo text-muted-foreground wrap-break-word">{situacao.texto}</p>
          {situacao.proximoPasso !== null && (
            <>
              <p className="text-corpo wrap-break-word">{situacao.proximoPasso}</p>
              {situacao.nivel === 1 && (
                <Botao
                  variante="tonal"
                  className="mt-1 self-start"
                  onClick={() => void navegar({ href: "/voce?opcao=verificacao" })}
                >
                  {situacao.acao === "aguardar" ? "Ver como está" : "Confirmar que sou militar"}
                </Botao>
              )}
              {situacao.acao === "cpf" && (
                <Botao
                  variante="tonal"
                  className="mt-1 self-start"
                  onClick={() => void navegar({ href: "/voce?opcao=verificacao" })}
                >
                  Confirmar vínculo
                </Botao>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}

/** A raiz do Você (`/voce`); no computador as opções ficam no menu ao lado. */
export function Resumo() {
  const disposicao = useDisposicao()
  const umaColuna = disposicao.umaColuna
  const consulta = usePerfilDaConta()
  const avatar = useAvatarDaConta()
  const bairro = useBairroDaConta()
  const navegar = useNavigate()
  const tela = telaDaLeitura(consulta)

  if (tela === "carregando") return <Carregando />
  if (tela === "sem-permissao") {
    return (
      <SemPermissaoDaSecao
        titulo="Não foi possível abrir o seu perfil"
        erro={consulta.error}
        acao="perfil"
      />
    )
  }
  if (tela === "sem-conexao") {
    return <SemConexaoDaSecao tentar={() => void consulta.refetch()} />
  }
  if (tela === "erro" || tela === "indisponivel" || consulta.data === undefined) {
    return (
      <FalhaDaSecao
        titulo="Não carregou seu perfil"
        erro={consulta.error}
        acao="perfil"
        tentar={() => void consulta.refetch()}
      />
    )
  }

  const perfil = consulta.data.perfil
  const nome = perfil.nome
  const foto = avatar.data?.url ?? undefined
  const iniciais = iniciaisDoNome(nome)
  const cidade = perfil.cidade.nome.trim()
  const bairroDaConta = bairro.data?.bairro ?? null
  const local = [bairroDaConta, cidade]
    .filter((parte): parte is string => parte !== null && parte !== "")
    .join(", ")
  const prazoDaSaida = perfil.outbound !== null ? dataPorExtenso(perfil.outbound.endsAt) : null

  if (umaColuna) {
    return (
      <ResumoNoCelular
        nome={nome}
        foto={foto}
        cidade={cidade}
        local={local}
        saida={
          perfil.outbound === null
            ? null
            : `Saída de ${perfil.outbound.nome}${prazoDaSaida === null ? "" : ` até ${prazoDaSaida}`}.`
        }
      />
    )
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pt-2 pb-4">
      <header className="flex flex-wrap items-center gap-4">
        <Avatar
          {...(foto === undefined ? {} : { foto })}
          iniciais={iniciais}
          tamanho="g"
          nome={nome}
        />
        <div className="min-w-0 flex-[1_1_10rem]">
          <h1 className="disp text-titulo-1 wrap-break-word">{nome === "" ? "Você" : nome}</h1>
          {local !== "" && (
            <p className="mt-1 text-corpo text-muted-foreground wrap-break-word">{local}</p>
          )}
          {perfil.outbound !== null && (
            <p className="mt-1 text-corpo-p text-muted-foreground wrap-break-word">
              Saída de {perfil.outbound.nome}
              {prazoDaSaida === null ? "" : ` até ${prazoDaSaida}`}.
            </p>
          )}
        </div>
        <Botao
          icone="edit"
          variante="tonal"
          onClick={() => void navegar({ href: "/voce?opcao=editar" })}
        >
          Editar perfil
        </Botao>
      </header>

      <BlocoDeVerificacao />

      <ParaVoceAgora />
      <Publicado />
      <SalvosDoResumo />
      <PerguntasSeguidas />

      <section aria-labelledby="titulo-atalhos" className="grid gap-2">
        <h2 id="titulo-atalhos" className="disp text-titulo-3">
          Atalhos
        </h2>
        <Lista variante="linhas" className="mx-0">
          <LinhaAjuste
            icone="list"
            titulo="Minhas contribuições"
            desc="Perguntas, desapegos e sugestões de negócio"
            onClick={() => void navegar({ href: "/voce?opcao=contribuicoes" })}
          />
          <LinhaAjuste
            icone="bookmark"
            titulo="Salvos"
            desc="Perguntas, desapegos e negócios que você guardou"
            onClick={() => void navegar({ href: "/salvos" })}
          />
        </Lista>
      </section>
    </div>
  )
}
