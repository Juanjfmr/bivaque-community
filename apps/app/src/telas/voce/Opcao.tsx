import { useNavigate } from "@tanstack/react-router"
import type { ComponentType } from "react"
import { Estado } from "@/src/ds"
import type { SecaoDoVoce } from "@/src/voce/opcoes"
import { Conta } from "./Conta"
import { Contribuicoes } from "./Contribuicoes"
import { EditarPerfil } from "./EditarPerfil"
import { Familia } from "./Familia"
import { ForcaOm } from "./ForcaOm"
import { Preferencias } from "./Preferencias"
import { Verificacao } from "./Verificacao"

const TELAS: Readonly<Record<SecaoDoVoce, ComponentType>> = {
  editar: EditarPerfil,
  verificacao: Verificacao,
  contribuicoes: Contribuicoes,
  avisos: Preferencias,
  familia: Familia,
  "forca-om": ForcaOm,
  conta: Conta,
}

/** A opção aberta no Você: o chunk do Você já traz as telas da conta sob demanda. */
export function Opcao({ nome }: { nome: SecaoDoVoce }) {
  const navegar = useNavigate()
  const Tela = TELAS[nome]
  if (Tela === undefined) {
    return (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Página não encontrada"
        descricao="Esta opção do Você não existe ou mudou de endereço."
        acao="Ir para Você"
        onAcao={() => void navegar({ href: "/voce" })}
        className="mx-auto max-w-2xl"
      />
    )
  }
  return <Tela />
}
