import { useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import {
  Botao,
  Folha,
  FolhaCabecalho,
  GrupoEscolha,
  Icon,
  LinhaEscolha,
  type NomeIcone,
} from "@/src/ds"
import { useVerificacaoDaConta } from "@/src/voce/consulta"
import {
  type AcaoDoNivelDois,
  type CaminhoDaConfirmacao,
  estadoParaConfirmar,
  passoQueFalta,
} from "@/src/voce/falta-um-passo"

const LINHAS: Readonly<
  Record<CaminhoDaConfirmacao, Readonly<{ icone: NomeIcone; titulo: string; descricao: string }>>
> = {
  email: {
    icone: "email",
    titulo: "E-mail funcional",
    descricao: "Um código nele libera na hora",
  },
  documento: {
    icone: "badge",
    titulo: "Documento",
    descricao: "A equipe confere e avisa você",
  },
  vinculo: {
    icone: "badge",
    titulo: "Confirmar vínculo",
    descricao: "Pelo CPF ou por um documento",
  },
}

/** O que falta para usar uma ação do nível 2, avisado antes, e os caminhos que já existem. */
export function FaltaUmPasso({
  acao,
  nivel,
  depois,
  fechar,
  cabecalho,
}: {
  acao: AcaoDoNivelDois
  nivel: 0 | 1
  /** endereço para continuar depois de confirmar */
  depois: string
  fechar?: () => void
  cabecalho: (titulo: string) => ReactNode
}) {
  const navegar = useNavigate()
  const documento = useVerificacaoDaConta().data?.documento
  const passo = passoQueFalta(acao, nivel, documento)
  const ir = (caminho: CaminhoDaConfirmacao) =>
    void navegar({
      href: "/voce?opcao=verificacao",
      state: () => estadoParaConfirmar(caminho, depois) as never,
    })
  return (
    <>
      {cabecalho(passo.titulo)}
      <div className="grid gap-4 px-6 pb-6">
        <p className="text-corpo text-muted-foreground">{passo.descricao}</p>
        <GrupoEscolha>
          {passo.caminhos.map((caminho) => (
            <LinhaEscolha key={caminho} {...LINHAS[caminho]} onClick={() => ir(caminho)} />
          ))}
        </GrupoEscolha>
        <p className="flex items-center gap-2 text-corpo-p text-muted-foreground">
          <Icon name="undo" className="text-primary" />
          Depois você continua de onde parou.
        </p>
        {fechar !== undefined && (
          <Botao variante="texto" cheio onClick={fechar}>
            Agora não
          </Botao>
        )}
      </div>
    </>
  )
}

export function FolhaFaltaUmPasso({
  aberta,
  onFechar,
  ...passo
}: {
  aberta: boolean
  onFechar: () => void
  acao: AcaoDoNivelDois
  nivel: 0 | 1
  depois: string
}) {
  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto">
        <FaltaUmPasso
          {...passo}
          fechar={onFechar}
          cabecalho={(titulo) => <FolhaCabecalho titulo={titulo} />}
        />
      </div>
    </Folha>
  )
}
