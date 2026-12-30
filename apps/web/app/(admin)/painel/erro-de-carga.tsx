import type { Route } from "next"
import { FeedbackAlert } from "../../components/bivaque/feedback-alert"
import { LINK } from "./estilos"

/** Falha de leitura nunca vira lista vazia. O link recarrega a mesma tela do servidor. */
export function ErroDeCarga({ mensagem, href }: { mensagem: string; href: string }) {
  return (
    <FeedbackAlert
      variant="danger"
      title="Não foi possível carregar"
      description={mensagem}
      actions={
        <a href={href as Route} className={LINK}>
          Tentar de novo
        </a>
      }
    />
  )
}
