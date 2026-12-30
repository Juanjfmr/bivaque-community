import { useNavigate } from "@tanstack/react-router"
import { type ComponentType, lazy, Suspense } from "react"
import { Esqueleto, Estado } from "@/src/ds"
import type { SecaoDoVoce } from "@/src/voce/opcoes"
import { Conta } from "./Conta"
import { Contribuicoes } from "./Contribuicoes"
import { EditarPerfil } from "./EditarPerfil"
import { Familia } from "./Familia"
import { ForcaOm } from "./ForcaOm"
import { MudarCidade } from "./MudarCidade"
import { Preferencias } from "./Preferencias"
import { Privacidade } from "./Privacidade"
import { Verificacao } from "./Verificacao"

const Ajuda = lazy(() => import("./Ajuda").then((modulo) => ({ default: modulo.Ajuda })))

const TELAS: Readonly<Record<Exclude<SecaoDoVoce, "ajuda">, ComponentType>> = {
  editar: EditarPerfil,
  verificacao: Verificacao,
  contribuicoes: Contribuicoes,
  avisos: Preferencias,
  familia: Familia,
  "forca-om": ForcaOm,
  cidade: MudarCidade,
  privacidade: Privacidade,
  conta: Conta,
}

/** A opção aberta no Você: o chunk do Você já traz as telas da conta sob demanda. */
export function Opcao({ nome }: { nome: SecaoDoVoce }) {
  const navegar = useNavigate()
  if (nome === "ajuda") {
    return (
      <Suspense
        fallback={
          <div
            className="mx-auto grid w-full max-w-2xl gap-3 px-4 pt-2"
            role="status"
            aria-label="Carregando"
          >
            <Esqueleto variante="titulo" />
            <Esqueleto variante="cartao" />
          </div>
        }
      >
        <Ajuda />
      </Suspense>
    )
  }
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
