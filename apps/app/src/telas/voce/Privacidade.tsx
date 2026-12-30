import { useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { FORCAS_ARMADAS } from "@/lib/voce/afiliacao"
import { Botao, Esqueleto, Icon, type NomeIcone } from "@/src/ds"
import { useAfilicaoDaConta, usePerfilDaConta, useVerificacaoDaConta } from "@/src/voce/consulta"
import { telaDaLeitura } from "@/src/voce/falha"
import { AvisoDeReleitura, FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"
import { TituloDaOpcao } from "./TituloDaOpcao"

function Linha({
  icone,
  titulo,
  children,
}: {
  icone: NomeIcone
  titulo: string
  children: ReactNode
}) {
  return (
    <li className="flex items-start gap-3 py-3">
      <Icon name={icone} className="mt-0.5 flex-none text-primary" />
      <div className="min-w-0">
        <b className="block text-corpo font-semibold">{titulo}</b>
        <span className="block text-corpo-p text-muted-foreground wrap-break-word">{children}</span>
      </div>
    </li>
  )
}

/** Força e unidade só aparecem aqui se o dono ligou a chave de cada uma. */
function ForcaEUnidade() {
  const consulta = useAfilicaoDaConta()
  if (consulta.data === undefined) {
    if (!consulta.isError && consulta.fetchStatus !== "paused") {
      return (
        <li className="py-3">
          <Esqueleto variante="linha" />
        </li>
      )
    }
    return (
      <li>
        <AvisoDeReleitura
          texto="Não foi possível conferir a Força e a unidade."
          tentar={() => void consulta.refetch()}
          className="py-3"
        />
      </li>
    )
  }
  const { armedForce, armedForceVisible, om, omVisible } = consulta.data
  const forca = FORCAS_ARMADAS.find((item) => item.id === armedForce)?.rotulo
  const visiveis = [
    ...(armedForceVisible && forca !== undefined ? [forca] : []),
    ...(omVisible && om !== null && om !== "" ? [om] : []),
  ]
  return (
    <Linha icone="badge" titulo="Força e unidade">
      {visiveis.length === 0
        ? "Não aparecem para ninguém. Você liga cada uma em Força e unidade, se quiser."
        : `${visiveis.join(", ")}. Só no seu perfil, para membros da sua cidade com a conta confirmada.`}
    </Linha>
  )
}

/** O que as outras famílias veem (`/voce?opcao=privacidade`): só o que o servidor devolve a elas. */
export function Privacidade() {
  const navegar = useNavigate()
  const consulta = usePerfilDaConta()
  const verificacao = useVerificacaoDaConta()
  const tela = telaDaLeitura(consulta)

  if (tela === "carregando") {
    return (
      <div
        className="mx-auto grid w-full max-w-2xl gap-3 px-4 pt-2"
        role="status"
        aria-label="Carregando"
      >
        <Esqueleto variante="titulo" />
        <Esqueleto variante="cartao" />
      </div>
    )
  }
  if (tela === "sem-permissao") {
    return (
      <SemPermissaoDaSecao
        titulo="Não foi possível abrir o seu perfil"
        erro={consulta.error}
        acao="perfil"
      />
    )
  }
  if (tela === "sem-conexao") return <SemConexaoDaSecao tentar={() => void consulta.refetch()} />
  if (tela !== "dados" || consulta.data === undefined) {
    return (
      <FalhaDaSecao
        titulo="Não carregou o seu perfil"
        erro={consulta.error}
        acao="perfil"
        tentar={() => void consulta.refetch()}
      />
    )
  }

  const perfil = consulta.data.perfil
  const cidade = perfil.cidade.nome.trim()
  const bio = (perfil.bio ?? "").trim()
  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-4 px-4 pt-2 pb-4">
      <TituloDaOpcao>O que as outras famílias veem</TituloDaOpcao>

      <section
        aria-label="Seu perfil para as outras famílias"
        className="flex items-start gap-3 rounded-folha bg-card p-4"
      >
        <Icon name="visibility" className="mt-0.5 flex-none text-primary" />
        <div className="min-w-0">
          <strong className="block text-corpo wrap-break-word">{perfil.nome}</strong>
          {cidade !== "" && <p className="text-corpo-p text-muted-foreground">{cidade}</p>}
          <p className="mt-1 text-corpo-p whitespace-pre-line wrap-break-word">
            {bio === "" ? "Sem apresentação" : bio}
          </p>
        </div>
      </section>

      <ul className="divide-y divide-linha rounded-folha bg-card px-4">
        <Linha icone="forum" titulo="O que você publica">
          Perguntas, respostas e desapegos saem com o seu nome. No desapego aparece também o local
          de retirada que você escreveu.
        </Linha>
        <Linha icone="handshake" titulo="Suas indicações">
          Saem sem o seu nome. Em cada uma, você decide se quer mostrar seu bairro.
        </Linha>
        {verificacao.data?.nivel === 2 && (
          <Linha icone="verified" titulo="Conta confirmada">
            Só quem também tem a conta confirmada vê.
          </Linha>
        )}
        <ForcaEUnidade />
      </ul>

      <p className="text-corpo">
        Seu bairro, sua foto, seus salvos, rascunhos, a Chave Familiar e a forma como você entrou
        ficam fora do perfil que as outras famílias abrem. Ninguém vê o seu CPF.
      </p>
      <div className="flex flex-wrap gap-2">
        <Botao onClick={() => void navegar({ href: "/voce?opcao=editar" })}>Editar perfil</Botao>
        <Botao variante="tonal" onClick={() => void navegar({ href: "/voce?opcao=forca-om" })}>
          Força e unidade
        </Botao>
      </div>
    </div>
  )
}
