import { Button } from "./Button"
import { Icon } from "./Icon"

export type ErrorStateProps = {
  /** O que não carregou, em palavras do membro: "os anúncios", "a conversa". */
  oQue: string
  tipo: "rede" | "servidor"
  aoTentarDeNovo: () => void
  tentando?: boolean
}

export function ErrorState({ oQue, tipo, aoTentarDeNovo, tentando = false }: ErrorStateProps) {
  const titulo =
    tipo === "rede" ? `Sem conexão para carregar ${oQue}` : `Não conseguimos carregar ${oQue}`
  const descricao =
    tipo === "rede"
      ? "Confira a internet e tente de novo."
      : "O problema é do nosso lado. Tente de novo em instantes."
  return (
    <div className="bv-empty" data-variante="full" role="alert">
      <Icon nome={tipo === "rede" ? "offline" : "erro"} tamanho={32} />
      <h2 className="bv-h2">{titulo}</h2>
      <p className="bv-body bv-empty__descricao">{descricao}</p>
      <Button variante="secondary" status={tentando ? "loading" : "idle"} onClick={aoTentarDeNovo}>
        Tentar de novo
      </Button>
    </div>
  )
}
