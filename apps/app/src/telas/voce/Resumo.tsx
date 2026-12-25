import { useNavigate } from "@tanstack/react-router"
import { Avatar, Botao, CenaRua, Esqueleto, LinhaAjuste, Lista, useDisposicao } from "@/src/ds"
import {
  useAvatarDaConta,
  useBairroDaConta,
  usePerfilDaConta,
  useVerificacaoDaConta,
} from "@/src/voce/consulta"
import { mensagemDaFalha, telaDaLeitura } from "@/src/voce/falha"
import { dataPorExtenso, iniciaisDoNome } from "@/src/voce/formato"
import { situacaoDaVerificacao } from "@/src/voce/verificacao"
import { FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"
import { MenuDeVoce } from "./MenuDeVoce"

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

/** A raiz do Você (`/voce`): perfil, verificação e as opções da conta. */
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

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pt-2 pb-4">
      {umaColuna && <CenaRua viva={false} className="-mx-4 -mt-8 -mb-2 h-36" />}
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

      <section aria-labelledby="titulo-indicaria" className="grid justify-items-start gap-2">
        <h2 id="titulo-indicaria" className="disp text-titulo-3">
          Quem você indicaria?
        </h2>
        <p className="text-corpo text-muted-foreground">
          Um nome de confiança ajuda quem acabou de chegar.
        </p>
        <Botao icone="storefront" onClick={() => void navegar({ href: "/negocios/sugerir" })}>
          Indicar um negócio
        </Botao>
      </section>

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
          <LinhaAjuste
            icone="manage_accounts"
            titulo="Editar perfil e foto"
            onClick={() => void navegar({ href: "/voce?opcao=editar" })}
          />
        </Lista>
      </section>

      {umaColuna && (
        <section aria-labelledby="titulo-opcoes" className="grid gap-2">
          <h2 id="titulo-opcoes" className="disp text-titulo-3">
            Opções
          </h2>
          <MenuDeVoce />
        </section>
      )}
    </div>
  )
}
