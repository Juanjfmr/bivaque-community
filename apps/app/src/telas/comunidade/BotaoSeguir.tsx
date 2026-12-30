import { Botao } from "@/src/ds"

/** Seguir a pergunta: quem segue recebe um aviso a cada resposta. É o mesmo marcador dos salvos. */
export function BotaoSeguir({
  titulo,
  seguindo,
  salvando,
  aoAlternar,
}: {
  titulo: string
  seguindo: boolean
  salvando: boolean
  aoAlternar: () => void
}) {
  return (
    <Botao
      variante={seguindo ? "tonal" : "texto"}
      icone={seguindo ? "notifications_active" : "notifications"}
      carregando={salvando}
      onClick={aoAlternar}
      className="px-3 text-corpo-p"
    >
      {seguindo ? "Seguindo" : "Seguir"}
      <span className="sr-only"> a pergunta: {titulo}</span>
    </Botao>
  )
}
